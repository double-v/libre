# Règles communes — développement sur ce serveur

<!-- server-rules-start -->
# Règles communes — développement sur Advantech

Ce fichier est la source unique des règles partagées par tous les projets hébergés
sur ce serveur (`advantech`, 192.168.1.116). Il est injecté dans chaque
`CLAUDE.md` de projet par `sync-claude-md.py`. Ne l'éditez pas à la main dans les
projets : vos modifications seraient écrasées au prochain sync.

## Conventions

- **Français partout** : code, commentaires, docstrings, commits, corps de PR.
  Les docstrings expliquent le *pourquoi*, pas le *quoi*.
- Commits : `feat(#NN): …`, `fix(#NN): …`, `docs(rex): …`.
- **Le corps de la PR doit contenir `Closes #N`.** Un titre `feat(#47): …` ne
  ferme rien : l'issue reste ouverte et désynchronise `state.md` (#39).
- **Ne merge pas de toi-même.** L'opérateur review et merge après chaque ticket,
  c'est son checkpoint — sauf pour les hotfixes explicitement autorisés. Même
  dans ce cas, le message de merge doit contenir `Closes #N`.
- **La PR s'ouvre en brouillon dès le premier push**, et le reste tant que le
  travail n'est pas fini. Ce n'est pas une convention de propreté : le brouillon
  est le seul signal « inachevé » que le juge *et* la boucle de reprise lisent
  tous les deux — `contract.py` viole le critère `pr` sur un brouillon (motif
  « la PR est en brouillon »), et `recover.py` classe une PR verte mais
  brouillon en `finish_draft`, pas en `merge`. La CI, elle, tourne sur les
  brouillons : on ne perd aucun retour.
- **Le passage en `ready` dépend du dépôt.**
  - Dépôt à **merge autonome** (documenté chez lui, `[merge] auto = true`) :
    l'agent fait `gh pr ready` lui-même, puis merge si le contrat est satisfait.
  - Dépôt **sans merge autonome**, c'est-à-dire le cas par défaut ci-dessus :
    la PR passe en `ready` **à la fin du développement et des tests**, et le
    merge reste le checkpoint de l'opérateur.
  **Surtout pas de passage précoce en `ready`.** Une PR marquée prête sur un
  travail en cours invite à une review sur un fragment ; sur un dépôt autonome,
  elle peut être mergée telle quelle. Oublier `gh pr ready` ne coûte qu'un
  retard, et il est visible : le contrat refuse en nommant le motif.

## GitHub — on n'écrit que chez soi

- **Toute écriture GitHub vise un dépôt de `double-v`.** Un verrou l'impose au
  moment de la commande (`skwillz/guards/`), sur tous les harnais : shim
  `gh`/`git` en tête de PATH, hook Claude Code, refus opencode.
- **Dans un checkout qui porte un remote étranger, `gh` ne devine pas juste.**
  Le 2026-08-27, `gh issue create` tapé dans le fork `hublot` a ouvert l'issue
  chez `linuxserver/Heimdall` : sans `gh repo set-default`, gh résout le dépôt
  de base vers le parent. Le verrou refuse désormais ce cas plutôt que de
  choisir à ta place.
- Si un refus tombe : nomme la cible (`gh <verbe> -R double-v/<dépôt> …`) et
  fixe le défaut du checkout (`gh repo set-default double-v/<dépôt>`). Ne
  contourne pas par `/usr/bin/gh` — c'est refusé aussi, et c'est le point.
- Écrire hors périmètre est une décision d'opérateur, jamais d'agent.

## Worktrees et branches

- **Ne travaille jamais directement sur le checkout principal** quand il est la
  source de vérité servie. Pour coder, `git worktree add`.
