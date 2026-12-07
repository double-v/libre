# Contrôles du lot 014, à reporter dans le corps de la PR

Ce fichier recueille les résultats que `tasks.md` demande de consigner dans
la PR (T073, T079, T080, T083). Il est reporté dans le corps de la PR #577 au
moment de sa sortie du brouillon.

## T073 : plus de La Place dans `src`

Commande : `grep -rn "square\|La Place" src | grep -v "^src/generated/"`,
relevée le 2026-12-05. Elle renvoie 40 lignes :

- **24 lignes** pour la colonne `squareBannedUntil` (`square_banned_until`),
  gardée : l'exclusion du Passage la reprend.
- **2 lignes** de Tailwind (`aspect-square`), sans rapport avec La Place.
- **14 lignes** de commentaires ou de garde, toutes justifiées :
  - `src/proxy.ts` : la redirection des anciens liens `/square` vers `/passage` (R10, Q11) ;
  - `src/lib/moderation/reperes.ts` : le libellé `SQUARE_BAN`, pour lire les anciennes entrées du journal ;
  - `src/lib/features.ts` : l'interrupteur `square`, resté stocké et ignoré (la migration ne le réécrit pas en `passage`) ;
  - `src/app/globals.css` : la règle `.panel-flush p`, dont le commentaire cite un constat historique ;
  - les mots bannis (`mots-bannis.ts`, sa page admin, son test), venus de l'ancienne admin de La Place ;
  - la page de la confiance et son test, qui vérifie que La Place n'y figure plus ;
  - `src/__tests__/features-gardes.test.ts` et `src/app/api/passage/messages/route.ts` : des commentaires d'histoire.

Le client Prisma généré (`src/generated/`) garde les modèles `SquareMessage`,
`SquareReaction`, `SquareMessageReport` et `SquareThemeConfig` : les tables
restent dans le schéma, rien ne les lit plus. Leur suppression demanderait une
migration, hors de ce lot.

Retirés avec La Place : le sélecteur de GIF (`GifPicker`, `api/place/gifs`,
`lib/giphy.ts`) et `media-src https://*.giphy.com` dans la CSP, qui ne
servaient qu'à elle ; `vercel.json`, qui ne portait que les deux crons de La
Place, déjà morts faute de `CRON_SECRET` ; `prisma/seed-square-themes.ts` et
le script `seed:square`.

Le facteur de confiance « A réagi sur La Place » (+5) disparaît du calcul.
Le score maximal passe de 85 à 80, et le palier le plus haut (80) reste
atteignable.

## T077 : E2E sur l'app servie

Base PostgreSQL 17 jetable, jeu factice `prisma/seed-passage-014.sql`,
`next dev` sur l'app réelle. Projet Playwright `passage`, un seul worker :
**20 tests verts, deux passages de suite** sans remise à zéro de la base
(candidat et sas, Q4 mot, Q5 pouce, Q6 accueil par l'équipe, Q12 mobile et
bureau aux trois heures du ciel, mouvement réduit).

Deux défauts réels trouvés en route, corrigés dans le lot :

