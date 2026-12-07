# Tasks: Le Passage

**Input**: les documents de conception de `specs/014-le-passage/`
**Prerequisites**: plan.md, spec.md, research.md, data-model.md, contracts/api.md, securite.md, quickstart.md

**Tests** : **exigés**, en TDD (règle de l'opérateur : tests hostiles, rouge prouvé avant le vert, vrai PostgreSQL pour les gardes d'accès, mutations). Chaque tâche de test doit **échouer** avant la tâche d'implémentation qui la suit.

**Livraison** : une seule PR (écart VI assumé dans le plan). Une issue par user story, toutes fermées par la PR : US1 #570, US2 #571, US3 #572, US4 #573, US5 #574, US6 #575, US7 #576.

**Gate visuel** : aucune tâche marquée 🖼 ne commence avant la validation par l'opérateur du prototype v3 (`getlibre/014-le-passage`).

## Format: `[ID] [P?] [Story] Description`

- **[P]** : parallélisable (fichiers différents, pas de dépendance inachevée).
- **[USn]** : la user story de spec.md.
- Les chemins sont relatifs à la racine du worktree `/home/w/projects/.worktrees/getlibre/feat/014-le-passage`.

---

## Phase 1: Setup

- [x] T001 Préparer le worktree : `cp -al` de `node_modules` depuis le checkout principal (pas de symlink), copier `.env`, `npx prisma generate`, et vérifier que `npx vitest run` passe en l'état (baseline consignée dans le scratchpad)
- [x] T002 [P] Proposer dans `DESIGN.md` les composants `Avatar`, `AvatarAtelier`, `PassageScene`, `PassageRencontre`, `PorteBoite`, `PassageAccueilCandidat` et les familles de tokens `--av-*` (peaux, cheveux, tissus, maquillage, encre, ombre) et `--passage-*` (ciel jour/soir/nuit × mode, sol, silhouettes, halo, perron), d'après `getlibre/014-avatars-adultes` (direction **Affiche**, décision de l'opérateur) et `getlibre/014-le-passage`. Le perron de nuit est corrigé (bord ≥ 3:1 contre le sol)
- [x] T003 [P] Ajouter ces tokens dans `src/app/globals.css` (`@theme inline`, variantes `.dark`). Ils sont dérivés par `color-mix` des tokens existants quand c'est possible ; les teintes de peau sont des valeurs nommées

---

## Phase 2: Foundational (bloque toutes les stories)

### Schéma et migration

- [x] T004 Étendre `prisma/schema.prisma` selon data-model.md : `User.accueilAt` et `accueilPar` (`@map` snake), `SiteConfig.passageSeuilPouce` et `passageQuotaCooptation` (**sans `@map`**), `Report.passageSnapshot`, modèles `Avatar`, `PassageRencontre`, `PassageMessage`, `PassagePouce` et `PassageEcart`, avec index, uniques et relations en cascade
- [x] T005 Écrire à la main `prisma/migrations/20261204120000_le_passage/migration.sql` : création des tables et colonnes, `CHECK (user_a < user_b)`, `UPDATE users SET accueil_at = now() WHERE "createdAt" < now() - interval '30 days' AND accueil_at IS NULL`, `array_replace` de `square` en `passage` dans `featuresDisabled` et `featuresEnabled`. Puis `npx prisma generate`
- [x] T006 Test d'intégration sur PostgreSQL réel `tests/integration/passage-migration.test.ts` :
  - un compte de 40 jours est accueilli, un de 10 jours ne l'est pas ;
  - rejouer l'`UPDATE` ne change rien ;
  - `user_a > user_b` est refusé ;
  - `square` devient `passage` dans `featuresDisabled`.

### Fonctionnalité `passage` (remplace `square`)

- [x] T007 Mettre à jour `src/lib/features.ts` (`FEATURES`, `DEFAUTS`, `COPY_FEATURES`) : `square` devient `passage`. Mettre à jour aussi `src/app/api/admin/features/route.ts` et `src/components/admin/FeatureSwitches.tsx`. Adapter `src/__tests__/features-gardes.test.ts` (les routes square sortent, les routes passage entreront au fil des stories)

### Le sas : garde d'accès (TDD)