- **Emplacement canonique** : crée les worktrees sous
  `/home/w/projects/.worktrees/<nom-du-projet>/<branche>/`. Ne les crée jamais
  dans un dossier sibling du checkout principal (`<projet>-wt/`) : OpenCode
  déclenche un `project copy refresh` qui supprime ces copies extérieures qu'il
  ne reconnaît pas comme faisant partie du projet (#429).
- Un worktree sur une branche `fix|feat|chore/…` est compté comme **ticket en
  vol** par `recover.py` et bloque les lancements. Pour du travail hors-ticket,
  préfixe la branche `docs/…`.
- Nettoie avec `git worktree remove`, **jamais** `rm -rf`. Une entrée
  « prunable » est lue comme un ticket en vol.

## Tests — trois gates

```sh
.venv/bin/python -m pytest          # back
# ou le venv du projet

npm test                            # front / E2E
```

- La **CI** ne lance en général que les tests backend. Les tests front et E2E
  tournent localement.
- Toute PR qui touche le front doit passer `npm test`.
- Les **E2E navigateur** sont le seul gate qui voie des pixels réels (viewport,
  empilement, recouvrement). `cd e2e && npm test` vise l'app servie.

## Spec-driven — spec-kit en amont du backlog

Sur les projets équipés (`.specify/` présent), une feature part d'une **spec**,
pas d'une issue improvisée :

```
/speckit-specify → /speckit-clarify → /speckit-plan → /speckit-tasks
                                                          ↓
                        une issue GitHub par user story (pas par tâche)
                                                          ↓
                                                       /ghwork → PR → merge
```

- Les artefacts vivent dans `specs/NNN-slug/` **du dépôt**, versionnés avec le
  code : ils voyagent dans la PR et restent lisibles par l'agent suivant.
- `.specify/memory/constitution.md` porte la charte du projet ; chaque commande
  spec-kit la charge. Elle s'amende ici puis se répercute là-bas, jamais l'inverse.
- Le cœur de spec-kit **ne crée aucune branche git** (c'est l'extension `git`,
  qu'on n'installe pas) : il est donc sans danger sur un checkout servi.
- La maille d'issue est la **user story**. Une issue = un ticket = une PR = un
  checkpoint opérateur. Une issue par tâche `T0NN` inonde le backlog.
- Le vault Obsidian indexe et commente ; il ne duplique pas les specs.

## Hygiène de contexte — programme l'analyse, ne la lis pas

Chaque octet rendu par un outil entre dans la fenêtre de contexte et y reste
jusqu'à la fin de la session. Les trois règles ci-dessous s'appliquent sur tous
les harnais (Claude Code, opencode), avec les outils natifs — aucun plugin.

- **Pour compter, filtrer, agréger : écris le calcul, n'affiche que le
  résultat.** `grep -c`, `wc -l`, `awk`, `jq`, un script Python — jamais un
  `cat` de 800 lignes pour raisonner dessus. Un `head -1` ne vaut pas mieux :
  il jette l'information au lieu de la traiter.
- **Toute sortie longue va dans un fichier, puis se lit au `grep`.** Logs,
  `npm test`, `next build`, `pytest -v`, `gh api` paginé : redirige vers le
  scratchpad (`> "$SCRATCH/build.log" 2>&1`), puis ne remonte que les lignes
  utiles (`grep -nE 'error|FAIL' …`, `tail -20`). Seuil indicatif : ~200 lignes.
- **`Read` sert à éditer, pas à comprendre.** `Edit` a besoin des octets exacts,
  donc lire un fichier qu'on va modifier est justifié. Pour comprendre une base
  de code, extraire une valeur ou résumer : `grep -n` ciblé, `sed -n 'a,bp'`,
  ou un sous-agent d'exploration qui garde ses lectures hors du contexte
  principal.

Ce qui reste correct en direct : une sortie courte et fixe (`git status` sur un
arbre propre, `pwd`, `ls` d'un petit dossier) et toute commande qui **mute**
l'état (git, mv, mkdir). Ces règles gouvernent où vont les données, pas la forme
des réponses : la concision de la prose est un autre sujet.

## État opérateur

Les fichiers d'état opérateur (ex. `.claude/ghwork-state.md`) sont pilotés par
la boucle et/ou édités à la main. Ils sont fréquemment modifiés-non-commités
pour de bonnes raisons : **ne les balaye pas dans un commit qui n'est pas le
sien**. Vérifie ton `git status` avant chaque commit.

## UI — charte stricte

- DA Minitel/vidéotex, tokens CSS existants (`--faint`, `--dim`, rampes
  `clamp()`), thèmes télétexte + ambre. **N'invente pas de nouvelle DA** :
  réutilise les composants et tokens existants.
- Un « les tests de classes passent » ne prouve rien sur des pixels. Deux gates :
  1. **Prototype validé** pour toute nouvelle surface.
  2. **E2E navigateur** pour vérifier l'app réellement servie.
- Règle de mesure : **échantillonner plusieurs points d'un élément, jamais son
  seul centre** — un toast ou un overlay peut couvrir une partie seulement.
<!-- server-rules-end -->

# Libre (getlibre) — Guide d'ingénierie

Application de rencontre Next.js + Prisma + PostgreSQL. Ce fichier garde le
*non-évident* du repo. Les décisions design détaillées vivent dans `DESIGN.md` ;
les principes produit dans `PRODUCT.md` ; les règles spécifiques Next.js dans
`AGENTS.md`.

## Repository

Le remote canonique s'appelle **`libre`** (`git@github.com:double-v/libre.git`).
Toujours pousser vers `libre`, pas vers `origin` (ancienne URL). Si `origin`
est encore présent, ne l'utilise pas.

## Déploiement

Vercel + Neon. Configurer `.env` d'abord (voir `.env.example`).

## Lecture obligatoire avant de coder

Dans cet ordre :

1. **`PRODUCT.md`** — pourquoi le produit existe, persona, anti-références, 5
   principes (humain d'abord, chaleur, inclusion silencieuse, subtilité des
   récompenses, densité douce).
2. **`DESIGN.md`** — tokens couleur, typo, motion, components DS, shell unifié
   (#273), règles theming 2 axes (mode × skin), copy inclusive, safe-area.
3. **`AGENTS.md`** — règles spécifiques Next.js (version 16, breaking changes).

## Invariants de code

- **Copie en français uniquement** dans l'UI. "Tu" sans familiarité déplacée.
- **Zéro valeur inline** : couleurs, ombres, rayons, polices passent par les
  tokens Tailwind de `globals.css` (`@theme inline`).
- **Tout composant UI doit exister dans la Component Library** (`src/components/ui/`).
  Si un besoin n'y figure pas, le proposer dans `DESIGN.md` avant d'écrire du code.
- **Toute animation a son `prefers-reduced-motion: reduce`.**
- **Cibles tactiles ≥ 44 px**, focus ring coral.
- **Jamais de copie excluante** : "Croisements en chemin", pas "IRL" ; "à vous
  de choisir comment aller plus loin", pas "on se voit".

## Théming

Deux axes orthogonaux, gérés par `useThemePreference` :

- **Mode** (`light | dark | auto`) → classe `.dark` sur `<html>`.
- **Thème / skin** (`libre | libre-warm | cartoon | arcade | retro`) →
  `data-theme` sur `<html>`, registre `src/lib/site-themes.ts`.

Règles d'exposition :
- Landing + auth : **aucun** sélecteur (thème par défaut du site).
- App connectée : `ThemeToggle` (mode seul) dans `SiteNav`.
- Paramètres : `AppearanceSettings` pour skin + mode.
- Admin : `ThemeMenu` (popover complet mode×skin).

## Shell unifié (#273)

- **`SiteNav`** : nav unique sticky translucide, marque = pastille coral + cœur
  `HeartMark`. Variantes `guest` / `authed`. Remplace `TopNav`, `LobbyNav`, nav
  ad hoc `/manifesto`.
- **`SiteShell`** : conteneur central unique, largeur `content` (~1080px),
  `app` (512px) ou `reading` (720px).
- **Bottom tab bar** : nav principale mobile de l'app connectée (Découvrir,
  Messages, Le Passage, Profil), indépendante de `SiteNav`. Un candidat
  (spec 014) n'y voit que Le Passage et Profil.
- **`data-lobby`** : marqueur home-only pour l'ambiance always-dark. La garde
  `lobby-confinement.test.ts` (#282) échoue si elle fuit hors de la home.

## Données des membres hors de portée des agents IA (règle gravée, 2026-10-05)

Décision de l'opérateur, non négociable : **aucune donnée personnelle d'un
membre n'entre dans le contexte d'un agent IA**, quel que soit le fournisseur
du modèle (Anthropic ou autre) ou le harnais (Claude Code, opencode…). Ce que
l'agent lit part chez le fournisseur ; la vie privée des membres ne se négocie
pas contre le confort du développement.

- **Interdit dans le contexte** : lignes de base, profils, pseudos, e-mails,
  bios, réponses, villes, positions, photos, messages (même chiffrés),
  identifiants de membres, journaux de prod bruts qui en contiennent.
- **Permis** : des **agrégats** (comptes, taux, distributions) calculés par un
  script, dont **seul le résultat** sort. Toute case inférieure à 5 s'affiche
  « < 5 » : sur une petite base, un petit nombre ré-identifie.
- **Comment** : jamais de `findMany` imprimé, de `SELECT *`, de dump ni de
  `console.log` d'un objet membre. Le script compte en base ou en mémoire et
  n'imprime que des nombres. Les journaux Vercel se filtrent et se comptent,
  jamais ne se lisent en brut.
- **Déboguer le cas d'un membre** : l'opérateur regarde lui-même dans l'admin ;
  l'agent travaille sur des données factices, ou sur ce que l'opérateur lui
  rapporte en le décrivant.
- **Outillage** : les vues statistiques de suivi passent par des scripts ou
  des skills d'agrégation anonymisée, conçus pour ne rien laisser sortir
  d'autre que des agrégats.

## Sécurité

- Messagerie chiffrée de bout en bout : ECDH P-256 + AES-256-GCM entre les appareils.
- Vault/escrow actif par défaut : la clé privée de chaque compte est chiffrée côté
  serveur (`CHAT_ESCROW_KEY`) et restituée via `GET /api/users/keys/me`. Le
  service a donc une **capacité technique de déchiffrement** ; ce n'est pas du
  zero-knowledge pur. Les cas limitatifs d'accès (signalement, obligation légale,
  modération ciblée) sont documentés dans les CGU §9.1.
- GPS flouté côté client (`crypto.getRandomValues`) avant envoi.
- Distances arrondies (buckets anti-trilatération).
- Rate limiting par endpoint via `@upstash/ratelimit`.
- Validation clés publiques ECDH côté serveur.
- Whitelist champs modifiables (pas de mass assignment).
- Headers CSP, HSTS, X-Frame-Options, Permissions-Policy.
- Age gate 18+ à l'inscription via `birthDate` (validation côté client et serveur).
- Ville saisie à la main (spec 004) : `Profile.positionSource` / `cityLabel` sont
  **privés** — jamais dans une réponse lue par autrui ni dans une charge utile
  push. Garde : `src/__tests__/city-label-never-leaks.test.ts` (base factice qui
  honore `select`). Géocodage serveur sans clé (IGN Géoplateforme + Photon),
  `src/lib/geocoding.ts`.
- Parcours d'accueil (spec 005) : `Profile.onboardingStep` est **privé** lui
  aussi — même garde de non-fuite. Le serveur garde le max (jamais de recul).
- Faux profils (spec 006) : `User.retraitAt` et `ProfileSignal` sont **privés**
  (même garde). Contact externe **fort** refusé à l'écriture de la bio
  (`src/lib/fraude/contact.ts`) ; le pseudo garde sa règle (#459,
  `src/lib/contact.ts`). Texte des photos lu par `tesseract.js` dans `after()`,
  modèle embarqué, aucun réseau : le paquet reste dans `serverExternalPackages`
  et ses fichiers dans `outputFileTracingIncludes`.
- Réciprocité miroir (spec 008) : l'intention d'autrui (`relationshipType`)
  est **voilée** pour une lectrice qui n'a pas déclaré la sienne — clé omise,
  `relationshipTypeVeiled: true` à la place. Décision unique `intentionFor`
  (`src/lib/profile-visibility.ts`) ; le filtre d'intention de Découvrir est
  ignoré dans ce cas (sinon il sert à deviner). « je verrai en chemin » compte
  comme une déclaration. Garde par route : `src/__tests__/intention-never-leaks.test.ts`
  — y ajouter toute route qui sérialise l'intention d'autrui.
- Questions en miroir (spec 009) : la réponse d'autrui à une question (texte
  **et** choix) ne sort que vers une lectrice qui a une réponse **publiée** à
  la même question — décision unique `answersFor` (`src/lib/answers.ts`) ;
  réponse retirée par la modération jamais envoyée à autrui. Banque dans le
  code (`src/lib/questions.ts`, clés stables, modifiée par PR). Détection de
  contact partagée `src/lib/contact.ts` (mode `pseudo` / `texte`). Garde par
  route : `src/__tests__/answers-never-leak.test.ts`.
- Indice de fiabilité (spec 010) : signaux de comportement (blocages en
  rafale, rafale de likes, retour d'un banni, lexique de l'arnaque, indices de
  contexte) dans `profile_signals` ; niveau **dérivé, jamais stocké**
  (`src/lib/fraude/fiabilite.ts`), lu par l'admin seulement. Les indices de
  contexte (`TYPES_CONTEXTE`) n'agissent qu'à trois types différents.
  Appareil, e-mail et IP n'existent qu'en HMAC à clé dérivée de
  `NEXTAUTH_SECRET` (`empreinte-identite.ts`) ; le fuseau n'est jamais écrit.
  `User.verifInviteeAt` est **privé** : invitation automatique au selfie,
  **sans retrait** (RGPD art. 22) — le retrait reste un geste de modérateur.
  Journal : `adminId` nul = action automatique. Garde :
  `src/__tests__/city-label-never-leaks.test.ts`.
- Indices de connexion (spec 013, #563/#564) : pays (`x-vercel-ip-country`
  seul) et nature du réseau (table embarquée, générée par
  `scripts/reseaux/generer-table.mjs`), observés après une inscription ou une
  connexion **réussie** (`src/lib/connexion/`). `User.paysConnexionVus` et
  `Profile.paysVille` sont **privés**, même pour soi ; l'adresse n'est ni
  stockée ni journalisée. Même garde de non-fuite.
- Selfie au code manuscrit (spec 012, US1/US2) : le serveur tire quatre
  chiffres 2–9 (`src/lib/verification/code.ts`), une ligne par membre dans
  `verification_codes`, écrasée à chaque tirage (révocation), effacée à la mise
  en file par un `deleteMany` conditionnel (un seul envoi passe). Le code est
  contrôlé **avant** de stocker l'image. Lecture OCR dans `after()`, indice
  seulement (`code_lu`), **jamais** renvoyée au membre ni décisive. Après trois
  refus consécutifs, 24 h d'attente, **dérivée** des demandes (`droitTirage`),
  jamais stockée. `verification_codes`, `code_lu`, `code_attendu`,
  `sans_donnees_appareil` sont **privés** (même garde). Les routes membres ne
  lisent aucun identifiant (session seule). Plafonds par compte **et** par IP
  (`verifCode*`, `verifEnvoi*`).

## Notifications (spec 003, #389–#393)

- **Jamais de nombre côté membre** : `NotificationDot` (présence), pas de compteur.
  `CountChip` est réservé aux surfaces admin. Garde : `src/__tests__/no-unread-count.test.ts`.
- **Le non-lu est dérivé de `readAt`**, jamais stocké ; le temps réel ne fait que
  déclencher un rechargement (`useUnread`).
- **Charge utile push sans contenu ni nom** : `buildPayload` (`src/lib/push/server.ts`)
  est une whitelist — ni texte de message, ni `displayName`, ni motif de signalement.
  Test : la charge sérialisée ne contient aucun champ sensible.
- **Push opt-in, par appareil** : abonnement dans `push_subscriptions`, activé
  uniquement sur un clic dans Paramètres (`PushSettings`) ou, une fois par
  appareil, sur la proposition en fin de parcours d'accueil (`StepPush`,
  spec 005 — même `enablePush()`, refus mémorisé en `localStorage`), retiré au désabonnement,
  à la déconnexion (`logout()`) et avec le compte (cascade). Une notification par
  conversation jusqu'à lecture (`hadUnreadBefore`).
