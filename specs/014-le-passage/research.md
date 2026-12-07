# Recherche — Spec 014 « Le Passage »

Chaque décision suit le format : décision, raison, alternatives écartées. Les faits sur le code viennent d'une cartographie du dépôt (2026-12-04, worktree `feat/014-le-passage`).

## R1 — Statut d'accueil : une colonne datée, lue en base, jamais dans le JWT

- **Décision** : `User.accueilAt` (date, nulle = candidat) et `User.accueilPar` (admin, nul = migration). Le proxy relit déjà le compte en base, avec un cache de 30 s (`src/proxy.ts` l.72-102) : on y ajoute `accueilAt` au `select`. Les routes API appellent un helper `exigerAccueil(userId)` qui relit la base et **se ferme en cas d'erreur**.
- **Raison** : un statut placé dans le JWT resterait périmé jusqu'au rafraîchissement du jeton. La base fait foi, comme pour `isBanned`. Une colonne nulle par défaut fait d'un compte créé hors de la route d'inscription (seed, script) un candidat, ce qui ferme par défaut.
- **Écartées** : un booléen `isCandidat` (pas de trace de l'auteur ni de la date) ; une réutilisation de `ProfileReview.decision` (sémantique de modération a posteriori, pas d'accès).

## R2 — Migration de l'existant : règle appliquée une fois, en SQL

- **Décision** : `UPDATE users SET accueil_at = now() WHERE "createdAt" < now() - interval '30 days' AND "emailVerified" IS NOT NULL`, dans la migration, sur le modèle de `20260921120000_onboarding_step`.
- **Point d'attention** : la migration tourne au **build Vercel de la prévisualisation**, sur la base de production partagée. C'est donc à la première prévisualisation de la PR que les comptes de moins de 30 jours deviennent candidats en base. Le code de `main` ignore la colonne, donc rien ne change pour eux tant que la PR n'est pas mergée. Les comptes créés entre la prévisualisation et le merge naissent candidats, ce qui est voulu.
- **Écartées** : une date de coupure codée en dur, qui ne tolère pas un report de livraison.

## R3 — Fermer les routes aux candidats sans oubli possible

- **Décision** :
  - **Pages** : le proxy renvoie un candidat vers `/passage` pour tout préfixe protégé, hors liste ouverte (`/passage`, `/profile`, `/settings`, `/verify`, `/bienvenue`, `/pseudo`, `/en-pause`).
  - **API** : une garde de fichiers `src/__tests__/candidats-gardes.test.ts` parcourt **tous** les `src/app/api/**/route.ts`. Chaque route doit soit appeler `exigerAccueil`, soit figurer dans une liste blanche commentée (`OUVERTES_AUX_CANDIDATS` : auth, profil, photos, avatar, passage, paramètres, retours, export, features, pusher/auth…). Une route nouvelle sans décision fait échouer le test.
- **Raison** : la garde actuelle des fonctionnalités repose sur un tableau écrit à la main, et rien n'y détecte un oubli (constat de la carte). Pour une frontière d'accès, l'oubli est une faille.
- **Écartées** : une garde dans le proxy pour `/api/*`. Le proxy ne couvre pas l'API aujourd'hui, et l'y étendre changerait le comportement de toutes les routes.

## R4 — Réciprocité : la construire côté serveur

- **Constat** : `searchGenders` n'est appliqué nulle part côté serveur. Découvrir ne filtre que par un paramètre d'URL `gender`.
- **Décision** : une fonction pure `seCroisent(a, b)` dans `src/lib/passage/reciprocite.ts`.
  - Chacun doit figurer dans les `searchGenders` de l'autre.
  - `searchGenders` vide signifie « tout le monde », par cohérence avec les filtres actuels.
  - `genderIdentity` vide : le membre ne figure que chez ceux qui cherchent tout le monde (sens fermé, FR-003).
  - Les blocages, dans les deux sens, et les écarts « Ne plus croiser » excluent la paire.
  - La fonction est testée sur une table de vérité complète.
