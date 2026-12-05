# Contrats d'API — Spec 014 « Le Passage »

Règles communes à toutes les routes du Passage :
1. Elles commencent par `const refus = await gardeFeature('passage'); if (refus) return refus;`.
2. Elles relisent la session (401 sinon). **Aucun identifiant de membre n'est lu en paramètre pour désigner « moi ».**
3. Elles sont ouvertes aux candidats : elles figurent dans `OUVERTES_AUX_CANDIDATS`.
4. Les refus métier renvoient `{ error: '<code>' }`, que l'interface traduit en phrase complète.
5. Aucune réponse ne contient de coordonnée, de `distanceKm`, de `cityLabel`, d'`accueilAt`, de pouce ni d'indice.

## Membre

### `GET /api/passage`

L'entrée dans le Passage, en un seul appel (FR-005).

```json
{
  "moi": { "avatar": {…}, "phrase": "…", "candidat": true, "parcours": false, "boiteLevee": true },
  "quartiers": [
    { "palier": "tout_pres", "voisins": [
      { "id": "<uuid>", "pseudo": "…", "avatar": {…}, "phrase": "…",
        "motEnAttente": false, "rencontreId": "<uuid>|null" }
    ]}
  ],
  "rencontresNonLues": ["<rencontreId>"],
  "reglages": { "seuilPouce": 5 }
}
```

- `palier` vaut `tout_pres`, `ville`, `departement`, `region` ou `plus_loin`. L'ordre est aléatoire dans chaque palier, et la réponse compte 60 voisins au plus.
- Si le membre n'a pas d'avatar, un avatar lui est tiré au hasard et enregistré (`moi.avatar`).
- `candidat` n'est renvoyé qu'au membre lui-même.
- `parcours` dit, par un booléen, que le parcours d'accueil reste à faire (`mustOnboard`) : la page renvoie alors vers `/bienvenue` sans second appel. L'étape elle-même ne sort jamais (garde `passage-never-leaks`).
- `reglages.seuilPouce` est un réglage public, pas une donnée de membre.

### `PUT /api/passage/avatar`

Body : `{ config, phrase? }`.

- La config est validée par liste blanche stricte : 400 `avatar_invalide` si une option est inconnue, si un champ est en trop ou si elle dépasse 256 octets.
- La phrase fait 80 caractères au plus. Elle passe la détection de contact et les mots bannis : 400 `phrase_refusee`.
- Limiteur `passageAvatar` : 30/h.

### `GET /api/passage/croiser?jeton=…`

Sert à résoudre un jeton de présence.