- la première entrée au Passage cassait sous deux appels simultanés
  (création concurrente de l'avatar, P2002) : la page affichait « Le Passage
  n'a pas pu s'ouvrir ». Test d'intégration rouge, puis vert ;
- sous 440 px, le libellé « Mon avatar » recouvrait le dernier point des
  quartiers (3 points peints sur 6) : il passe en texte pour lecteur d'écran
  à cette largeur.

## T078 : Q13, pas de sondage

`tests/e2e/passage-reseau.spec.ts`, en temps réel : **5 minutes sans geste,
0 appel à l'application**, donc aucun appel répété.

À l'entrée, le Passage fait un seul appel qui lui est propre
(`GET /api/passage`). Les autres viennent de la coque connectée, commune à
toutes les pages : `/api/features`, `/api/auth/session`,
`/api/feedback/mine/unread`, `/api/moderation/verify`, `/api/users/skin`,
`/api/chat/unread`, `/api/users/consent`, `/api/users/profile`. Le serveur
de dev double certains appels (double montage de React en mode strict).
Pusher n'est pas configuré sur la base locale : l'auth de présence n'a pas
pu être comptée, elle reste à observer sur la prévisualisation.

## T079 : les quatre gates locaux

Relevés le 2026-12-05 sur `8bbaf4b`, sorties dans le scratchpad :

| Gate | Résultat |
|---|---|
| `npx vitest run` | 3 484 verts sur 3 485, puis le dernier vert, relancé seul |
| `npm run test:db` (intégration, PostgreSQL jetable) | 354 fichiers, **3 744 verts** |
| `npx tsc --noEmit` | 0 erreur |
| `npx eslint` | 0 erreur, 34 avertissements |

L'échec isolé de vitest est le test de performance de l'OCR
(`lecture-photo.test.ts`, plafond de 60 s), dépassé parce que tsc, eslint et
un serveur de dev tournaient en même temps. Relancé seul : 4 sur 4. Le lot ne
touche pas à l'OCR.

## T080 : mutations ciblées

Chaque mutation est appliquée seule, puis le code est restauré. Toutes sont
attrapées :

| Mutation | Tests qui la tuent |
|---|---|
| `exigerAccueil` retiré de `POST /api/likes` | garde `candidats-gardes` : 2 échecs |
| variante : l'appel reste, son refus est ignoré | intégration `passage-sas` : 1 échec (403 candidat, aucun like écrit) |
| « un de chaque côté » retiré du seuil du pouce (`seuilAtteint`) | 1 échec sur 78 |
| grille de 0,1° passée à 0,01° (`MAILLES_PAR_DEGRE`) | 2 échecs sur 242 |
| `croiser` : une des causes répond 403 au lieu de la 404 uniforme | 12 échecs sur 78 |

La variante n'était pas couverte au départ : la garde statique voit l'appel,
et les tests unitaires de la route simulent le sas. `passage-sas` vérifiait
le comportement réel sur trois lectures seulement ; il couvre désormais une
écriture, `POST /api/likes`, refusée sans rien écrire en base.

## T081 : trois revues

Trois revues sur le lot complet, le 2026-12-07 :

- **`/code-review high`** : 9 constats ;
- **`/revue-metier`** : 22 constats retenus par le vérificateur (V1 à V22) ;
- **sécurité** : aucun constat exploitable. La skill `/security-review`
  échoue sur ce checkout (`origin/HEAD` inconnu) ; un sous-agent l'a remplacée,
  avec la même consigne.

### Corrigés sans décision d'opérateur

| Constat | Correctif |
|---|---|
| V1 | le mode invisible s'applique au Passage |
| V2 | `POST /api/moderation/report` ne renvoie plus les réponses de la cible |
| V5 | la boîte ne se lève plus sur un mot effacé par la rétention |
| V6 | (0,0) n'est plus une position |
| V11 | phrases de refus |
| V14 | un candidat accueilli n'est plus renvoyé au Passage par le cache du proxy |
| V20 | la page en pause ne promet plus d'accueil « bientôt » |
| V21 | commentaire des interrupteurs |

V13 est démenti sur PostgreSQL réel : l'upsert de `trouverOuCreer` est natif.
Le test reste comme garde.

### Décisions de l'opérateur (2026-12-07), appliquées

Chaque correctif part d'un test rouge.

| Constat | Décision | Preuve |
|---|---|---|
| V3 | l'export d'un candidat omet le nombre de pouces reçus, sans même le lire, et la note le dit ; P27 amendé (P9 prime) | `tiers-never-leak` |
| V4 | un like vers un candidat est gardé sans match ni annonce ; le match naît à l'accueil s'il tient encore (ni blocage, ni retrait, ni bannissement, l'autre accueilli), et l'autre reçoit le push `match` | `likes/route.test`, intégration `passage-match-differe` (8 cas) ; mutants « blocage ignoré » et « retrait ignoré » tués |
| V7 | la parade « même connexion à l'inscription » est retirée du code, de P6, de FR-036 et des tests ; seul l'appareil fait l'empreinte | intégration `passage-pouces` |
| V8 | la migration n'accueille que les comptes **confirmés** de plus de 30 jours | intégration `passage-migration` |
| V9 | un mot du Passage lève le signal du lexique sans extrait | `lexique-sans-extrait`, `passage/messages` |
| V10 | la migration vide `square_messages`, `square_reactions` et `square_message_reports` ; les tables partent dans un lot ultérieur | intégration `passage-migration` |
| copie | « Ton mot l'attendra ici pendant un mois au plus. », dans le toast et sous la porte du voisin | `PassageRencontre.test`, E2E `passage-mot` |
| V22 | baisse de 85 à 80 acceptée | rien à faire |

**Attention, V10** : la migration s'applique sur la base partagée dès la
prévisualisation Vercel. La Place servie par `main` est donc vidée avant le
merge. C'est le choix de l'opérateur.

### Gates après les décisions

| Gate | Résultat |
|---|---|
| `npm run test:db` | 3 769 réussis, 2 échecs, corrigés puis relancés : le test du cache du proxy affirmait encore l'avant-V14, et le hub lisait l'ancien retour d'`accueillir` |
| `npx tsc --noEmit` | 0 erreur |
| `npx eslint src tests --quiet` | 0 erreur |
| E2E `--project=passage` | 21 sur 21, deux fois |
| `next build` (sans `migrate deploy`, base locale) | réussi ; seul bruit, les journaux `getCurrentSiteTheme` du rendu statique, venus de fichiers que le lot ne modifie pas |
| E2E après la relecture (T082) | 21 sur 21 |

### Laissés pour la suite

V12, V15, V16, V17, V18 et V19 sont mineurs. Ils sont remontés à l'opérateur.

## T082 : relecture du français

Environ 265 chaînes relues : UI membre et admin, erreurs d'API, push, export,
CGU, confidentialité, catalogue d'avatar. 14 corrections appliquées, dont :

- les quartiers : « Tu es dans le quartier « Ton département » » ne se lisait
  pas. Chaque quartier a maintenant sa phrase (« Ici, les personnes que tu
  croises habitent dans ton département. ») et son libellé pour le lecteur
  d'écran (« Aller dans ton département ») ;
- « Aucun » couvre-chef, « ni… ni… » sans virgule, ordre « Courts crépus » ;
- « 96 px » et « 48 px » deviennent « Grand portrait » et « Petit portrait » ;
  « Tirer un avatar au hasard » ; « Façon de se déplacer » ;
- « avant de se voir » devient « avant d'aller plus loin » (copie inclusive) ;
- côté admin, accords neutres (« Ce compte n'a accès… ») et un message
  d'erreur en phrase complète ; le libellé du signal `pouce_empreinte` ne cite
  plus la connexion, retirée par V7.

Laissé de côté : « Ne plus croiser » → « Ne plus croiser {pseudo} ». Un
pseudo long risque de faire déborder le bouton à côté de « Signaler », et
cela n'a pas été vérifié en pixels.

## T083 : Pusher

Constat du 2026-12-07 : Pusher n'avait jamais été configuré. Aucune variable
`PUSHER_*` n'existait sur Vercel, et le temps réel (chat, `new-match`) se
repliait en silence depuis mai. L'opérateur a créé l'app le jour même :

- cluster `eu`, valeur par défaut du code ;
- **client events OFF** (#152) ;
- les six variables (`PUSHER_APP_ID`, `PUSHER_KEY`, `PUSHER_SECRET`,
  `PUSHER_CLUSTER`, `NEXT_PUBLIC_PUSHER_KEY`, `NEXT_PUBLIC_PUSHER_CLUSTER`)
  posées en Production, noms vérifiés par `vercel env ls`.

La CSP autorise déjà `wss://ws-*.pusher.com`. Le temps réel s'allumera au
déploiement du merge, pour le Passage comme pour le chat, qui ne l'a jamais
eu en prod.
