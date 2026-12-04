# Quickstart — valider le Passage de bout en bout

On travaille sur une base **locale** (PostgreSQL + seed), jamais sur Neon pour les écritures. Voir la mémoire « tester la livraison en local ».

## Prérequis

- Le worktree `feat/014-le-passage`, avec `node_modules` copié par `cp -al` (pas de symlink : Turbopack panique), `.env` et `npx prisma generate`.
- Une base locale de test : `npm run test:db`, ou `scripts/base-de-test.sh`.
- Des clés Pusher de développement dans `.env`. Sans elles, le Passage reste utilisable en asynchrone : c'est un scénario à vérifier aussi.
- Chromium en cache pour Playwright (`PLAYWRIGHT_HOST_PLATFORM_OVERRIDE=ubuntu24.04-x64`).

## Les quatre gates locaux

```sh
npx vitest run > "$SCRATCH/vitest.log" 2>&1; tail -5 "$SCRATCH/vitest.log"
BASE_DE_TEST=1 npx vitest run tests/integration > "$SCRATCH/integ.log" 2>&1; tail -5 "$SCRATCH/integ.log"
npx tsc --noEmit
npx eslint src
npx playwright test tests/e2e/passage*.spec.ts
```

## Scénarios

| # | Scénario | Résultat attendu | Référence |
|---|---|---|---|
| Q1 | Seed : un compte vieux de 40 jours, un de 10 jours, un neuf ; migration appliquée | Le premier est accueilli, les deux autres sont candidats | FR-030 |
| Q2 | Le candidat ouvre `/discover`, `/messages`, puis appelle `GET /api/discover` | Redirection vers `/passage` avec une phrase ; l'API répond 403 `candidat` | US3-2 |
| Q3 | Le candidat entre dans le Passage | Avatar tiré au hasard, quartiers remplis de voisins compatibles assoupis, aucun chiffre | US1-1, US2-1 |
| Q4 | Il laisse un mot à un assoupi ; le destinataire se connecte | La boîte au drapeau levé et le point sur l'onglet apparaissent ; le mot est lisible et on peut y répondre | US1-2/3 |
| Q5 | Cinq messages, dont au moins un de chaque côté | Le geste du pouce apparaît ; il est donné une seule fois ; rien n'est visible chez le receveur | US5 |
| Q6 | L'admin ouvre « Membres › Candidats » | Il voit le candidat avec ses rencontres et ses pouces. « Accueillir » ouvre l'accès ; le push part | US3-4/5/6 |
| Q7 | Deux navigateurs compatibles en même temps | Ils passent d'assoupi à éveillé et s'écrivent en direct. Un troisième, incompatible, ne voit rien | US4 |
| Q8 | Un mot contient un e-mail, puis un mot banni | Refus avec une phrase explicative | US6-1 |
| Q9 | Signaler depuis une rencontre | Le signalement est dans la file, avec la copie des derniers messages | US6-2 |
| Q10 | Couper `passage` dans `/admin/features` | `/passage` mène à `/en-pause` ; les routes répondent 403 `feature_disabled` ; le candidat voit la phrase d'attente | US7 |
| Q11 | `/square` | Redirection vers `/passage` ; l'onglet s'appelle Le Passage | FR-040 |
| Q12 | Mobile 375×812 et ordinateur 1280×800, jour et nuit, mouvement réduit | Aucun scroll horizontal de page, cibles ≥ 44 px, pas de marche animée en mouvement réduit. Échantillonner plusieurs points de chaque élément | FR-043 |
| Q13 | Onglet réseau pendant une visite de 5 minutes sans écrire | Au plus 3 appels à l'application (entrée, auth Pusher, `croiser` éventuel), aucun appel périodique | SC-004 |

## Mesure à J+30 (agrégats seulement, cases < 5 masquées)

Elle mesure la part des candidats accueillis, le délai médian d'accueil, les rencontres qui dépassent N messages et les mots restés sans réponse (SC-007). Elle passe par un script en lecture seule qui n'imprime que des nombres.