- **200** `{ voisinId, palier }` seulement si la paire se croise (réciprocité, pas de blocage, pas d'écart).
- **404** `{ error: 'introuvable' }` dans **tous** les autres cas : jeton invalide, expiré ou forgé, voisin incompatible, bloqué, écarté ou moi-même. La réponse et sa forme sont identiques dans tous ces cas.
- Limiteur `passageCroiser` : 60/min.

### `GET /api/passage/rencontres/[id]`

- **200** `{ messages: [{ id, deMoi, texte, createdAt }], peutDonnerPouce, pouceDonne }`.
- **404** si je ne suis pas membre de la rencontre (pas de 403, qui révélerait qu'elle existe).
- Marque la rencontre comme lue pour moi.
- `peutDonnerPouce` est calculé par le serveur : `nbMessages ≥ seuil`, les deux côtés ont écrit, et je n'ai pas encore donné de pouce.

### `POST /api/passage/messages`

Body : `{ voisinId, texte }`.

- Crée la rencontre au premier message. Contrôles : compatibilité (404 `introuvable` sinon), mots bannis, contact et longueur (400 `message_refuse` avec motif `mot` | `contact` | `longueur`), et exclusion du Passage (403 `exclu`).
- Limiteurs : `passageMessage` (10/min par compte, 30/min par IP) et, pour un candidat, `passageNouvelleRencontre` (10/jour).
- **201** `{ rencontreId, message: { id, deMoi: true, texte, createdAt } }`.
- Ensuite, `after()` envoie le trigger Pusher `private-user-{dest}` `passage` avec `{ rencontreId }`, sans contenu, puis le push `passage-mot` si c'est le premier non-lu. Il appelle aussi `signalerLexique`. Tout est en best-effort.

### `POST /api/passage/pouces`

Body : `{ rencontreId }`.

- **201** `{ ok: true }`. La réponse est identique, que le pouce compte ou non comme cooptation.
- **409** `{ error: 'deja_donne' }`.
- **400** `{ error: 'trop_tot' }` si le seuil n'est pas atteint ou si un côté n'a pas écrit.
- **404** si je ne suis pas membre de la rencontre.
- L'écriture est conditionnelle (contrainte unique). `cooptation` et `motif` sont calculés côté serveur (R9), et les signaux de fiabilité sont versés dans `after()`.

### `POST /api/passage/ecarts`

Body : `{ voisinId }`. Répond **204**, de façon idempotente.

### `POST /api/passage/signalements`

Body : `{ rencontreId, motif, description? }`.

- Crée un `Report`, avec `reportedId` = l'autre membre et `passageSnapshot` = les 20 derniers messages.
- Limiteur `report` existant. Push `admin-report` existant.

La mention de transparence (FR-025) est une ligne fixe du panneau de rencontre, affichée à chaque ouverture. Elle ne demande ni route ni état.

## Présence

### `POST /api/pusher/auth` (étendue)

- Elle accepte en plus `presence-passage`, pour tout membre connecté, sous `gardeFeature('passage')`.
- Elle signe avec `pusher.authorizeChannel(socketId, 'presence-passage', { user_id: jeton })`, où `jeton = chiffrer({ uid, exp: now + 2h })` (AES-256-GCM, HKDF(`NEXTAUTH_SECRET`, `passage-jeton`)). Le `user_info` reste vide.
- Les autres canaux sont inchangés.

## Non-lu

### `GET /api/chat/unread` (étendue)

Ajoute `passage: boolean` : au moins une rencontre non lue.

## Admin (sous `requireAdmin`, origine contrôlée comme le reste de `/api/admin`)

### `GET /api/admin/membres?filtre=candidats`

C'est le filtre du hub. Chaque ligne porte l'ancienneté, `rencontres`, `motsEcrits`, `pouces: { cooptation, verifies, autres }` et le niveau de fiabilité.

Le candidat est un **cas** du hub (`candidat`, gravité info) : il compte dans « À traiter » et dans la pastille du bureau, après les signalements et les selfies. `verifies` compte les pouces de membres vérifiés, quelle que soit leur cooptation : une mise en valeur, pas une troisième part (`cooptation + autres` fait le total). Les agrégats ne sont calculés que pour ce filtre.

### `POST /api/admin/membres/[id]/accueil`

- `UPDATE users SET accueil_at = now(), accueil_par = $admin WHERE id = $id AND accueil_at IS NULL`.
- **200** `{ ok: true, deja: false }`, ou `{ ok: true, deja: true }` si personne n'a été mis à jour.
- Journal `ACCUEIL`, puis `after()` → push `accueil`.

### `GET /api/admin/membres/[id]` (fiche étendue)

Ajoute un bloc `passage : { rencontres, motsEcrits, poucesRecus: {cooptation, verifies, autres}, poucesDonnes, sociabilite: 'discret'|'regulier'|'chaleureux', signaux }`, et `membre.accueilAt` (nul pour un candidat). L'indice est dérivé à la lecture ; `sociabilite` et `signaux` arrivent avec l'US5.

### `PUT /api/admin/passage/reglages`

Body : `{ seuilPouce, quotaCooptation }`, avec des bornes (400 sinon). Journal `SET_PASSAGE_REGLAGES`.

## Redirections (proxy)

- `/square` et `/square/*` redirigent vers `/passage`.
- Un candidat qui demande un préfixe protégé hors liste ouverte est redirigé vers `/passage?ferme=<section>`.
- Passage coupé : `/passage` redirige vers `/en-pause?f=passage`. Les candidats voient alors la phrase d'attente (US7-2).
