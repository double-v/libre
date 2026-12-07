# Modèle de données — Spec 014 « Le Passage »

Il n'y a qu'une migration, additive et écrite à la main : `prisma/migrations/2026120412xxxx_le_passage/migration.sql`. Les tables `square_*` sont conservées : leur suppression viendra dans un lot ultérieur. Leurs contenus sont vidés par la migration (décision du 2026-12-07).

## Colonnes ajoutées

### `users`

| Champ Prisma | Colonne | Type | Règle |
|---|---|---|---|
| `accueilAt` | `accueil_at` | `DateTime?` | nul = candidat. **Privé** : jamais dans une réponse lue par autrui, ni dans une charge push |
| `accueilPar` | `accueil_par` | `String? @db.Uuid` | admin qui a accueilli ; nul = migration |

Migration de l'existant, appliquée une seule fois :

```sql
UPDATE users SET accueil_at = now() WHERE "createdAt" < now() - interval '30 days' AND accueil_at IS NULL;
```

Elle ne touche que les lignes encore nulles, ce qui la rend idempotente.

### `site_config` (singleton, **sans `@map`**)

| Champ | Type | Défaut | Bornes |
|---|---|---|---|
| `passageSeuilPouce` | `Int` | 5 | 1–50 |
| `passageQuotaCooptation` | `Int` | 3 | 0–20 (par 7 jours glissants) |

Interrupteurs : **aucune réécriture**. La migration s'applique dès la prévisualisation, quand `main` lit encore `square` (coupé en production) : réécrire la valeur rallumerait La Place avant le merge, puis livrerait le Passage éteint. `square` reste dans la liste, ignoré par le nouveau code, et `passage` naît allumé.

### `reports`

| Champ | Type | Règle |
|---|---|---|
| `passageSnapshot` | `Json?` | Les 20 derniers messages de la rencontre au moment du signalement : `[{deMoi: bool, texte, createdAt}]`, sans identifiant. Suit la rétention des signalements (365 j). |

## Nouvelles tables

### `avatars`

| Champ | Type | Règle |
|---|---|---|
| `userId` | `String @id @db.Uuid` | FK `users`, cascade |
| `config` | `Json` | validée par liste blanche (R7), 256 octets au plus une fois sérialisée |
| `version` | `Int` | version du catalogue qui donne le sens des index, écrite à chaque enregistrement (2 aujourd'hui ; le `@default(1)` du schéma n'est jamais utilisé) |
| `phrase` | `String? @db.VarChar(80)` | phrase de rue facultative, 80 caractères au plus ; refusée si elle contient un contact (`contientUnContact(…, 'texte')`) ou un mot banni (`checkContent`) ; `null` l'efface |
| `updatedAt` | `DateTime @updatedAt` | |

Un membre sans ligne reçoit un avatar tiré au hasard, enregistré à sa première entrée dans le Passage. Il le modifie par `PUT /api/passage/avatar` : une config ou une phrase refusée ne change rien à la ligne.

#### Catalogue v2 (direction « Affiche »)

`src/lib/passage/avatar/catalogue.ts`, `VERSION_CATALOGUE = 2`. La config est un objet d'index courts, zéros et listes vides omis : `{ v: 2, mo: 2, mq: [0, 3], al: 1 }`. Ordre du format d'échange, à ne jamais réordonner : `mo, ta, ag, mb, pe, ch, cc, ye, bo, pi, mq, mc, pd, ha, ba, c1, c2, c3, mf, co, lu, ac, pn, al, ob`.

Écarts avec la version 1 (Figurine), qui n'a jamais été publiée ni enregistrée en production, donc sans table de correspondance :

- **retiré** : les yeux « Grands » (`ye` passe de 5 à 4 options) ;
- **renommés** : « Jeunesse » devient « Jeune adulte », « Joues rosies » devient « Fard à joues » ;
- **ajoutés** : l'allure `al` (bras le long du corps, mains dans les poches, bras croisés, main sur la hanche, mains dans le dos), l'objet en main `ob` (rien, livre, tasse, fleurs, parapluie) et le haut « Manteau long » (`ha`, en fin de liste).

