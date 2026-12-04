# Implementation Plan: Le Passage

**Branch**: `feat/014-le-passage` | **Date**: 2026-12-04 | **Spec**: [spec.md](spec.md)

**Input**: Feature specification from `specs/014-le-passage/spec.md`

## Summary

Le Passage remplace La Place. C'est une scène à défilement horizontal où chaque membre est un avatar Figurine. Les membres actifs sur 30 jours y sont répartis par paliers de distance (grille de 0,1°, ordre aléatoire) et filtrés par une réciprocité `searchGenders` construite côté serveur. On s'y laisse des mots, et on s'y parle en direct quand deux membres sont présents en même temps (présence Pusher à jetons opaques, sans client events). Les nouveaux inscrits, et les comptes de moins de 30 jours à la mise en service, sont **candidats** : le serveur leur ferme tout sauf le Passage et leur profil, jusqu'à ce que la modération les accueille à la main. Elle s'appuie pour cela sur les pouces reçus après N messages, un signal admin seulement. La livraison tient en **une PR**.

## Technical Context

**Language/Version**: TypeScript 5, Node 22
**Primary Dependencies**: Next.js 16 (App Router, `proxy.ts`), React 19, Prisma 7, NextAuth 4 (JWT), Pusher (`pusher` 5.3, `pusher-js` 8.5), zod, Tailwind v4
**Storage**: PostgreSQL (Neon), sans PostGIS ; une migration additive écrite à la main
**Testing**: Vitest (unitaires, gardes transverses, intégration `BASE_DE_TEST=1` sur PostgreSQL réel), Playwright (E2E sur l'app servie)
**Target Platform**: Vercel Hobby (Fluid CPU), PWA mobile d'abord
**Project Type**: application web (Next.js, front et API dans le même dépôt)
**Performance Goals**: au plus 3 appels serveur par visite hors messages, aucun sondage, scène fluide sur un mobile moyen, mouvement réduit honoré
**Constraints**: aucune donnée de membre dans le contexte de l'agent (données factices) ; dépôt public ; client events Pusher interdits (#152) ; tokens uniquement ; cibles ≥ 44 px
**Scale/Scope**: ~110 membres actifs sur 30 j, 3 à 4 candidats par jour, 60 avatars au plus par visite, moins de 100 connexions simultanées

## Constitution Check

| Principe | Verdict | Justification |
|---|---|---|
| I. L'humain d'abord | ✅ | Aucun compteur, aucune course aux pouces. L'asynchrone respecte le rythme réel. La Place, éphémère et vide, disparaît |
| II. Français, copie inclusive | ✅ | Phrases complètes, avatars sans genre ni cliché, « Croisements en chemin » conservé |
| III. Vie privée | ✅ | Paliers sur grille, jetons opaques, statut et pouces privés, gardes de non-fuite étendues, fermeture par défaut (réciprocité, `exigerAccueil`). La mention de non-chiffrement est adossée à un test |
| IV. Design System | ⚠️ → ✅ | Nouveaux composants et tokens : ils sont **proposés dans `DESIGN.md` avant le code** (première tâche du lot) |
| V. Pixel | ⚠️ → ✅ | Prototype v3 `getlibre/014-le-passage` à valider par l'opérateur **avant** le code d'interface ; E2E sur l'app servie avant le merge |
| VI. Une story = une PR | ⚠️ écart assumé | L'opérateur demande **une seule PR** pour le lot (mode « branche tampon par lot »). Chaque user story garde son issue, et la PR les ferme toutes |
| Gates qualité | ✅ | vitest, tsc, eslint, E2E, plus intégration sur PostgreSQL réel pour les gardes d'accès |
| Contraintes techniques | ✅ | Migration additive (tables `square_*` gardées), effets post-persist en `after()` best-effort, `SiteConfig` sans `@map` |

Re-vérification après conception : aucune violation nouvelle. L'écart VI est documenté dans Complexity Tracking.

## Project Structure

### Documentation (this feature)

```text
specs/014-le-passage/
├── spec.md
├── plan.md            # ce fichier
├── research.md        # R1–R13
├── data-model.md
├── contracts/api.md
├── securite.md        # modèle de menaces P1–P27
├── quickstart.md      # Q1–Q13
├── checklists/requirements.md
└── tasks.md           # /speckit-tasks
```

### Source Code (repository root)

```text
prisma/
├── schema.prisma                         # +avatars, passage_*, users.accueil_*, site_config.passage*, reports.passageSnapshot
└── migrations/2026120412xxxx_le_passage/ # additive + règle sur l'existant + array_replace square→passage

src/lib/passage/
├── acces.ts            # exigerAccueil(userId), OUVERTES_AUX_CANDIDATS, PREFIXES_OUVERTS (pages)
├── reciprocite.ts      # seCroisent(a, b) — pure
├── quartiers.ts        # grille 0,1°, paliers, échantillon aléatoire — pur
├── jeton.ts            # chiffrer/déchiffrer le jeton de présence (AES-GCM, HKDF)
├── voisins.ts          # requête des actifs 30 j + filtres (blocages, écarts, visibilité)
├── rencontres.ts       # créer/lire/marquer lu, nbMessages, aEcrit*
├── pouces.ts           # éligibilité, cooptation, motif, signaux
├── sociabilite.ts      # indice dérivé (admin seulement)
├── reglages.ts         # lecture SiteConfig passage* (cache court)
└── avatar/
    ├── catalogue.ts    # options Figurine, version, exclusions
    ├── valider.ts      # zod strict dérivé du catalogue
    └── tirage.ts       # avatar aléatoire sans pin's

src/app/api/passage/
├── route.ts                    # GET entrée
├── avatar/route.ts             # PUT
├── croiser/route.ts            # GET
├── messages/route.ts           # POST
├── rencontres/[id]/route.ts    # GET
├── pouces/route.ts             # POST
├── ecarts/route.ts             # POST
└── signalements/route.ts       # POST
src/app/api/admin/membres/[id]/accueil/route.ts
src/app/api/admin/passage/reglages/route.ts
src/app/api/pusher/auth/route.ts          # + presence-passage
src/app/api/chat/unread/route.ts          # + passage: boolean

src/app/(main)/passage/{page,layout}.tsx  # remplace (main)/square
src/components/ui/{Avatar,AvatarAtelier}.tsx
src/components/passage/{PassageScene,PassageQuartier,PassageRencontre,PorteBoite,PassageAccueilCandidat}.tsx
src/hooks/{usePassagePresence,usePassage}.ts
src/components/admin/{FileCandidats,PassageReglages}.tsx + bloc Passage dans FicheMembre

src/proxy.ts                # candidats → /passage ; /square → /passage ; FEATURE_PAR_PAGE passage
src/lib/features.ts         # square → passage
src/components/ui/AppSections.tsx   # La Place → Le Passage
src/lib/push/server.ts      # kinds passage-mot, accueil
src/lib/retention/{regles,purge}.ts # messagesPassage, rencontresPassage
src/lib/fraude/{signaux,fiabilite}.ts # pouce_empreinte, pouces_anneau
src/lib/moderation/{cas,membres,fiche,gestes,reperes}.ts # filtre candidats, accueil, libellés
src/app/api/users/me/export/route.ts  # avatar, messages, pouces

# Retraits (La Place)
src/app/(main)/square/**, src/app/api/square/**, src/lib/square/{store,reset,reset-clock,themes,themes-server}.ts,
src/components/Square*.tsx, AdminSquareThemes/Reports, src/app/(admin)/admin/square/** (mots bannis déplacés)

# Tests
src/__tests__/candidats-gardes.test.ts       # parcourt toutes les routes API
src/__tests__/passage-never-leaks.test.ts    # sentinelles accueilAt/cityLabel/coords/distanceKm
src/__tests__/avatar-catalogue-exclusions.test.ts
src/lib/passage/__tests__/*.test.ts          # réciprocité, quartiers (grille), jeton, pouces, avatar
tests/integration/passage-*.test.ts          # PG réel : accueil conditionnel, pouce unique, purge, cascade
tests/e2e/passage-*.spec.ts                  # candidat, mot, pouce, accueil admin, 375 px
# Gardes existantes à étendre : features-gardes, city-label-never-leaks, no-unread-count,
# promesse-chiffrement, tiers-never-leak (export), admin-routes-gardees, layout (onglets)
```

**Structure Decision** : on garde l'application Next.js unique. La logique pure vit dans `src/lib/passage/` (testable sans base), les routes restent minces, et l'interface s'appuie sur la bibliothèque `src/components/ui/` pour les briques réutilisables (`Avatar`) et sur `src/components/passage/` pour l'assemblage de la scène.

## Ordre de construction (dépendances)

1. **Fondations** : `DESIGN.md` (composants et tokens), migration et schéma, `features` square → passage, `acces.ts` et la garde `candidats-gardes` (rouge d'abord), proxy.
2. **Logique pure** en TDD : réciprocité, quartiers, jeton, avatar (catalogue, validateur, tirage), pouces (éligibilité).
3. **API membre** : entrée, avatar, messages, rencontres, pouces, écarts, signalements, croiser, auth Pusher, non-lu, puis les gardes de non-fuite.
4. **Admin** : filtre candidats, geste Accueillir, fiche Passage, réglages, mots bannis déplacés.
5. **Interface** (après validation du prototype v3) : Avatar, atelier, scène, rencontre, porte et boîte, accueil candidat, navigation.
6. **Retrait de La Place**, rétention, export, CGU et politique, push.
7. **Vérification** : E2E sur l'app servie, mesure du nombre d'appels réseau, trois revues avant la sortie du brouillon.

## Complexity Tracking

| Écart | Pourquoi c'est nécessaire | Alternative plus simple écartée parce que |
|---|---|---|
| Une seule PR pour 7 user stories (principe VI) | Décision explicite de l'opérateur (2026-12-04) : livrer d'un bloc le Passage et le sas, qui n'ont pas de sens l'un sans l'autre (un sas sans Passage enferme les candidats dans le vide) | Une PR par story exposerait en production un état intermédiaire incohérent, par exemple des candidats bloqués sans Passage |
| Retrait de La Place dans le même lot | Le Passage prend son onglet. Garder les deux crée deux espaces vides pour une centaine d'actifs | La coexistence a été écartée par l'opérateur |
