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
  - `src/lib/features.ts` : la migration qui a réécrit `square` en `passage` dans les interrupteurs ;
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