- **Hors périmètre** : appliquer cette réciprocité à Découvrir. Le besoin est noté (#519), mais ce serait un changement de comportement pour les membres actuels.

## R5 — Quartiers sans trilatération

- **Décision** : les positions du lecteur et du voisin sont arrondies à une **grille de 0,1°** (environ 8 à 11 km) avant le calcul haversine. Paliers : Tout près ≤ 10 km, Dans ta ville ≤ 30 km, Ton département ≤ 80 km, Ta région ≤ 200 km, Plus loin au-delà. Un membre sans position va dans « Plus loin ». Ordre aléatoire dans un palier, et échantillon de 60 avatars au plus par visite, en commençant par les paliers proches.
- **Raison** : un attaquant qui déplace sa propre position (route de géolocalisation limitée à 12/min) et observe les changements de palier peut tracer des anneaux. Avec la grille, sa résolution tombe à la taille d'une maille, et les paliers larges multiplient l'incertitude. Les positions sont déjà floutées côté client.
- **Pas de PostGIS** : le dépôt n'en utilise pas (préfiltre par rectangle englobant, puis haversine en mémoire, `src/lib/geoloc.ts`). Avec environ 110 actifs, un seul `findMany` sélectif suffit.
- **Écartées** : les noms de commune ou de département. La ville est privée (`cityLabel`), et il n'existe aucun référentiel administratif.

## R6 — Temps réel : présence Pusher, sans client events

- **Constat** : les *client events* sont coupés volontairement, dans le code et dans le tableau de bord (#152). La Place utilise un flux SSE maison, une fonction longue avec un battement toutes les 30 s, coûteuse en Fluid CPU.
- **Décision** :
  - **Présence** : canal `presence-passage`. La route `/api/pusher/auth` l'autorise pour tout membre connecté, sous la garde de fonctionnalité, et signe avec `authorizeChannel(socketId, channel, { user_id: jeton })`. Le `user_info` reste vide.
  - **Jeton** : l'identifiant de membre chiffré (AES-256-GCM, clé dérivée par HKDF de `NEXTAUTH_SECRET`, IV aléatoire, expiration à 2 h). Il est opaque et non reliable d'une visite à l'autre. Aucun stockage.
  - **Croisement** : à chaque `member_added`, le client appelle `GET /api/passage/croiser?jeton=…`. Le serveur déchiffre le jeton, puis vérifie la compatibilité. S'il y a compatibilité, il renvoie la place de l'avatar dans la scène du lecteur. Sinon, il renvoie une **404 indistinguable** de celle d'un jeton invalide. Limite de fréquence.
  - **Messages** : `POST` en base, puis `after()` → `pusher.trigger(private-user-{dest}, 'passage', { rencontreId })` sans contenu. Le client relit la rencontre.
  - **Pas de positions partagées, pas d'indicateur d'écriture** (FR-007 amendée). Pas de webhook.
- **Reste observable** : la liste des membres du canal de présence révèle le **nombre** de jetons connectés à tout abonné. C'est accepté et documenté (aucune identité, aucun compteur affiché). Plafond Pusher : 100 membres par canal de présence, loin des volumes mesurés.
- **Écartées** :
  - les client events, contraires au #152 ;
  - un SSE maison, fonction longue et coûteuse ;
  - le sondage, interdit (FR-005).

## R7 — Avatars : catalogue partagé, liste blanche, rendu SVG client

- **Décision** :
  - **Catalogue** : `src/lib/passage/avatar/catalogue.ts` énumère les options (index courts, version `v`). La direction est **Affiche** (décision de l'opérateur, catalogue v2), reprise de `getlibre/014-avatars-adultes` ; Figurine, Croquis et Découpage sont écartés.
  - **Validation** : un validateur zod strict (`.strict()`, entiers bornés par la taille de chaque énumération, au plus 256 octets sérialisés) en est dérivé.
  - **Rendu** : `src/components/ui/Avatar.tsx` dessine le SVG à partir de la config.
  - **Garde** : un test vérifie la liste d'exclusions de FR-014, par une recherche de libellés interdits dans le catalogue (« kippa », « turban », « foulard », « drapeau », « brassard », « cagoule », « uniforme », « brosse »…).
- **Stockage** : la table `avatars` (`userId` PK, `config` JSON, `version`). Pas de colonne sur `profiles`, pour qu'aucune route de profil existante ne la sérialise par accident.
- **Écartées** : des images générées (coût, stockage R2) ; un catalogue en base (inutile, il évolue par PR).

## R8 — Rencontres, mots et modération

- **Décision** :
  - **Rencontres** : `passage_rencontres`, unique par paire ordonnée, avec un état de lecture par côté.
  - **Messages** : `passage_messages`, 280 caractères au plus, en clair, filtrés par `checkContent()` (mots bannis existants, `BannedWord`), `contientUnContact(texte, 'texte')` et `signalerLexique` (signal `lexique_arnaque`).
  - **Limites** : `passageMessage` 10/min par compte et 30/min par IP. Pour un candidat, en plus, `passageNouvelleRencontre` à 10 nouvelles rencontres par jour.
  - **Signalement** : on réutilise `Report` en ajoutant `passageSnapshot Json?`, les 20 derniers messages copiés au moment du signalement. La preuve survit ainsi à la purge des messages, sous la rétention des signalements (365 j).
  - **« Ne plus croiser »** : table `passage_ecarts`, réciproque à la lecture, sans durée.
- **Exclusion du Passage** : on réutilise `User.squareBannedUntil` (colonne existante, libellé admin « Exclu du Passage »), pour éviter une migration de renommage.
- **Écartées** : chiffrer les messages de bout en bout. Le signalement et les mots bannis exigent de les lire côté serveur, ce que la mention de transparence assume (FR-025).

## R9 — Pouce, cooptation et anti-triche

- **Décision** : table `passage_pouces` (unique `[rencontreId, donneurId]`), avec `cooptation` booléen et `motif` quand il est faux : `receveur_accueilli`, `donneur_non_eligible`, `quota`, `empreinte_partagee`.
  - **Éligibilité du donneur** : accueilli, compte d'au moins 14 jours, ni banni ni retiré ni exclu du Passage, quota non atteint (réglable, 3 par 7 jours).
  - **Empreinte partagée** : même `User.deviceId`. La comparaison de l'`ipHash` de `SignupTrace` a été retirée le 2026-12-07 (V7) : la trace est purgée à 7 jours, le donneur a 14 jours au moins, la parade ne se déclenchait jamais.
  - **Signaux de fiabilité** : deux nouveaux types dans `src/lib/fraude/signaux.ts`, `pouce_empreinte` (fort) et `pouces_anneau` (faible : A et B ne reçoivent leurs pouces que l'un de l'autre). `pouces_anneau` rejoint `TYPES_CONTEXTE`.
  - **Indice de sociabilité** : `src/lib/passage/sociabilite.ts`, dérivé à la lecture et importé seulement sous `/api/admin`, avec la même garde de fichiers que la fiabilité.
- **Seuil N et quota** : `SiteConfig.passageSeuilPouce` (5, bornes 1–50) et `SiteConfig.passageQuotaCooptation` (3, bornes 0–20), **sans `@map`** (piège connu de `SiteConfig`).

## R10 — Remplacer La Place

- **Décision** :
  - **Retiré** : les pages, routes membres, composants et outils admin de La Place (thèmes, présages, reset, SSE, réactions, signalements de messages), plus le `setInterval` de `SquareThemeBanner`.
  - **Gardé** : `BannedWord` et son admin, déplacés de « La Place » vers « Modération › Mots bannis ».
  - **Feature** : `square` devient `passage` dans le code. La migration **ne réécrit pas** `SiteConfig` : La Place est coupée en production, et la réécriture rallumerait La Place avant le merge puis livrerait le Passage éteint. `square` reste, ignoré.
  - **Redirections** : le proxy renvoie `/square` vers `/passage`.
  - **Navigation** : dans `APP_SECTIONS`, La Place devient Le Passage (`/passage`).
  - **Confiance** : `src/lib/trust/compute-level.ts` ne compte plus `squareReaction`.
  - **Tables** : les tables `square_*` restent en base, sans code. Leur suppression viendra dans un lot ultérieur. Leurs contenus, eux, sont vidés par la migration (décision du 2026-12-07) : sans code, plus rien ne les effaçait.
- **Raison** : décision de l'opérateur. Bonus de coût : la fonction SSE longue disparaît.

## R11 — Notifications et non-lu

- **Décision** :
  - **Non-lu** : il est dérivé des états de lecture des rencontres. `GET /api/chat/unread` renvoie en plus `passage: boolean`, sans nouvel appel. L'onglet Le Passage montre un `NotificationDot`.
  - **Push** : deux nouveaux `PushKind`, avec leur TTL et dans la whitelist :
    - `passage-mot` : « Quelqu'un t'a laissé un mot au Passage. », vers `/passage` ;
    - `accueil` : « Libre s'ouvre à toi. », vers `/discover`.
  - **Opt-in** : le push sur mot reçu respecte l'abonnement par appareil existant, et ne part qu'au premier mot non lu d'une rencontre (même règle que `hadUnreadBefore`).

## R12 — Rétention, export, CGU

- **Décision** : nouvelles règles dans `REGLES_RETENTION` :
  - `messagesPassage` : 30 j depuis `createdAt` ;
  - `rencontresPassage` : 365 j depuis le dernier message, en cascade sur les pouces ;
  - les écarts « Ne plus croiser » restent sans durée, comme les blocages.

  Purge par le trafic (`purgerRetention`), pas de cron.
- **Export (art. 15)** : `/api/users/me/export` ajoute l'avatar, les messages écrits, les pouces donnés et le **nombre** de pouces reçus, ce dernier seulement une fois le compte accueilli (P9 prime pour un candidat, décision du 2026-12-07). Le droit d'accès prime sur la règle produit « pas de compteur » : l'export est un geste volontaire, pas un écran. Il ne donne aucune identité de donneur, et la garde `tiers-never-leak` est étendue.
- **CGU / politique** : une section « Le Passage » dit que les échanges ne sont pas chiffrés de bout en bout, sont conservés 30 jours et sont lus en cas de signalement. Le pouce y est décrit comme visible de l'équipe seulement.

## R13 — Interface : règles de la charte

- **Décision** : avant le code, `DESIGN.md` reçoit les composants `Avatar`, `AvatarAtelier`, `PassageScene`, `PassageRencontre` et `PorteBoite`, ainsi que les familles de tokens `--av-*` (peaux, cheveux, tissus, maquillage), `--passage-*` (ciel, sol, silhouettes, halo) et l'exception « aucune couleur de drapeau » devenue sans objet. Les composants vivent dans `src/components/ui/` (bibliothèque) et `src/components/passage/` (assemblage).
- **Gate visuel** : la scène v3 (`getlibre/014-le-passage`) est validée par l'opérateur avant le code d'interface. Ensuite, E2E Playwright sur l'app servie : candidat redirigé, mot laissé, pouce visible à N messages, aucun scroll horizontal à 375 px.

## Constat hors périmètre

- `src/components/VersionWatcher.tsx` sonde `/api/version` toutes les 60 s sur chaque page ouverte : c'est un coût Fluid CPU permanent. À traiter dans un ticket à part (fichier statique ou en-tête de build), pas dans ce lot.