- [x] T008 [P] Test de garde `src/__tests__/candidats-gardes.test.ts`. Il parcourt tous les `src/app/api/**/route.ts`, y compris `[param]`, et exige pour chacun un appel à `exigerAccueil(` ou une présence dans `OUVERTES_AUX_CANDIDATS`, avec un commentaire de justification. Il vérifie que la garde mord : une route factice sans décision échoue. **Rouge attendu.**
- [x] T009 Créer `src/lib/passage/acces.ts` :
  - `exigerAccueil(userId)` : lit `accueilAt` ; renvoie `null` si l'utilisateur est accueilli, sinon une 403 `{error:'candidat'}` ; **403 aussi si la base échoue** ;
  - `OUVERTES_AUX_CANDIDATS` (auth, register, verify-email, users/profile, users/photos, users/me/*, pseudo, passage/*, pusher/auth, features, feedback, settings, push, moderation/report, legal, cities/géocodage, version, admin/* via requireAdmin) ;
  - `PREFIXES_OUVERTS` (`/passage`, `/profile`, `/settings`, `/verify`, `/bienvenue`, `/pseudo`, `/en-pause`).
- [x] T010 Appliquer `exigerAccueil` en tête des routes fermées : `api/discover`, `api/likes`, `api/matches`, `api/chat/**`, `api/users/[id]`, `api/geoloc/nearby`, `api/geoloc/crossings`, `api/circle/**`, `api/blocks` (à décider : le blocage reste ouvert aux candidats via le Passage, donc ouvert et commenté), `api/answers` (lecture d'autrui). Puis rendre T008 vert
- [x] T011 [P] Test unitaire `tests/unit/proxy-candidats.test.ts` :
  - un candidat sur `/discover`, `/messages` ou `/chat/x` est redirigé vers `/passage?ferme=…` ;
  - un candidat sur `/profile` ou `/passage` passe ;
  - un accueilli passe partout ;
  - `/square` mène à `/passage`. **Rouge attendu.**
- [x] T012 Modifier `src/proxy.ts` : ajouter `accueilAt` au `select` (et au cache de 30 s), rediriger un candidat hors `PREFIXES_OUVERTS`, ajouter `/passage` aux préfixes protégés, `FEATURE_PAR_PAGE` `/passage` → `passage`, et rediriger `/square` vers `/passage`. Rendre T011 vert
- [x] T013 Test d'intégration sur PostgreSQL réel `tests/integration/passage-sas.test.ts` : avec un compte candidat réel, `GET /api/discover`, `/api/matches` et `/api/users/[id]` répondent 403 `candidat`. Une fois accueilli, ils répondent 200. Base coupée : 403 (fermé)

### Logique pure partagée (TDD)

- [x] T014 [P] Test `src/lib/passage/__tests__/reciprocite.test.ts`, une table de vérité complète :
  - `searchGenders` vide ou non ;
  - `genderIdentity` vide ou non ;
  - asymétrie entre les deux membres ;
  - blocage A→B, puis B→A ;
  - écart A→B, puis B→A ;
  - soi-même.

  **Rouge attendu.**
- [x] T015 [P] Implémenter `src/lib/passage/reciprocite.ts` (`seCroisent`) d'après R4. Rendre T014 vert
- [x] T016 [P] Test `src/lib/passage/__tests__/quartiers.test.ts` :
  - deux positions dans la même maille de 0,1° donnent le même palier pour tout voisin ;
  - les bornes 10, 30, 80 et 200 km sont respectées ;
  - une position absente donne `plus_loin` ;
  - l'ordre dans un palier change selon la graine aléatoire ;
  - pas plus de 60 voisins, les paliers proches d'abord ;
  - aucun nombre de kilomètres dans la sortie.

  **Rouge attendu.**
- [x] T017 [P] Implémenter `src/lib/passage/quartiers.ts` (grille, paliers, mélange, échantillon) d'après R5. Rendre T016 vert
- [x] T018 [P] Test `src/lib/passage/avatar/__tests__/avatar.test.ts` : la validation stricte refuse un champ en trop, un index hors borne, une chaîne à la place d'un entier et plus de 256 octets ; le tirage ne met jamais de pin's et couvre toute la gamme. Ajouter aussi le test de garde `src/__tests__/avatar-catalogue-exclusions.test.ts` : aucun libellé du catalogue ne correspond à la liste d'exclusions de FR-014, et aucune option n'est nommée par genre. **Rouge attendu.** Mis à jour pour la v2 (#571) : gestes et objets détournables dans les exclusions, une option interdite ajoutée au vrai catalogue fait échouer la garde, le tirage ne lie rien au genre
- [x] T019 Implémenter `src/lib/passage/avatar/{catalogue,valider,tirage}.ts` : le catalogue Figurine est repris de `/home/w/protos-staging/getlibre-014-avatars/index.html`, versionné `v:1` et figé. Rendre T018 vert. **Mis à jour (#571)** : catalogue v2 du prototype adulte (direction Affiche) — yeux « Grands » retirés, « Jeune adulte », « Fard à joues », allure `al`, objet en main `ob`, manteau long ; la v1, jamais publiée, est refusée
- [x] T020 [P] Implémenter `src/lib/passage/reglages.ts` : lecture de `passageSeuilPouce` et `passageQuotaCooptation`, avec un cache de 15 s et un repli sur 5 et 3

**Checkpoint** : schéma, sas, réciprocité, quartiers et avatars sont prêts. Les stories peuvent commencer.

---

## Phase 3: User Story 1 — Se promener et trouver des traces (P1) 🎯 MVP

**Goal** : entrer dans le Passage, voir les assoupis par palier, laisser un mot, retrouver la réponse.
**Independent Test** : quickstart Q3, Q4 et Q13.

### Tests (rouges d'abord)

- [x] T021 [P] [US1] Test de route `src/app/api/passage/__tests__/entree.test.ts` :
  - n'apparaissent que les actifs sur 30 j (`lastSeenAt`), visibles, compatibles, non bloqués et non écartés ;
  - un avatar est tiré au hasard puis enregistré pour un membre qui n'en a pas ;
  - `candidat` n'est présent que dans `moi` ;
  - `gardeFeature` est appelée en premier.
- [x] T022 [P] [US1] Test de route `src/app/api/passage/__tests__/messages.test.ts` :
  - le premier message crée la rencontre et ordonne la paire ;
  - un voisin incompatible donne `introuvable` ;
  - un mot banni, un contact ou plus de 280 caractères donnent `message_refuse` avec son motif ;
  - un membre exclu donne `exclu` ;
  - les limiteurs s'appliquent, avec le plafond de nouvelles rencontres pour un candidat ;
  - `nbMessages` et `aEcrit*` sont mis à jour ;
  - l'`after` n'envoie ni texte ni pseudo.
- [x] T023 [P] [US1] Test de route `src/app/api/passage/__tests__/rencontre.test.ts` : un non-membre de la rencontre reçoit une 404 (pas de 403), la lecture marque la rencontre comme lue, et `peutDonnerPouce` est calculé par le serveur.
- [x] T024 [P] [US1] Garde de non-fuite `src/__tests__/passage-never-leaks.test.ts`, sur le modèle de `city-label-never-leaks` (base factice qui honore `select`) : les sentinelles d'`accueilAt`, de `cityLabel`, de `lastKnownLat/Lng`, de `positionSource`, de `onboardingStep` et de `retraitAt` n'apparaissent dans aucune réponse du Passage ; aucune clé `distanceKm` ni `lat`/`lng`. Ajouter les routes du Passage à `src/__tests__/city-label-never-leaks.test.ts`

### Implémentation

- [x] T025 [US1] Implémenter `src/lib/passage/voisins.ts` : un seul `findMany` sélectif (actifs 30 j, `visiblePourAutrui`, e-mail confirmé, `profile` avec `genderIdentity`, `searchGenders` et position, avatar), les blocages et écarts du lecteur en un `Set`, puis `seCroisent` et `quartiers`
- [x] T026 [US1] Implémenter `src/lib/passage/rencontres.ts` : `trouverOuCreer(a, b)` sur la paire ordonnée par upsert, `ajouterMessage` dans une transaction (`nbMessages++`, `aEcrit*`, `dernierMessageAt`), `lire(id, moi)` qui marque lu, `nonLues(moi)`
- [x] T027 [US1] Route `src/app/api/passage/route.ts` (GET d'entrée, contrat `GET /api/passage`). Rendre T021 vert
- [x] T028 [US1] Route `src/app/api/passage/messages/route.ts` : `checkContent` déplacé de `src/lib/square/moderation.ts` vers `src/lib/moderation/mots-bannis.ts`, `contientUnContact(…, 'texte')`, ajout des limiteurs `passageMessage`, `passageMessageIp` et `passageNouvelleRencontre` dans `src/lib/rate-limit-upstash.ts`, puis `after()` avec trigger Pusher, push `passage-mot` et `signalerLexique`. Rendre T022 vert
- [x] T029 [US1] Route `src/app/api/passage/rencontres/[id]/route.ts`. Rendre T023 vert
- [x] T030 [US1] Étendre `GET /api/chat/unread` (`src/app/api/chat/unread/route.ts`) avec `passage: boolean`, et `src/hooks/useUnread.tsx` avec un `hasUnreadPassage`, resynchronisé sur l'événement `passage` du canal utilisateur. Étendre son test
- [x] T031 [US1] Ajouter le `PushKind` `passage-mot` dans `src/lib/push/server.ts` (« Quelqu'un t'a laissé un mot au Passage. », `/passage`, TTL) et étendre le test de whitelist de la charge utile
- [x] T032 [US1] Ajouter les routes du Passage au tableau de `src/__tests__/features-gardes.test.ts`. Rendre T024 vert
- [x] T033 [US1] 🖼 Page `src/app/(main)/passage/{page,layout}.tsx` : `mustOnboard` renvoie vers `/bienvenue`, la page fait un seul fetch d'entrée et ne lance aucun `setInterval`
- [x] T034 [US1] 🖼 `src/components/passage/PassageScene.tsx` et `PassageQuartier.tsx` : défilement horizontal dans un cadre, ← → (≥ 44 px, appui maintenu), clavier, glisser, panneaux de quartier, ciel selon l'heure, assoupis (perron, volets le jour), traces, mouvement réduit par plans fixes
- [x] T035 [US1] 🖼 `src/components/passage/PorteBoite.tsx` (« Ta porte », drapeau levé sans chiffre) et `PassageRencontre.tsx` (panneau en feuille sur mobile et en carte sur ordinateur, 280 caractères, ligne fixe de transparence FR-025, « Signaler », « Ne plus croiser »)
- [x] T036 [US1] 🖼 `src/hooks/usePassage.ts` : état d'entrée, envoi, lecture, mise à jour sur l'événement `passage`, sans sondage
  - Écart au contrat, tracé dans `contracts/api.md` : l'entrée renvoie `moi.parcours` (booléen dérivé de `mustOnboard`), pour que la page renvoie vers `/bienvenue` sans second appel. L'étape ne sort jamais.
  - Un premier mot d'un voisin arrive par l'événement `passage` sans que la rue sache de qui : l'entrée est relue **une fois**, et seuls les identifiants de rencontre sont repris (la rue ne se réordonne pas).
  - Ajouts d'interface : `PassageChezToi` (boîte à mots et atelier, ajouté à `DESIGN.md`), `src/lib/passage/scene.ts` (géométrie pure, testée), `src/lib/passage/copie.ts` (refus en phrases complètes).
  - Pixels vus le 2026-12-05 sur base Docker factice (375×812 et 1280×800, ciel du soir) : aucun scroll horizontal, aucune requête sans geste.

**Checkpoint** : le Passage asynchrone fonctionne seul, à vérifier sur l'app servie avec Q3, Q4 et Q13.

---

## Phase 4: User Story 2 — Composer son avatar (P1)

**Goal** : un atelier sans genre ni cliché ; l'avatar enregistré est vu tel quel par les autres.
**Independent Test** : tirage à l'entrée, modification, puis l'avatar retrouvé sur un autre appareil.

- [x] T037 [P] [US2] Test de route `src/app/api/passage/__tests__/avatar.test.ts` : une config valide est enregistrée ; une config forgée donne `avatar_invalide` et l'avatar ne change pas ; une phrase avec un contact ou un mot banni donne `phrase_refusee` ; le limiteur `passageAvatar` s'applique.
- [x] T038 [US2] Route `src/app/api/passage/avatar/route.ts` (PUT) et limiteur `passageAvatar`. Rendre T037 vert
- [x] T039 [P] [US2] 🖼 `src/components/ui/Avatar.tsx` : rendu SVG **Affiche** (géométrie dans `src/lib/passage/avatar/affiche.ts`) depuis la config (index seulement), debout, en marche, sur le perron éveillé ou assoupi, avec respiration, figé en mouvement réduit ; taches de rousseur sous la ligne des yeux. Test de composant `src/components/ui/__tests__/Avatar.test.tsx` : une config inconnue donne un rendu par défaut sans planter, et aucune chaîne n'est injectée
- [x] T040 [US2] 🖼 `src/components/ui/AvatarAtelier.tsx` : onglets du prototype adulte (Corps, Allure, Peau, Cheveux, Visage, Tenue, Accessoires, Pin's ; le couvre-chef est dans Accessoires, le déplacement dans Corps) ; « Tirer au hasard » ; aucun libellé genré ; aperçu animé (trois poses, trois tailles) ; phrase de rue ; enregistrement par `PUT`. Test `src/components/ui/__tests__/AvatarAtelier.test.tsx`

---

## Phase 5: User Story 3 — Candidat, puis accueilli (P1)

**Goal** : le sas complet, du côté du membre et du côté de l'admin.
**Independent Test** : quickstart Q1, Q2 et Q6.

- [x] T041 [P] [US3] Test d'intégration sur PostgreSQL réel `tests/integration/passage-accueil.test.ts` :
  - « Accueillir » pose `accueil_at` et `accueil_par`, puis journalise `ACCUEIL` ;
  - un second appel répond `deja: true` sans second journal ;
  - deux appels concurrents ne donnent qu'un seul journal ;
  - un non-admin reçoit une 404.
- [x] T042 [P] [US3] Test `src/lib/moderation/__tests__/candidats.test.ts` : le filtre `candidats` du hub ne liste que les comptes à `accueil_at` nul, à e-mail confirmé et non bannis, avec le volume de rencontres et de mots, les pouces répartis (cooptation, vérifiés, autres) et le niveau de fiabilité. Les agrégats SQL sont prouvés sur PostgreSQL dans `tests/integration/hub/candidats.cas.ts` ; le fichier unitaire garde la gravité, l'ordre d'urgence et les compteurs.
- [x] T043 [US3] Ajouter le filtre `candidats` dans `src/lib/moderation/cas.ts` (`FILTRES`, `Compteurs`) et `src/lib/moderation/membres.ts` (`filtreSql`, colonnes agrégées). Ajouter le compteur au « à traiter » de `AdminNav`. Rendre T042 vert
- [x] T044 [US3] Ajouter le geste `accueillir` dans `src/lib/moderation/gestes.ts` (UPDATE conditionnel), la route `src/app/api/admin/membres/[id]/accueil/route.ts`, `ACCUEIL` dans `LIBELLES_ACTION` (`src/lib/moderation/reperes.ts`) et le `PushKind` `accueil` (« Libre s'ouvre à toi. », `/discover`). Rendre T041 vert, et étendre `admin-routes-gardees`
- [x] T045 [US3] 🖼 Hub admin : un bouton « Accueillir » dans `src/components/admin/FicheMembre.tsx` et `MembreRow.tsx` pour un candidat, et un bloc « Passage » dans la fiche (rencontres, mots, pouces, indice de sociabilité quand US5 sera livrée)
- [x] T046 [US3] 🖼 `src/components/passage/PassageAccueilCandidat.tsx` : la phrase d'accueil du candidat (phrases complètes, sans délai ni chiffre) et la phrase douce de `?ferme=<section>`. La barre de navigation candidat ne montre que Le Passage et Profil (`src/app/(main)/layout.tsx`, `SiteNav.tsx`)
- [x] T047 [US3] Ordre de l'inscription : un candidat connecté qui arrive sur `/discover` est renvoyé vers `/passage`, qui envoie vers `/bienvenue` si `mustOnboard`. Vérifier la fin de `/bienvenue` (`src/app/(main)/bienvenue/page.tsx`). Écrire le test de bout en bout `tests/e2e/passage-candidat.spec.ts`

---

## Phase 6: User Story 4 — Croiser quelqu'un en direct (P2)

**Goal** : la présence en direct sans identifiant dans le canal.
**Independent Test** : quickstart Q7.

- [x] T048 [P] [US4] Test `src/lib/passage/__tests__/jeton.test.ts` : l'aller-retour fonctionne ; deux jetons du même membre diffèrent ; un jeton altéré, expiré ou signé par une autre clé est refusé ; le jeton ne contient pas l'uuid en clair. **Rouge attendu.**
- [x] T049 [US4] Implémenter `src/lib/passage/jeton.ts` (AES-256-GCM, HKDF(`NEXTAUTH_SECRET`, `passage-jeton`), expiration à 2 h). Rendre T048 vert
- [x] T050 [P] [US4] Test `src/app/api/pusher/auth/__tests__/presence.test.ts` : `presence-passage` est signé avec `user_id` égal à un jeton et un `user_info` vide ; il est refusé si le Passage est coupé ; les autres canaux sont inchangés ; un `presence-*` inconnu est refusé.
- [x] T051 [US4] Étendre `src/app/api/pusher/auth/route.ts` (`authorizeChannel` avec presence_data). Rendre T050 vert
- [x] T052 [P] [US4] Test hostile `src/app/api/passage/__tests__/croiser.test.ts` : un jeton forgé, un jeton expiré, un voisin incompatible, bloqué ou écarté, et soi-même donnent tous une 404 identique (statut et corps, comparés octet à octet) ; un voisin compatible donne `{voisinId, palier}`. **Rouge attendu.**
- [x] T053 [US4] Route `src/app/api/passage/croiser/route.ts` avec le limiteur `passageCroiser`. Rendre T052 vert
- [x] T054 [US4] 🖼 `src/hooks/usePassagePresence.ts` : abonnement à `presence-passage` par `subscribeChannel`, `member_added` qui appelle `croiser` puis réveille l'avatar, `member_removed` qui le rendort, repli silencieux sans Pusher. Pastille « Quelqu'un est là, plus loin → » dans `PassageScene`
  - Hook livré et testé (16 tests, rouge prouvé, mutations tuées). Branché dans `PassageScene` avec T034 : un voisin présent se tient debout, fenêtre allumée ; la pastille « Quelqu’un est là, plus loin » ne dit jamais combien.

---

## Phase 7: User Story 5 — Le pouce et la sociabilité (P2)

**Goal** : un pouce après N messages, signal admin, anti-triche.
**Independent Test** : quickstart Q5, et la fiche admin.

- [x] T055 [P] [US5] Test `src/lib/passage/__tests__/pouces.test.ts`. La cooptation est vraie seulement si toutes les conditions de R9 sont réunies, et chaque motif est couvert :
  - `receveur_accueilli` ;
  - `donneur_non_eligible` (candidat, moins de 14 j, banni, exclu) ;
  - `quota` (3 par 7 j glissants, puis réglable) ;
  - `empreinte_partagee` (même `deviceId` ; l'`ipHash` de `SignupTrace` a été retiré le 2026-12-07, V7).

  **Rouge attendu.**
- [x] T056 [US5] Implémenter `src/lib/passage/pouces.ts` et ajouter les types `pouce_empreinte` (fort) et `pouces_anneau` (faible, contexte) dans `src/lib/fraude/signaux.ts` et `src/lib/fraude/fiabilite.ts` (`TYPES_CONTEXTE`). Rendre T055 vert
- [x] T057 [P] [US5] Test d'intégration sur PostgreSQL réel `tests/integration/passage-pouces.test.ts` :
  - le pouce est refusé sous le seuil, et si un seul côté a écrit ;
  - deux pouces concurrents n'en enregistrent qu'un (409 pour le second) ;
  - la réponse est identique, que le pouce compte comme cooptation ou non ;
  - un anneau de pouces lève `pouces_anneau`.
- [x] T058 [US5] Route `src/app/api/passage/pouces/route.ts`. Rendre T057 vert. Ajouter la route à `features-gardes` et à `passage-never-leaks`
- [x] T059 [US5] Implémenter `src/lib/passage/sociabilite.ts` (indice dérivé en trois niveaux de mots, jamais stocké), branché dans `src/lib/moderation/fiche.ts`. Étendre la garde de fichiers de `city-label-never-leaks` : aucune route hors `/api/admin` n'importe `sociabilite`
- [x] T060 [US5] Réglages : route `src/app/api/admin/passage/reglages/route.ts` (bornes, journal `SET_PASSAGE_REGLAGES`) et composant `src/components/admin/PassageReglages.tsx` sur `/admin/features`. Écrire son test de route
- [x] T061 [US5] 🖼 Le geste « Cette rencontre m'a fait du bien » dans `PassageRencontre.tsx` : visible si `peutDonnerPouce`, confirmation sans chiffre. Étendre `src/__tests__/no-unread-count.test.ts` aux motifs `pouce`
  - Garde `no-unread-count` étendue (nombre de pouces, cooptation, sociabilité ; auto-test qui mord). Geste livré avec T035 : `donnerPouce` du hook, `deja_donne` vaut donné, confirmation « C’est noté, merci » sans nombre.

---

## Phase 8: User Story 6 — Un Passage modéré (P2)

**Goal** : signaler, ne plus croiser, conserver une preuve, purger.
**Independent Test** : quickstart Q8 et Q9, plus la purge.

- [x] T062 [P] [US6] Test de route `src/app/api/passage/__tests__/signalements.test.ts` : le `Report` est créé sur l'autre membre avec `passageSnapshot` (20 derniers messages, `deMoi`, sans identifiant) ; un non-membre de la rencontre reçoit une 404 ; le limiteur `report` s'applique ; le push `admin-report` part.
- [x] T063 [US6] Route `src/app/api/passage/signalements/route.ts`. Afficher `passageSnapshot` dans la fiche du signalement (`src/lib/moderation/fiche.ts` et le composant de la fiche). Rendre T062 vert. Fait : la cible n'est jamais lue dans le corps (`.strict()`), seule l'appartenance est exigée (on signale souvent après avoir bloqué ou écarté), signaux `fake`/`minor` partagés avec la file existante (`src/lib/moderation/signaler.ts`). Fiche : `lireEchangesPassage` (lecture défensive du `Json`), bloc repliable sous le nom de qui a écrit. Pixels du bloc à voir avec la passe UI
- [x] T064 [P] [US6] Test de route `src/app/api/passage/__tests__/ecarts.test.ts` : l'écart est idempotent, réciproque à la lecture (entrée, `croiser`, messages) et n'informe jamais la cible.
- [x] T065 [US6] Route `src/app/api/passage/ecarts/route.ts`. Rendre T064 vert. Fait : 204 identique pour soi-même et pour un compte inexistant (rien d'écrit, pas d'oracle d'existence), P2002/P2003 absorbés, l'écart n'efface ni la rencontre ni ses mots (preuve pour un signalement)
- [x] T066 [P] [US6] Test d'intégration sur PostgreSQL réel `tests/integration/passage-retention.test.ts` : un message de 31 jours est purgé et un de 29 jours conservé ; une rencontre sans message depuis 366 jours est purgée avec ses pouces ; un `Report.passageSnapshot` survit ; la suppression d'un compte cascade (avatar, messages, pouces, écarts).
- [x] T067 [US6] Ajouter `messagesPassage` et `rencontresPassage` dans `src/lib/retention/regles.ts`, et leurs gestionnaires dans `src/lib/retention/purge.ts`. Rendre T066 vert. Vérifier que la page de politique les affiche. Fait : une rencontre sans aucun mot compte depuis sa création ; `purgerRegle(id)` exécute une seule règle (le test d'intégration ne purge pas les données des autres fichiers) ; la page Confidentialité les rend par `REGLES_RETENTION`, garde existante
- [x] T068 [US6] Adosser la promesse FR-025 dans `src/__tests__/promesse-chiffrement.test.ts` : la mention dit « pas chiffré de bout en bout » pour le Passage, et aucune copie du Passage ne prétend le contraire. Exclusion du Passage : libellé « Exclu du Passage » (`PASSAGE_EXCLUSION`) sur `squareBannedUntil`, honoré par l'entrée et les messages Fait : la mention vit dans `src/lib/passage/mention.ts` (`MENTION_PASSAGE`, durée lue dans la règle de purge), seul fichier où la négation « ne sont pas chiffrés de bout en bout » est permise par la garde #337 ; aucun écran du Passage ne parle de chiffrement hors la mention (garde, vide tant que l'interface n'existe pas : **T035 doit rendre `MENTION_PASSAGE`**). Exclusion : `src/lib/passage/exclusion.ts` ; un exclu reçoit 403 `exclu` à l'entrée et disparaît des autres (liste et `croisement`), sinon on lui laisserait des mots illisibles. **Point ouvert** : aucun geste admin n'écrit `PASSAGE_EXCLUSION` ; le seul qui pose `squareBannedUntil` est la route des signalements de La Place, retirée par T072. Durée et place du geste à trancher par l'opérateur.

---

## Phase 9: User Story 7 — Piloter le Passage et retirer La Place (P3)

**Goal** : interrupteur, navigation, retrait de La Place.
**Independent Test** : quickstart Q10 et Q11.

- [x] T069 [US7] Navigation : dans `src/components/ui/AppSections.tsx`, La Place devient Le Passage (`/passage`, `feature:'passage'`, icône existante, `NotificationDot` si `hasUnreadPassage`). Mettre à jour les tests `src/app/(main)/__tests__/layout.test.tsx` et `src/components/ui/__tests__`
- [x] T070 [US7] Passage coupé : la phrase d'attente du candidat (US7-2) est dans `COPY_EN_PAUSE` et la page `/en-pause` traite `f=passage`. Ajouter le cas au test `tests/e2e/passage-candidat.spec.ts`
- [x] T071 [US7] Retirer La Place côté membre : `src/app/(main)/square/**`, `src/app/api/square/**` (stream SSE compris), les composants `src/components/Square*.tsx`, et `src/lib/square/{store,reset,reset-clock,themes,themes-server}.ts` avec leurs tests. Retirer aussi `squareReaction` de `src/lib/trust/compute-level.ts`. Corriger les références restantes : `circle/contacts`, `trust/how-it-works`, `register`, `useUnread`
- [x] T072 [US7] Retirer La Place côté admin : `src/app/(admin)/admin/square/**`, `api/admin/square/{reports,themes,system-message}`, `AdminSquareThemes`, `AdminSquareReports`. **Déplacer** les mots bannis vers `/admin/outils` sous « Mots bannis » (`api/admin/mots-bannis/**`, `AdminMotsBannis`). Mettre à jour le lien dans `src/app/(admin)/admin/outils/page.tsx`
- [x] T073 [US7] Contrôle : `grep -rn "square\|La Place" src` ne renvoie plus que la colonne `squareBannedUntil`, les migrations historiques et les commentaires justifiés. Le résultat est consigné dans le corps de la PR

---

## Phase 10: Polish & vérification

- [x] T074 [P] Export RGPD : `src/app/api/users/me/export/route.ts` ajoute l'avatar, les messages écrits, les pouces donnés et le nombre de pouces reçus. Étendre `tiers-never-leak` : aucun identifiant ni pseudo de donneur, aucun message d'autrui
- [x] T075 [P] CGU et politique : ajouter une section « Le Passage » (non chiffré de bout en bout, 30 jours, lu en cas de signalement, pouce visible de l'équipe seulement) dans les pages `src/app/(legal)/**`, puis relire le français
- [x] T076 [P] Vérifier le parcours `/bienvenue` : l'étape « Ce que je cherche » explique en une phrase qu'elle décide aussi des croisements au Passage
- [x] T077 E2E sur l'app servie (base locale + seed factice) : `tests/e2e/passage-mot.spec.ts` (Q4), `passage-pouce.spec.ts` (Q5), `passage-admin-accueil.spec.ts` (Q6), `passage-mobile.spec.ts` (Q12 : 375×812 et 1280×800, aucun scroll horizontal de page, cibles ≥ 44 px échantillonnées sur plusieurs points, mouvement réduit)
- [x] T078 Mesure Q13 : le test E2E compte les requêtes vers l'application pendant 5 minutes d'inactivité dans le Passage, au plus 3, sans répétition périodique
- [x] T079 Les quatre gates locaux (vitest, intégration `BASE_DE_TEST=1`, `tsc --noEmit`, eslint) : sorties redirigées dans le scratchpad, seul le résumé est consigné
- [x] T080 Tests de mutation ciblés : retirer `exigerAccueil` d'une route fermée, la condition « un de chaque côté », la grille de 0,1° ou la 404 uniforme de `croiser` fait chaque fois échouer au moins un test. Consigner le résultat dans la PR
- [x] T081 Trois revues avant la sortie du brouillon : `/code-review high`, `/revue-metier` (la PR écrit des données de membres et change l'accès) et `/security-review`. Corriger les constats `important`
- [x] T082 Relecture française de toute la copie livrée (UI, CGU, PR), en phrases complètes et sans jargon
- [x] T083 Activer le Passage côté Pusher : vérifier que les canaux de présence sont disponibles dans l'offre et que les **client events restent OFF** (action de l'opérateur dans le tableau de bord, consignée dans la PR)

---

## Dependencies & Execution Order

### Phase Dependencies

- **Setup (Phase 1)** : aucune dépendance. T002 et T003 conditionnent tout le code d'interface (🖼).
- **Foundational (Phase 2)** : dépend de T001. **Bloque toutes les stories.** T004 → T005 → T006 ; T008 → T009 → T010 ; T011 → T012.
- **US1 (Phase 3)** : dépend de la Phase 2. Côté serveur (T021–T032), elle est indépendante des pixels. L'interface (T033–T036) attend la validation de la v3.
- **US2 (Phase 4)** : dépend de la Phase 2 (catalogue T019). Elle peut avancer en parallèle de US1.
- **US3 (Phase 5)** : dépend de la Phase 2. T045 complète son bloc fiche après US5.
- **US4 (Phase 6)** : dépend d'US1 (la scène et les voisins).
- **US5 (Phase 7)** : dépend d'US1 (rencontres, `nbMessages`).
- **US6 (Phase 8)** : dépend d'US1 (rencontres, messages).
- **US7 (Phase 9)** : T069 et T070 dépendent d'US1 et d'US3. Le retrait de La Place (T071–T073) passe après le déplacement de `checkContent` (T028).
- **Polish (Phase 10)** : après toutes les stories.

### Within Each User Story

Test rouge → logique pure → route → garde de non-fuite et `features-gardes` → interface 🖼 → E2E.

### Parallel Opportunities

- Phase 2 : T008, T011, T014, T016 et T018 (tests) en parallèle, puis T015, T017 et T020.
- Une fois la Phase 2 terminée : US1 (serveur), US2 (route avatar) et US3 (admin) en parallèle.
- US4, US5 et US6 en parallèle une fois US1 côté serveur terminée.
- Phase 10 : T074, T075 et T076 en parallèle.

---

## Parallel Example: Phase 2

```text
T008 candidats-gardes.test.ts   T014 reciprocite.test.ts
T011 proxy-candidats.test.ts    T016 quartiers.test.ts
T018 avatar.test.ts + avatar-catalogue-exclusions.test.ts
```

## Implementation Strategy

1. **Fondations** (Phases 1 et 2). C'est le cœur sécurité : le sas et sa garde de fichiers.
2. **Serveur d'US1, US2, US3, US4, US5 et US6**, sans attendre les pixels.
3. **Interface** dès la validation de la v3 : US1, puis US2, puis US3, puis US4 et US5.
4. **Retrait de La Place** (US7), puis Polish.
5. **Publication** : premier push → **PR en brouillon** (`Closes` sur les 7 issues). La CI tourne sur le brouillon. La migration s'applique sur la base partagée dès la prévisualisation : c'est prévu et documenté dans la PR. La PR passe en `ready` à la fin des tests et des revues. **Le merge reste à l'opérateur.**

## Notes

- Ne jamais imprimer de ligne de membre. Les mesures se font par agrégats, cases < 5 masquées.
- `SiteConfig` sans `@map`. Une migration poussée ne se modifie plus jamais : on en ajoute une nouvelle.
- Committer avec l'adresse noreply (`5137819+double-v@users.noreply.github.com`).
- Vérifier `git status` avant chaque commit (fichiers d'état opérateur).