- **Effets `after()` best-effort** : tout envoi push (message, match, signalement,
  retour) est planifié après la réponse et ne change jamais son statut ; sans
  `VAPID_PRIVATE_KEY`, no-op journalisé. Journaux sans PII (`push.send.failed`
  avec kind + statut, jamais d'endpoint ni d'identifiant).
- **Push `verification` (spec 012)** : « Ta vérification a une réponse », vers
  `/verify`, sans décision ni motif. Repère sur la roue dentée dérivé de
  `verification_requests.vue_at` (`useVerificationStatut`).
- **Réponse aux retours (#477)** : une seule réponse par retour, jamais
  modifiée (`POST /api/admin/feedback/[id]/reply`, écriture conditionnée à
  `reply: null`). Elle ne se lit que dans Paramètres › Mes retours : le push
  `feedback-reply` et l'e-mail ne portent ni son texte ni celui du retour.
  Non-lu dérivé de `replyReadAt`, point sur la roue dentée (`useFeedbackReply`).
  Statut `replied` = clos pour la purge de rétention.

## Parcours d'accueil (spec 005, #135/#342/#343/#411)

- `/bienvenue` : trois étapes **passables** (photo · ce que je cherche · où),
  puis la proposition push. Aucune API nouvelle : chaque étape passe par les
  routes du profil, des photos et de la géoloc. « Plus tard » n'est jamais
  désactivé.
- Entrée par la **garde de Découvrir** (`mustOnboard`) — l'inscription ne
  connecte pas (vérification e-mail), Découvrir lit déjà le profil.
- **Règle sur l'existant appliquée une fois, en SQL** (migration
  `onboarding_step`) : un profil qui avait déjà photo, type ou position est
  réputé « terminé ». Ne pas rejouer cette règle côté client.