Une version 1 est refusée par le validateur (`avatar_invalide`) et dessinée par défaut. Les yeux, la bouche et le maquillage des yeux restent dans la config bien que le rendu Affiche ne les dessine pas.

### `passage_rencontres`

| Champ | Type | Règle |
|---|---|---|
| `id` | `String @id @default(uuid())` | |
| `userA`, `userB` | `String @db.Uuid` | **`userA < userB`** (paire ordonnée), FK cascade |
| `createdAt` | `DateTime` | |
| `dernierMessageAt` | `DateTime?` | |
| `luParA`, `luParB` | `DateTime?` | non-lu dérivé : `dernierMessageAt > luParX` et dernier auteur ≠ X |
| `nbMessages` | `Int @default(0)` | compteur serveur (seuil du pouce), jamais renvoyé à un membre |
| `aEcritA`, `aEcritB` | `Boolean @default(false)` | « au moins un message de chaque côté » |

Contraintes : `@@unique([userA, userB])`, `@@index([userA])`, `@@index([userB])`, `CHECK (user_a < user_b)`.

### `passage_messages`

| Champ | Type | Règle |
|---|---|---|
| `id` | `String @id` | |
| `rencontreId` | FK cascade | |
| `auteurId` | `String @db.Uuid` | FK cascade |
| `texte` | `String @db.VarChar(280)` | filtré (mots bannis, contact, lexique) |
| `createdAt` | `DateTime` | `@@index([rencontreId, createdAt])`, `@@index([createdAt])` pour la purge |

En clair, conservé 30 jours (`messagesPassage`).

### `passage_pouces`

| Champ | Type | Règle |
|---|---|---|
| `id` | `String @id` | |
| `rencontreId` | FK cascade | |
| `donneurId`, `receveurId` | `String @db.Uuid`, FK cascade | |
| `cooptation` | `Boolean` | vrai seulement si toutes les conditions de R9 sont réunies |
| `motif` | `String?` | `receveur_accueilli`, `donneur_non_eligible`, `quota` ou `empreinte_partagee` |
| `createdAt` | `DateTime` | |

Contraintes : `@@unique([rencontreId, donneurId])`, `@@index([receveurId])`, `@@index([donneurId, createdAt])` pour le quota. **Privé, lu par l'admin seulement.**

### `passage_ecarts`

| Champ | Type | Règle |
|---|---|---|
| `auteurId`, `cibleId` | `String @db.Uuid`, FK cascade | `@@id([auteurId, cibleId])` |
| `createdAt` | `DateTime` | |

L'écart est réciproque à la lecture : la paire est exclue dans les deux sens, et la cible n'en est jamais informée.

## Énumérations et constantes (code)

- `ProfileSignal.type` : ajout de `pouce_empreinte` (fort) et `pouces_anneau` (faible, contexte).
- `ModerationLog.action` : ajout de `ACCUEIL`, `SET_PASSAGE_REGLAGES` et `PASSAGE_EXCLUSION` (le libellé « Exclu du Passage » remplace `SQUARE_BAN`).
- `PushKind` : ajout de `passage-mot` et `accueil`.
- `Feature` : `square` devient `passage`.
- `REGLES_RETENTION` : ajout de `messagesPassage` (30 j) et `rencontresPassage` (365 j depuis le dernier message).

## Transitions d'état

```text
inscription ──► candidat (accueilAt nul)
candidat ──[admin « Accueillir », UPDATE … WHERE accueil_at IS NULL]──► accueilli
candidat ──[bannissement / retrait existants]──► banni / retiré (règles inchangées)
accueilli : pas de retour à candidat dans ce lot
```

Rencontre : elle naît au premier message (mot ou direct) entre deux membres compatibles. Le pouce devient possible quand `nbMessages ≥ seuil`, `aEcritA` et `aEcritB` sont vrais.