- **Carte de relance** (`ProfileNudgeCard`) : première cellule de « Pour toi »,
  copie dans `NUDGE_COPY` gardée sans chiffre ni référence aux autres (test).
  Écartée 7 jours par appareil (`libre:nudge-dismissed`).
- **« Pour toi » trie les visages d'abord** (photo, puis activité) sur les deux
  chemins, en mémoire, avec le curseur composite de « À proximité ».
- Mesure : bloc `onboarding` de `GET /api/admin/stats` (surface admin seulement).

## Interrupteurs de fonctionnalités (#418)

- `SiteConfig.featuresDisabled` (liste de ce qui est **coupé** : `checkin`,
  `crossings`, `passage`) ; vide = tout activé. Pas de `@map` sur `SiteConfig`.
- Admin : `/admin/features` (`FeatureSwitches`) → `PUT /api/admin/features`,
  journalisé `SET_FEATURES`. App : `GET /api/features` + hook `useFeatures`
  (optimiste « tout activé », réponse normalisée : seul un `false` coupe).
- `accueil_auto` (spec 014, FR-032 bis), **coupé par défaut** et interne (jamais
  dans `GET /api/features`) : accueil sans modérateur des candidats sans rien à
  examiner, déclenché par le trafic (`src/lib/passage/accueil-auto.ts`). Il
  n'ouvre que ; aucun refus automatique (RGPD art. 22).
- **Toute route API d'une fonctionnalité coupable commence par**
  `const refus = await gardeFeature('…'); if (refus) return refus;`
  (`src/lib/features-server.ts`, cache 15 s). Garde :
  `src/__tests__/features-gardes.test.ts` — y ajouter toute nouvelle route.
- Pages : le proxy renvoie `/passage` et `/crossings` vers `/en-pause` ; la
  copie membre est unique (`COPY_EN_PAUSE`, plus une phrase pour le candidat
  quand le Passage est coupé), jamais « désactivé par l'admin ».
