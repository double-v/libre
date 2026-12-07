---
version: 1.0
name: Libre Design System
description: A warm, inclusive dating app built on coral and cream — deliberately human, never corporate. Freedom-first: no paywalls, no data resale, no algorithmic manipulation.
---

# DESIGN.md — Libre

> Ce fichier documente les valeurs et l'intention. La source de vérité exécutable pour les tokens Tailwind (couleurs, ombres, motion) est le bloc `@theme` de `src/app/globals.css` — tout token référencé par un composant doit y être déclaré (`--color-<nom>`, `--shadow-<nom>`, `--ease-<nom>`, `--motion-<nom>`) avec la valeur ci-dessous.

## Colors

### Brand & Accent

| Token | Hex | Use |
|---|---|---|
| coral | `#E8634A` | Primary CTA, brand accent, logo, active states |
| coral-light | `#F09A88` | Hover/tinted variants, soft accents |
| terracotta | `#C4503A` | Hover/pressed primary, strong emphasis |
| coral-dark | `#9E3A28` | Focus rings, deepest accent |

Coral is Libre's voltage. It signals warmth, approachability, and the human side of meeting someone. It deliberately avoids the cool blue/slate of corporate dating apps. Use it generously on CTAs and brand moments; sparingly on decorative elements.

### Secondary Warm (gamification + accents)

| Token | Hex | Use |
|---|---|---|
| abricot | `#F4B58A` | Têtes de section chaudes, célébrations subtiles, illustrations d'onboarding |
| miel | `#E8A04E` | Badges d'accomplissement discrets, accents chaleureux dans le chat |
| terracotta-deep | `#8A2A1B` | Texte accentué sur fond clair (alternative à coral-dark pour variation visuelle) |
| rose-poudré | `#F7D4CB` | Background alternatif à blush, états hover doux sur cartes |

Ces couleurs sont **secondaires** : on ne les utilise jamais comme CTA principal. Elles portent la profondeur visuelle, les nuances, et les moments gamifiés discrets. Abricot et miel sont les couleurs d'accomplissement (badges "Cœur ouvert", streaks discrets). Rose-poudré est un fond alternatif pour briser la monotonie du cream.

### Surface

| Token | Hex | Use |
|---|---|---|
| white | `#FFFFFF` | Default page floor, card backgrounds |
| blush | `#FDF0ED` | Soft section backgrounds, warm dividers |
| sand | `#F5E6D8` | Elevated card surfaces, warm cream |

Blush is Libre's answer to the "warm canvas" — tinted, never pure clinical white. Sand is one step deeper for card elevation.

### Text

| Token | Hex | Tailwind | Contrast on white | Use |
|---|---|---|---|---|
| ink | `#171717` | `text-gray-900` | 17.4:1 | Input value text, page titles |
| label | `#1f2937` | `text-gray-800` | 13.5:1 | Form labels (strong, but distinct from input text) |
| body | `#374151` | `text-gray-700` | 8.3:1 | Running text, small labels, descriptions |
| secondary | `#4b5563` | `text-gray-600` | 7.5:1 | Subtitles, section headers (uppercase), muted text |
| placeholder | `#9ca3af` | `text-gray-400 italic` | 2.8:1 | **Placeholder only** — lighter than input text by design |
| on-coral | `#FFFFFF` | `text-white` | — | Text on coral/terracotta backgrounds |
| on-dark | `#ededed` | `dark:text-gray-200` | — | Text on dark surfaces |

**Visual hierarchy on light backgrounds** (darkest → lightest):
1. **Input value** (`text-gray-900`) — what the user types, MOST visible
2. **Form labels** (`text-gray-800`) — "Pseudo", "Email", always visible
3. **Body text** (`text-gray-700`) — descriptions, bio, running text
4. **Secondary text** (`text-gray-600`) — subtitles, uppercase section headers, timestamps
5. **Placeholders** (`text-gray-400 italic`) — hints, examples, LEAST visible

**Placeholder rule**: Placeholders MUST be lighter than input value text so users can distinguish hint from typed data. Use `font-style: italic` for additional visual distinction. Placeholders are supplementary — every input has a visible `<label>`.

### Semantic

| Token | Hex | Use |
|---|---|---|
| success | `#16a34a` | Online indicator, verified badge, positive states |
| warning | `#d4a017` | Beta banner, caution states |
| error | `#dc2626` | Validation errors, destructive actions |

### Dark Mode

| Token | Hex | Use |
|---|---|---|
| dark-bg | `#0a0a0a` | Page floor |
| dark-surface | `#171717` | Card backgrounds |
| dark-elevated | `#1f2937` | Elevated surfaces |
| dark-border | `#374151` | Borders on dark surfaces |

## Theming — Mode × Thème

Le theming a **deux axes orthogonaux**. Ne jamais les confondre : le **mode** est perceptuel (confort / accessibilité, suit l'OS) ; le **thème** est une identité graphique (goût). Le choix de thème est un **signal doux** de préférence utilisateur — jamais affiché comme une récompense, jamais gamifié (cf. PRODUCT.md, principe 4).

> **Unification (épic thèmes globaux).** Les anciens axes « skin » (app : `libre` / `libre-warm`) et « lobby » (landing : `cartoon` / `arcade` / `retro`, jadis toujours sombres, portés par `data-lobby`) ne font plus qu'**un**. Les 3 thèmes de la landing sont devenus de **vrais thèmes app**, déclinés clair **et** sombre. Un seul registre, un seul sélecteur (`ThemeMenu`), une seule clé (`libre-skin`) — partout : app connectée, guest, admin, landing.

### Axe 1 — Mode (`light` / `dark` / `auto`)

- Porté par la classe `.dark` sur `<html>` (script no-flash dans `layout.tsx`).
- `auto` (défaut) suit `prefers-color-scheme`. Persisté : `localStorage['libre-theme']` = `light | dark | auto`.
- **Tout thème existe en light ET en dark.** Le mode ne dépend jamais du thème.
- « blanc » n'est pas un thème à part : le light par défaut EST blanc/blush. Light/dark = mode, pas thème.

### Axe 2 — Thème (`data-theme` sur `<html>`)

- Porté par `data-theme="<id>"` sur `<html>` (registre `src/lib/site-themes.ts`).
- **Sélectionnable par l'utilisateur** via `ThemeMenu` (popover mode×thème) **en admin** (zone power, sans nav app ni page Paramètres), et **miroir dans les Paramètres** (`AppearanceSettings`) pour l'app connectée. Le nav de l'app (`SiteNav`) ne porte qu'un `ThemeToggle` (axe **Mode** seul) ; **la landing ET les pages `(auth)` n'exposent aucun sélecteur** (contextes invités → thème par défaut du site). *(Réconcilié par le shell #273 : #281, 2026-07-13.)*
- Persisté : `localStorage['libre-skin']` (+ `User.skin` pour les comptes, synchronisé cross-appareils).

**Précédence du thème :**
1. Choix explicite user — `localStorage['libre-skin']` (+ `User.skin`).
2. Défaut du site — `SiteConfig.currentTheme` (piloté admin).
3. `libre`.

> **Décisions arrêtées :**
> - **Admin = défaut, user = souverain.** `SiteConfig.currentTheme` fixe le thème *par défaut* ; le choix explicite de l'utilisateur le remplace toujours. Pas de thème forcé par l'admin.
> - **« La Place » reste hors de cet axe.** Les thèmes événementiels de section (`square_theme_configs`, planifiés / admin) demeurent un système séparé — mais **ancrés sur les mêmes tokens sémantiques** du layout global (ils surchargent des accents de section, jamais un système parallèle qui les combat).

### Contrat de tokens sémantiques (le cœur de la rationalisation)

Les composants **ne codent jamais le mode en dur** (`bg-white dark:bg-dark-surface`, `text-gray-900 dark:text-gray-100`) : ils lisent des **utilitaires Tailwind** mappés sur des **variables runtime** que chaque `thème × mode` redéfinit.

**Mécanique (Tailwind v4)** : `@theme inline { --color-x: var(--x) }` génère `bg-x` / `text-x` qui référencent `var(--x)` ; `--x` est défini dans `:root` / `:root.dark` (thème `libre`) et **surchargé par thème** dans `html[data-theme='y']` (clair) / `html[data-theme='y'].dark` (sombre). ⚠️ **Un token *littéral* dans `@theme inline` n'est PAS surchargeable** (Tailwind l'inline à la compilation) — d'où l'indirection `var()` **obligatoire** pour tout token censé re-skinner (c'est le correctif qui a rendu l'accent coral réellement thémable).

| Var runtime | Utilitaire | Rôle | Remplace le binaire |
|---|---|---|---|
| `--background` | `bg-background` | plancher de page | `bg-white dark:bg-gray-950` |
| `--surface` | `bg-surface` | carte / panel | `bg-white dark:bg-dark-surface` |
| `--elevated` | `bg-elevated` | surface surélevée | `dark:bg-dark-elevated` |
| `--sunken` | `bg-sunken` | fond de section chaud | `bg-blush dark:bg-coral/10` |
| `--content` | `text-content` | texte principal | `text-gray-900 dark:text-gray-100` |
| `--muted` | `text-muted` | texte secondaire | `text-gray-600 dark:text-gray-400` |
| `--hairline` / `--hairline-strong` | `border-hairline` / `-strong` | filet / bordure de contrôle | `border-gray-200 dark:border-dark-border` |
| `--fill-subtle` | `bg-fill-subtle` | fond chip neutre | `bg-gray-100 dark:bg-gray-800` |
| `--coral` / `--coral-light` / `--terracotta` / `--coral-dark` | `*-coral`, `*-coral-light`… | accent (varie par thème) | `text-coral`, `bg-coral`, `bg-terracotta` |
| `--blush` / `--sand` / `--gold` | `bg-blush` / `bg-sand` / `text-gold` | fonds chauds / or (accomplissement) | — |
| `--rad-card` / `--rad-control` | `rounded-card` / `rounded-control` | arrondis (**varient par thème**) | `rounded-xl`, `rounded-md` |
| `--elev-soft` / `--elev-pop` | `shadow-soft` / `shadow-pop` | profondeur (**varie par thème × mode**, #282) | `shadow-sm`, `shadow-md` |
| `--panel-bg` / `--panel-border` / `--panel-blur` | `.panel-glass`, `border-panel-border`, `backdrop-blur-panel` | panneau vitré (#282) | — |
| `--head-font` | `font-head` | police des titres (**varie par thème**) | Geist |
| `--btn-clip` | `clip-path` (classe / `style`) | silhouette bouton (biseau arcade, pixel retro) | — |

Règle : **un thème = un delta.** Il ne redéfinit que ce qui diffère de la base ; le reste hérite. « light + dark par thème » ≈ deux petits blocs de variables, pas deux designs complets.

**Données** : les thèmes du catalogue vivent en **CSS** (`globals.css`). `SiteTheme.tokenOverrides` reste réservé à d'éventuels thèmes DB custom. Le script no-flash de `layout.tsx` pose **avant paint** la classe `.dark` (mode) **et** `data-theme` (thème) lus en `localStorage` (sinon flash).

### Catalogue

Registre unique `src/lib/site-themes.ts` (`SITE_THEMES`). Chaque thème est décliné **light + dark** ; les valeurs vivent en CSS (`globals.css`).

| id | Ex- | Direction | `--head-font` | `--rad-card` / `control` | Silhouette bouton |
|---|---|---|---|---|---|
| `libre` (défaut) | `default` | Coral/cream, chaud lumineux | Sans (Geist/Inter) | 30 / 6px | pleine |
| `libre-warm` | `c-warm` | Terracotta, crème profond | Sans | 30 / 6px | pleine |
| `cartoon` | ex-lobby | Plum-black chaud, rondeurs généreuses | Baloo 2 | 30 / 14px | pleine |
| `arcade` | ex-lobby | Bleu-noir néon, glow coral | Space Grotesk | 20 / 10px | coin biseauté |
| `retro` | ex-lobby | 8-bit, ombres dures, scanlines | Space Grotesk (+ Press Start 2P eyebrow) | 4 / 2px | pixel-clip |

**Rayons alignés sur la home (#282, 2026-08-23)** : `--rad-card` vaut désormais le
`--lobby-radius-lg` de son skin — c'est la condition pour qu'une carte de l'app soit
« du même système » que sa contrepartie home. `--rad-control` n'est **pas** touché
(la cible tactile reste 44px × rayon de contrôle propre au skin). Conséquence à
regarder sur pixels : `libre` / `libre-warm` passent de 16 à 30px de rayon de carte
tout en gardant un rayon de contrôle de 6px — l'écart carte↔contrôle y est le plus
large des cinq skins.

**Polices** (via `next/font/google`, self-host — **jamais** de `<link>` Google/CDN, cf. CSP + perf) : déclarées au **layout racine** (`--font-space-grotesk`, `--font-baloo`, `--font-press-start`), sélectionnées par thème via `--head-font`. Garde-fou : **Press Start 2P = eyebrow/accents du thème `retro` uniquement**, jamais le corps de texte (lisibilité).

### Garde-fous (obligatoires, tout thème × mode)

- **Contraste WCAG AA** vérifié sur light ET dark (4.5:1 texte, 3:1 grands titres) — sur les **5 thèmes × 2 modes**.
- `color-scheme: light|dark` déclaré par mode (contrôles natifs, scrollbars, autofill).
- **Polices display** (Baloo, Press Start) : titres / accents uniquement — jamais le corps de texte.
- Toute animation de thème a son équivalent `prefers-reduced-motion`.
- Le thème change l'**habillage**, jamais la **sémantique** : un CTA reste « accent » via `--coral`, une erreur reste `--error`.
- Zéro valeur inline dans les composants — tout via tokens.
- **Validation** : chaque composant DS est vérifié sur les 10 déclinaisons via `/design` + `/design-sync` (le render-check `variantsIdentical` détecte un thème/mode qui n'a pas re-skinné).

### Panneau vitré (`.panel-glass`, #282)

Équivalent **theme-aware** du panneau du hero de la home (`.lobby-steps`) : dégradé
translucide + flou de fond + filet + profondeur. Promu exactement comme `--nav-bg`
l'avait été — c'est le précédent que suit tout ce lot.

| Var runtime | Rôle | Dérivation |
|---|---|---|
| `--panel-bg` | dégradé du voile | `color-mix()` sur `--gold` (chaleur) + `--surface` (opacité) — donc juste en clair comme en sombre |
| `--panel-border` | filet | `color-mix(--content 10%, transparent)` — sombre sur clair, clair sur sombre, **une seule déclaration** |
| `--panel-blur` | flou de fond (6px) | constant ; le token existe pour qu'un skin puisse le retirer |

- Une **classe**, pas un token `--color-*` : un dégradé n'est pas une
  `background-color`, il ne peut donc pas passer par la génération d'utilitaires.
  `border-panel-border` et `backdrop-blur-panel` restent, eux, des utilitaires.
- **Repli obligatoire** : sans `backdrop-filter` (Firefox sans le flag, Safari
  ancien), un `@supports not` retombe sur `--surface` franche. Un voile translucide
  sans flou derrière ne sépare plus rien.
- `arcade` remplace la chaleur dorée par un voile neutre ; `retro` remplace le
  dégradé par des scanlines. Même token, trois caractères.

#### `.panel-flush` — quand le panneau pose son propre rythme (#358)

`globals.css` porte un rythme de prose global, `p { margin-bottom: 1.2em }`, écrit
**hors de toute couche**. En Tailwind v4, une règle non layerisée bat les
utilitaires (qui, eux, vivent dans une couche) : un `mb-0` posé sur un `<p>` y est
donc **silencieusement ignoré**. Le symptôme est un espacement qu'aucune classe
n'explique — 41px de vide sous le compte à rebours de La Place, mesurés au
navigateur, invisibles pour les tests de classes.

`.panel-flush` est l'opt-out : non layerisé lui aussi, donc à armes égales, et plus
spécifique, donc gagnant. À poser sur un conteneur qui gère son espacement par
marges hautes et gouttières de flex — **jamais sur de la prose**, dont le rythme
global est précisément ce qu'on veut.

> Le jour où le rythme global passera dans `@layer base`, cet opt-out deviendra
> inutile — et les `mb-*` recommenceront à mordre partout ailleurs. C'est un
> chantier à part : il déplacerait l'espacement de toutes les pages d'un coup.

### Bandeau du jour de La Place (#358)

Le reset quotidien est un **rituel annoncé**, pas une disparition constatée après
coup. Le haut de `/square` porte donc un `.panel-glass` pleine largeur (le fil
garde sa colonne de lecture en dessous, cf. #348) : thème du jour en `<h1>`,
pseudonyme, voix entendues, et le compte à rebours dans son propre encart.

- **L'heure affichée est celle que le serveur applique** (`lastResetBoundary`,
  #13), lue dans le fuseau du lecteur — jamais une heure locale devinée. Le fil
  s'ouvre sur le même jalon : « La Place a rouvert à 04:00 ».
- **Le rebours tronque**, il n'arrondit pas : « 0 h 00 » à 59 s de la borne plutôt
  qu'une minute promise qui n'existe plus.
- **La ligne de présence compte ce qui est comptable** — les voix distinctes
  depuis la réouverture, dérivées du fil. Aucune API ne mesure une présence : le
  canvas dessine « 7 personnes sur la Place », le code ne sait pas le tenir.
- **Mobile** : le rebours devient une bande compacte (artboard
  `MobileLaPlace.dc.html`). En grand encart, le panneau mangeait tout le premier
  écran et poussait le fil sous la ligne de flottaison.
- Le fil se scrolle **lui-même** ; la page ne bouge pas. Une sentinelle posée hors
  du conteneur scrollable faisait remonter `scrollIntoView` jusqu'au document et
  glissait le bandeau sous la nav collante à chaque message.

### La landing « lobby »

La home publique (`src/app/page.tsx`, épic #243) garde sa **mise en page lobby**
(hero ambiant, skyline parallax, personnages qui marchent, ciel jour/nuit) et son
identité **sombre-chaude** comme *présentation*. Son **thème n'est plus un axe
séparé** : il suit `html[data-theme]`, résolu depuis le **défaut du site**
(`SiteConfig.currentTheme`, piloté admin) — la landing **n'expose aucun sélecteur**
(impression de marque cohérente ; la personnalisation est réservée à l'app
connectée / aux Paramètres). `arcade`/`retro` reskin l'ambiance lobby ;
`libre`/`libre-warm`/`cartoon` → ambiance cartoon par défaut.

- Le conteneur racine porte `data-lobby` comme **simple marqueur** (sans valeur) ;
  les tokens `--lobby-*` **cascadent depuis `html[data-theme]`** (bloc par défaut =
  cartoon, `html[data-theme='arcade'|'retro'] [data-lobby]` surchargent). Les
  classes `.lobby-*` consomment `--lobby-*` — **inchangées** (réconciliation
  CSS-only, sans réécrire les composants).
- **Nav = `SiteNav` unifiée** (variante `guest`), plus de `LobbyNav` bespoke
  (#273) : `[data-lobby]` surcharge les tokens `--nav-*` en instance
  **always-dark**, donc la barre unique reprend le look historique (noir
  translucide + blur) sur la home. Le reste de l'ambiance (hero, blobs, skyline,
  personnages…) garde ses classes `.lobby-*`.
- **Ambiance home-only, verrouillée** : `data-lobby` et les classes `.lobby-*` ne
  vivent **que** sous `src/components/home-lobby/` ; partout ailleurs = shell
  theme-aware (tokens sémantiques). Une **garde de non-régression**
  (`src/__tests__/lobby-confinement.test.ts`, #282) échoue si l'ambiance fuit hors
  de la home.
- **Toujours sombre par design** (indépendant du mode `.dark`) : l'ambiant reste
  sombre-chaud, jamais froid bleuté (cf. PRODUCT.md, anti-réf) — le mode
  clair/sombre choisi ailleurs dans l'app n'altère pas l'ambiant.
- Plus de switcher lobby dédié, plus de clé `libre-lobby-theme`, plus de script
  no-flash local (le script de `layout.tsx` pose `data-theme` avant paint).
- **Garde-fous** (comme tout thème) : **reduced-motion** obligatoire sur chaque
  animation (blobs, mot rotatif, personnages/bulles, parallax skyline, oiseaux,
  étoiles, scanlines) — settle statique ; WCAG AA ; focus ring coral ; cibles
  ≥ 44px ; zéro hex inline.

**Footer landing** (`LobbyFooter`, #250) : la landing s'adresse à des visiteurs
**non connectés**, donc les liens légaux (CGU, confidentialité, mentions légales,
FAQ) + social + code source ouvert **vivent dans un footer** de la home — c'est
l'**exception** à la règle app shell « pas de footer légal, tout dans `/settings` »
(cf. § Layout & Safe-area), qui ne vaut que pour l'app connectée. Stylé via les
tokens de thème, landmarks `<nav aria-label>` + `<footer>`.

## Typography

### Font Stack

- **Sans**: Geist Sans (Next.js default), Inter fallback. `var(--font-geist-sans)`
- **Mono**: Geist Mono. `var(--font-geist-mono)`

No serif display face — Libre's voice is modern, approachable, never literary or corporate.

### Base

- **Font-size**: 18px desktop, 16px mobile — 16px is browser minimum, 18px is optimal for screen readability
- **Line-height**: 1.6 body, 1.2 headings — tight heads, generous body
- **Paragraph spacing**: 1.2em margin-bottom — breathing room between blocks
- **Uppercase labels**: `letter-spacing: 0.05em` — prevents letter merging at small caps
- **Max line length**: 60–75 characters (≈700px) — eye fatigue beyond that

Source: crea-troyes.fr typography methodology — "Le confort de lecture passe toujours avant l'esthétique."

### Scale

| Token | Size | Weight | Tailwind | Use |
|---|---|---|---|---|
| display | 48–64px | 700 | `text-5xl` / `text-6xl font-bold` | Hero "Libre" |
| h1 | 30px | 700 | `text-2xl font-bold` | Page titles |
| h2 | 24px | 700 | `text-xl font-bold` | Section titles |
| h3 | 20px | 600 | `text-lg font-semibold` | Card titles |
| body | 16px | 400 | `text-base` | Running text, form labels |
| body-sm | 14px | 400 | `text-sm` | Secondary text, descriptions |
| caption | 13px | 500 | `text-xs font-medium` | Labels, badges, meta |
| caption-uppercase | 12px | 500 | `text-xs font-medium uppercase tracking-wider` | Section labels |
| button | 14px | 500 | `text-sm font-medium` | All buttons |

### Principles

- Display size "Libre" uses coral color + bold weight. This is the ONLY use of display scale.
- Body text stays weight 400 (regular). Labels and buttons use 500 (medium).
- Never use weight below 400. Never use weight 800+. Range: 400–700.
- Line-height: 1.4 for titles, 1.55 for body text.

## Layout

### Spacing

Base unit: 4px.

| Token | Value | Use |
|---|---|---|
| xxs | 4px | Tight gaps |
| xs | 8px | Icon gaps, inline spacing |
| sm | 12px | Card internal gaps |
| md | 16px | Standard padding |
| lg | 24px | Section padding (mobile) |
| xl | 32px | Card padding |
| xxl | 48px | Section padding (desktop) |
| section | 64–96px | Major section breaks |

### Grid

> Les largeurs ci-dessous sont l'**état historique**, remplacé par l'échelle
> centralisée de `SiteShell` (§ Shell unifié → Échelle de largeurs). Ne pas
> recoder un `max-w-*` ad hoc : passer par `width`.

- Max content: `max-w-md` (448px) for auth forms
- Max content: `max-w-lg` (512px) for main app panels
- Max content: `max-w-2xl` (672px) for marketing pages
- Cards: `grid gap-4 sm:grid-cols-2 lg:grid-cols-3` — la grille de cartes de la
  home est `repeat(3, minmax(0, 1fr))` + `gap-grid` (20px), 1 colonne sous 720px.
- **Écrans de liste de l'app connectée (#348)** : `grid gap-grid md:grid-cols-2
  lg:grid-cols-3`. Un cran plus prudent que la home (`md` et non `sm`) parce que
  #347 gèle le rendu sous `md` : la colonne unique et la tab bar ne bougent pas.

### Container Patterns

- **Auth pages**: Centered column, `max-w-md`, logo above
- **Main app**: colonne `content` (1080px) + sections dans `SiteNav` en desktop ; colonne unique + bottom tab bar sous `md` (#347)
- **Écrans de liste** (Découvrir, Croisements) : grille de cartes dans la colonne
  `content` — la carte remplit sa cellule, elle n'énonce aucune largeur (#348)
- **Fils et états** (La Place, empty/error states) : `reading` (720px) **dans** la
  colonne `content`. Le fond, la bordure et la zone scrollable gardent la largeur
  du conteneur ; seul le contenu revient à la colonne de lecture (#348)
- **Marketing**: Full-width bands alternating surfaces

### Fin de grille — le vide est le cas nominal (#348)

La base est petite (une douzaine de profils) : une grille 3 colonnes s'arrête donc
presque toujours sur une rangée incomplète. Elle se referme par des cellules qui
**disent** le vide au lieu de le laisser béer.

| Cellule | Rôle | Règle |
|---|---|---|
| Vignette d'attente | complète la dernière rangée | pointillés, `aria-hidden`, jamais confondable avec une personne |
| Carte de parrainage | referme la grille | **une seule**, toujours en dernier |

- Le compte de vignettes est **borné par la géométrie** : `fillerCount()` complète
  la rangée, carte de parrainage comprise, donc jamais plus de `colonnes - 1`
  factices. C'est ce qui empêche le remplissage de mentir sur la taille de la base.
- **Uniquement au bout du feed.** Tant qu'une page reste à charger, une « place
  libre » mentirait sur ce qui vient après : la fin de grille attend l'absence de
  curseur, et un libellé (« Tu as tout vu — N personnes ») dit où on en est.
- Une cellule d'attente n'est **pas** annoncée au lecteur d'écran : la liste ne
  compte que des personnes réelles (`PRODUCT.md`, humain d'abord).
- Sur Croisements, la cellule restante porte la promesse de flou géoloc plutôt
  qu'une vignette : c'est l'écran où la question se pose.

## Shell unifié (#273)

> **Livré** (épic #273). Objectif atteint : un **seul** shell (nav + colonne centrale +
> tokens), issu du design validé de la home, consommé par **toutes** les zones — en
> remplacement des shells ad hoc (`TopNav`, nav maison de `/manifesto`, largeurs
> `max-w-*` dispersées). `TopNav` supprimé au cleanup (#283) ; **home migrée sur
> `SiteNav`** (`LobbyNav` retiré, #273). Le langage visuel de la `lobby-nav`
> (pastille, CTA pill, sticky translucide) est incarné par `SiteNav` **partout**,
> la home reprenant son look **always-dark** via l'override `[data-lobby]` des
> tokens `--nav-*` (#282).

### Principes

- **Une structure, deux variantes de session.** Le shell est unique ; seule la
  **variante** de nav change (guest vs connecté). Jamais deux systèmes de nav.
- **Theme-aware, jamais froid.** On reprend la *structure* de la home (barre sticky
  translucide, colonne centrale, respiration), mais on respecte le mode clair/sombre
  (PRODUCT.md, principe 2 : « pas de neutre froid par défaut »). Le sombre-chaud
  « always dark » reste une **signature home-only**.
- **Densité douce** (PRODUCT.md, principe 5) : les pages contenu respirent large,
  l'app connectée reste compacte et mobile-first.

### `SiteNav` — nav unique (composant DS, #276)

Barre **sticky** translucide thémée via les tokens `--nav-*` (`bg-nav-surface`,
`border-nav-border`, `pt-safe` ; always-dark sur la home via `[data-lobby]`),
marque = **pastille coral** (cœur `HeartMark` blanc, radius theme-aware
`rounded-control`) + wordmark → `/` (guest) ou `/discover` (connecté). La pastille
**incarne fidèlement** le logo de la `lobby-nav` (rapprochement #282, épic #273) —
même signature partout, en tokens sémantiques (pas de `--lobby-*`). Deux variantes :

- **guest** : liens publics (*Manifesto*, *Se connecter*) + CTA **Créer un compte**.
- **connecté** : `ThemeToggle` (Mode) + *Admin* (si `ADMIN`) + *Paramètres*. La
  **bottom tab bar** reste la nav de sections de l'app — décision : on **ne fusionne
  pas** la tab bar dans la barre du haut, les deux coexistent.

Remplace `TopNav` (supprimé #283), la nav ad hoc de `/manifesto` et `LobbyNav`
(home migrée sur `SiteNav`, #273). A11y : landmark `<nav aria-label>`,
focus ring coral, cibles ≥ 44px.

**Contrôle du thème (règle figée, session 2026-07-12)** : le nav ne porte que le
`ThemeToggle` (axe **Mode**) ; le **choix du thème** vit dans les Paramètres
(`AppearanceSettings`). Les **contextes invités — landing ET `(auth)`** —
n'exposent **aucun** sélecteur (thème = défaut du site). `ThemeMenu` (popover
complet) ne subsiste **qu'en admin** (zone power, sans nav app ni page
Paramètres). Tranché #281 (2026-07-13).

### Échelle de largeurs (centralisée, #277)

Une seule source de vérité — le composant **`SiteShell`** (cf. Component Library),
adossé aux tokens `--container-*` de `globals.css` (`@theme`) — en remplacement des
`max-w-*` dispersés (448 / 512 / 672 / 768 / 1080 aujourd'hui) :

| Largeur (`width`) | Utilitaire | Valeur | Usage |
|-------------------|------------|--------|-------|
| `bleed` | `max-w-bleed` | 1400px | bandeau ambiant décoratif — **sans gouttières** (il touche les bords, comme `.lobby-band`) |
| `wide` | `max-w-wide` | 1180px | hero — un cran plus large que le corps de page |
| `content` | `max-w-content` | 1080px | **largeur contenu globale desktop** — pages contenu (home, manifesto, légal, sections marketing) |
| `reading` | `max-w-reading` | 720px | texte long resserré — **option lisibilité** (non défaut ; réservé à un besoin explicite) |
| `app` | `max-w-lg` | 512px | colonne resserrée **à l'intérieur** d'une page — n'est plus le plafond de page de `(main)` (#347) |

Décision (#273, précisée #293 le 2026-07-13) : la **largeur de contenu globale
(desktop) est `content` (~1080px)** = la largeur du container de la home ; les pages
contenu (home, manifesto, légal…) l'adoptent. `reading` (720) n'est **pas** le défaut
— c'est une option de lisibilité (la spec #275 avait dérivé en mappant manifesto/légal
sur `reading` ; corrigé en #293). L'app garde `app` (mobile-first, UX cartes/swipe)
**dans le même shell/nav/tokens**. Remplace la grille marketing `max-w-2xl` de la
section **Layout** ci-dessus une fois migré.

> **Amendement #347 (2026-08-23)** — « l'app garde `app` (mobile-first) » est
> **renversé** : sur desktop, `(main)` adopte `content` (1080px) comme toutes les
> autres zones. La colonne de 512px cesse d'être un plafond de page pour devenir
> une largeur de **bloc** (un formulaire, un fil de conversation) à l'intérieur de
> la colonne. Motif : c'était le dernier endroit où le shell unifié ne s'appliquait
> pas, et une app centrée sur 512px au milieu d'un 27 pouces ne ressemblait plus au
> site qu'elle prolonge. Une seule colonne — sidebar et master-detail explicitement
> écartés. Maquettes de référence : `design-system/canvas/mode-connecte/`.

**Largeur `content` — question ouverte tranchée (#277)** : une **seule valeur**
`1080px` (pas d'échelle fine hero 1180 / sections 1080). Le hero de la home peut
déborder localement en `max-w-*` explicite si besoin ; l'échelle partagée reste à
un seul cran large pour rester une vraie source de vérité (moins de boutons).

> **Amendement #282 (2026-08-23)** — l'arbitrage ci-dessus est **rouvert et
> renversé** : `wide` (1180) et `bleed` (1400) rejoignent l'échelle. Le pari de
> #277 était qu'un seul cran large suffirait et que le hero « déborderait
> localement ». Il a débordé, mais **en dur** : `.lobby-hero__inner` portait
> `1180px` et `.lobby-band` `1400px`, recopiés hors de toute source de vérité —
> exactement ce que l'échelle devait empêcher. Nommer les deux crans coûte deux
> lignes et rend le vocabulaire complet pour la repasse desktop (#347) ; les
> garder anonymes coûtait deux valeurs orphelines. La home consomme désormais
> `var(--container-wide)` / `var(--container-bleed)` : le partage est réel, pas
> déclaratif.

**Rythme de section (#282)** : le pas vertical de la home devient lui aussi un
token partagé plutôt qu'une valeur recopiée surface par surface.

| Token | Valeur | Utilitaire | Rôle |
|---|---|---|---|
| `--spacing-section` | 72px | `py-section` | pas vertical entre deux sections |
| `--spacing-gutter` | 24px | `px-gutter` | gouttière horizontale de section |
| `--spacing-grid` | 20px | `gap-grid` | gap de la grille de cartes (3 colonnes → 1 sous 720px) |

Valeur **plate**, non responsive : c'est exactement ce que porte la home
aujourd'hui, et la parité passe avant l'optimisation. Un éventuel `clamp()` mobile
se décide en #347, sur pixels — pas ici.

### Ambiance & décor

- **Décor animé** (blobs, skyline, personnages) = **home-only**. Les sous-pages
  reprennent la *structure* + les tokens, **pas** le décor (focus, perf).
- **Home always-dark** : la home reste sombre-chaude même en mode clair global
  (signature de présentation) ; partout ailleurs, le shell suit le mode.

### Garde-fous (toute zone × mode)

- Rendu vérifié **light ET dark** sur les **5 thèmes** ; contraste WCAG AA.
- Chaque animation a son équivalent `prefers-reduced-motion`.
- Cibles ≥ 44px ; focus ring coral ; **tokens only** (zéro hex / `bg-gray-*` inline).
- Copy FR.

### Questions ouvertes (tranchées au fil des sous-tickets)

- ~~Largeur `content` : valeur unique ~1080px, ou échelle fine reprise de la home
  (hero 1180 / sections 1080) ?~~ **Tranché (#277)** : valeur unique `1080px`.
- `/manifesto` & légal : structure seule, ou une touche de décor discrète ? (#278 / #279)

## Shapes

### Border Radius

| Token | Value | Tailwind | Use |
|---|---|---|---|
| sm | 4px | `rounded-sm` | Subtle rounding |
| md | 6–8px | `rounded-md` | Buttons, inputs |
| lg | 12px | `rounded-lg` | Cards, panels |
| xl | 16px | `rounded-xl` | Feature cards |
| pill | 9999px | `rounded-full` | Avatars, tags, badges, CTAs |

### Avatars

- Default: `h-12 w-12 rounded-full` (48px)
- Profile modal: `h-24 w-24 rounded-full` (96px)
- Placeholder: `bg-gray-200` with initials in `text-gray-600`
- Online dot: 10px green circle at bottom-right of avatar

## Components

### Navigation

- **`SiteNav`** (DS, `src/components/ui/SiteNav.tsx`) : **nav unique** du shell
  unifié (#273), présente sur toutes les zones app/contenu (guest, connecté,
  admin, légal, manifesto). Marque = **pastille coral** (`HeartMark`) → `/`
  (guest) ou `/discover` (connecté) ; à droite, le **`ThemeToggle`** (Mode) en
  connecté, ou les actions selon l'état de session :
  - **guest** : *Manifesto* / *Se connecter* / **Créer un compte** (CTA `Button`).
  - **connecté** : `ThemeToggle` + *Admin* (si `ADMIN`) + *Paramètres*.
  Sticky, translucide via les tokens `--nav-*` (`bg-nav-surface` ; always-dark sur
  la home via l'override `[data-lobby]`), porte la safe-area (`pt-safe`). Ne
  Cf. § dédié « SiteNav — nav unique » + Component Library. La **home** est
  incluse : `LobbyNav` retiré, migrée sur `SiteNav` (#273). En variante connectée,
  la barre porte **les quatre sections à partir de `md`** (#347) : pastille pleine
  (`bg-sunken`) à l'état actif, cible ≥ 44px, `aria-current="page"`.
- **Bottom tab bar** (app connectée) : 4 onglets (Découvrir, Messages, La Place,
  Profil), `bg-surface border-t border-hairline`, icônes + labels, actif coral.
  **Mobile-only depuis #347** (`md:hidden`) : au-delà, les sections vivent dans
  `SiteNav` et `--nav-h` tombe à 0 pour que `.pb-nav` ne réserve plus rien. Les
  deux surfaces ne coexistent plus — **un seul landmark de navigation par
  breakpoint** — et lisent la même liste (`src/components/ui/AppSections.tsx`).
- **`ThemeMenu`** (DS, `src/components/ui/ThemeMenu.tsx`) : popover mode×thème —
  **admin uniquement** (cf. § dédié plus bas ; auth/landing = aucun sélecteur).
- **`ThemeToggle`** (DS, `src/components/ui/ThemeToggle.tsx`) : bascule **Mode seul**
  (Clair → Sombre → Auto, un clic, sans popover) portée par le `SiteNav` de l'app
  connectée (cf. § dédié plus bas).
- **Auth nav** : `SiteNavView` variante guest (aucun sélecteur) + carte centrée (#281).

### Buttons

| Component | Background | Text | Radius | Height | Use |
|---|---|---|---|---|---|
| button-primary | coral | white | md | 36–40px | Main CTAs (Se connecter, Créer mon compte) |
| button-primary-hover | terracotta | white | md | — | Hover/active |
| button-primary-focus | coral | white | md + 2px coral ring offset | — | Focus |
| button-primary-disabled | coral 50% opacity | white | md | — | Loading/disabled |
| button-secondary | white + border | gray-700 | pill | 36px | Secondary actions (Voir le profil, Annuler) |
| button-text | transparent | coral | — | — | Links ("Se connecter", "Créer un compte") |

### Cards

| Component | Background | Radius | Padding | Use |
|---|---|---|---|---|
| profile-card | white + border | xl | 16px | Browse/discover list items |
| crossing-card | white + border | xl | 16px | Croisements list |
| match-card | white + border | xl | 16px | Matches list |
| modal | white | lg | 24px | Profile modal, match dialog |
| filter-panel | white + border | xl | 16px | Discover filters |

### Form Elements

| Component | Background | Border | Radius | Height | Use |
|---|---|---|---|---|---|
| text-input | white | 1px gray-300 | md | 40px | `text-gray-900` value, `text-gray-400 italic` placeholder |
| text-input-focus | white | 2px coral | md + ring | 40px | Focused |
| text-area | white | 1px gray-300 | md | auto | Bio, feedback |
| select | white | 1px gray-300 | md | 36px | Gender, dropdowns |

### CityPicker — ville saisie à la main (spec 004)

Champ `Input` (label « Ta ville » / « Indique ta ville », 44 px, focus ring
coral) + liste `role="listbox"` en `bg-surface` / `border-hairline` /
`shadow-pop` / `rounded-control`, une option par ligne (≥ 44 px), **label à
gauche, qualificatif à droite en `text-xs text-muted`** : département pour la
France (« 93, Seine-Saint-Denis »), « région, pays » ailleurs. L'option active
est en `bg-sunken`. Clavier : ↑ ↓ ⏎ ⎋. Spinner dans le slot `trailingIcon`,
`motion-reduce:animate-none`.

Règles de copie : jamais de choix silencieux entre homonymes ; « Aucune ville
ne correspond — essaie avec le code postal ou le pays » ; « Le service de
villes ne répond pas. Réessaie dans un instant ». Les messages d'état sont un
bloc `border-dashed border-hairline-strong` sous le champ (`role="status"`).

**Carte « Ta position »** (`ProfilePositionCard`, section profil en surface
`blush`) : pastille ronde `bg-surface border-hairline text-coral` avec pin
(pleine = position connue, vide = aucune / invisible), titre = source courante
(« Ta ville : X » / « Position de ton appareil » / « Aucune position »),
sous-titre explicatif, actions `secondary sm` (« Changer de ville » /
« Indiquer une ville à la place ») et `ghost sm` (« Retirer », ville seulement).
Sur Découvrir, l'invite suit le message d'échec géoloc : séparateur « ou »
(`text-xs uppercase tracking-wider text-muted`, filets `bg-hairline`) puis le
`CityPicker` — second choix, jamais au-dessus du bouton « Activer ma
géolocalisation ».

### Tags & Badges

| Component | Background | Text | Radius | Use |
|---|---|---|---|---|
| tag-chip | gray-100 / dark:gray-800 | gray-700 / dark:gray-300 | pill | Interests, orientation, practices |
| tag-chip-selected | coral | white | pill | Active filter tags |
| badge-verified | blue-100 | blue-800 | pill | Verified user indicator |
| badge-online | green-500 bg | white text | pill | "En ligne" indicator |
| badge-beta | warning bg | ink | pill | Beta banner |
| badge-pending | amber-50 / dark:amber-900/30 | amber-800 / dark:amber-300 | pill | Demande en cours d'examen (badge vérifié, #436) |
| badge-refused | red-50 / dark:red-900/30 | red-700 / dark:red-300 | pill | Demande non validée (#436) |

### Status Indicators

| Component | Style | Use |
|---|---|---|
| online-dot | 10px circle, `bg-green-500`, positioned bottom-right of avatar | User is online |
| last-seen | `text-gray-600 text-sm`, French relative time | "Vu il y a 3 min" |
| loading | `text-gray-600`, "Chargement..." | Data fetching |
| notification-dot | 8px circle, `bg-coral`, haut-droite de l'icône parente (ou inline), **statique** | Présence de non-lu — jamais un nombre (#389) |
| count-chip | pill `bg-coral text-white text-xs font-medium`, min-width 20px, masqué à 0 | Files de travail **admin uniquement** (#391) |

### Messages système du chat

Certains messages ne sont pas du texte utilisateur mais un **événement** dans le
fil (proposition d'échange de réseaux, plus tard : check-in partagé…). Ils ne
prennent pas la forme d'une bulle gauche/droite mais d'un **badge centré**,
discret et chaleureux — univers coral, jamais de gris brut.

| Component | Style | Use |
|---|---|---|
| `ShareContactNotice` (`src/components/`) | pill centrée `bg-blush text-coral-dark` (dark : `bg-coral/10 text-coral-light`), icône lien, copie FR selon émetteur/destinataire | Proposition d'échange de réseaux dans le chat (remplace l'ancien affichage JSON brut) |

### État « message illisible » (#198)

Un message peut ne pas être déchiffrable sur l'appareil courant (clé d'identité
absente du coffre, ou héritée d'un autre appareil). Jusqu'à #198, ce cas
retombait **en silence** sur l'affichage du chiffré brut : un pavé de base64 que
personne ne comprend, et surtout aucune indication qu'il s'agit d'un problème
réparable.

Deux niveaux, **sans nouveau composant** (principe IV) :

| Niveau | Rendu | Copie |
|---|---|---|
| Le message | Bulle du registre de la pierre tombale — `bg-fill-subtle`, `text-muted`, `italic`, du bon côté du fil | « Message illisible sur cet appareil » |
| Le fil | `Alert variant="warning"` en tête de liste, une seule fois | « Tes messages ne peuvent pas être déchiffrés ici. Reconnecte-toi depuis l'appareil où tu écrivais avant : ils réapparaîtront. » |

Règles :

- **Ne jamais afficher le chiffré brut.** Un contenu qu'on ne sait pas lire se
  déclare tel quel ; l'afficher quand même fait passer un problème de clé pour
  une donnée corrompue.
- La copie **n'accuse pas** et donne l'issue : ce n'est ni une faute, ni une
  perte définitive tant que l'appareil d'origine existe.
- Registre visuel volontairement **identique à la pierre tombale** : les deux
  disent « il y avait quelque chose ici, tu ne le verras pas ». Une couleur
  d'alerte par message rendrait un fil ancien anxiogène.

### Rappel anti-arnaque du fil (#369)

Premier élément de **chaque** conversation, avant le premier message :
`Alert variant="info" role="note"` (pas `alert` : un rappel permanent ne doit
pas être annoncé comme une erreur à chaque ouverture). Il vit dans l'en-tête de
la liste virtualisée quand il n'y a plus d'historique à charger, et dans l'état
vide. Il ne se ferme pas et rien n'est mémorisé.

Copie : « Libre ne te demandera jamais d'argent. Personne ici n'a de raison de
te demander un virement, des coupons (PCS, Transcash, Neosurf), un code reçu
par SMS ou un mot de passe. Si on te le demande, tu peux signaler cette
personne depuis le menu ⋯. »

Le menu ⋯ porte « Signaler {pseudo} », séparé des autres actions, en
`text-terracotta`. Il ouvre `ReportUserModal depuisConversation` : droit au
signalement, aucun motif présélectionné, et une phrase qui dit exactement le
§9.1 des CGU (accès humain seulement sur signalement grave, journalisé).

## Logo

### Heart-Sun (Cœur-soleil)

The logo is a heart shape with sun rays emanating from the top. Concept: love (heart) meets freedom/dawn (sun). Unique in the dating app landscape — no competitor uses a sun motif.

**Favicon**: Heart-sun in white on `#E8634A` rounded square background (96px radius, 512x512 viewBox).

**Inline component** (`<Logo />`): Heart-sun SVG icon (no background, `fill="currentColor"`) + "Libre" text in `text-2xl font-bold text-coral`. Links to `/`.

**SVG construction**: 5 rounded-rect rays rotated ±60°/±30°/0° around top center of heart, then heart path drawn on top (covering lower ray portions).

## Copy & Tone

### Voice

- French, always. No English UI text.
- Warm, direct, never corporate. "Tu" energy without being familiar.
- Inclusive by default: no assumptions about mobility, ability, or circumstances.
- Concise. Label > explanation.

### Inclusive Copy Rules

- NEVER say "sortez", "allez dehors", "bougez" — excludes people who can't leave home
- NEVER assume physical meeting ("on se voit") — use "à vous de choisir comment aller plus loin"
- Use "en chemin" instead of "IRL" — less jargon, less exclusionary
- Feature names are descriptive in French: "Croisements en chemin" not "Crossings IRL"

### Key Phrases

| Context | French | NOT |
|---|---|---|
| Tagline | "Gratuit. Sans limites." | "Gratuit. Pour toujours." |
| Empty crossings | "Vos chemins se croiseront bientôt" | "Sortez un peu !" |
| Chat bridge | "à vous de choisir comment aller plus loin" | "on échange et on se voit" |
| Feature label | "Croisements en chemin" | "Croisements IRL" |
| Beta banner | "Libre est en version bêta" | — |
| Error generic | "Une erreur est survenue, veuillez réessayer" | "Internal server error" |

## Elevation

| Level | Treatment | Use |
|---|---|---|
| Flat | No shadow, no border | Body sections, page floors |
| Hairline | 1px `border-gray-200` | Cards, inputs, dividers |
| Shadow-sm | `shadow-sm` | Cards on hover (rare) |
| Modal overlay | `bg-black/50` + centered card | Modals, dialogs |

Philosophy: color-block first, shadow rarely. Depth comes from surface contrast (white vs blush vs dark), not drop shadows.

### Shadow Tokens (rare, intentional)

| Token | Valeur (skin par défaut, clair) | Use |
|---|---|---|
| `shadow-soft` | `var(--elev-soft)` → `0 8px 20px -8px rgb(232 99 74 / 0.18)` | Cards au hover, modal ouverte — **toujours teinté coral** pour rester dans l'univers |
| `shadow-pop` | `var(--elev-pop)` → `0 18px 40px -12px rgb(232 99 74 / 0.35)` | Menu ouvert, dropdown, panneau vitré, célébration éphémère |
| `shadow-focus` | `0 0 0 3px rgb(232 99 74 / 0.4)` | Anneau de focus accessible (conforme WCAG 2.1) |

**Profondeur calibrée sur la home (#282)** : `shadow-pop` reprend le rayon de flou de
`--lobby-shadow` du skin — l'app était 2 à 4× plus plate que sa contrepartie home
pour une teinte pourtant identique. `shadow-soft` est le demi-pas de la même rampe.
Les deux passent par `var(--elev-*)`, **jamais** par un littéral : un littéral dans
le bloc de thème Tailwind est inliné à la compilation et ne re-skinne plus (c'est le
bug qui avait figé l'accent coral). En sombre, l'alpha monte d'un cran : un fond
sombre absorbe la lumière, il faut plus pour lire la même profondeur.

Par skin : `libre`/`libre-warm`/`cartoon` = ombre portée corail (flou 40px) ·
`arcade` = **glow** sans décalage (flou 32px) · `retro` = **ombre dure 8-bit**
(`4px 4px 0`, noire, sans flou).

**Règle absolue** : pas d'ombre grise neutre (`shadow-md` par défaut Tailwind). Toute ombre porte la teinte coral pour rester dans le brand. Si tu hésites à mettre une ombre, mets une bordure à la place.
**Une exception, déclarée (#282)** : `retro`, dont l'ombre dure noire *est* la
signature 8-bit — c'est déjà ce que fait la home. Une exception nommée dans un bloc
de skin n'est pas un `shadow-md` posé par défaut ; c'est ce dernier que la règle
interdit.

## Motion

Motion est un **token de design à part entière**, pas un afterthought. La gamification subtile vit dans ces tokens.

### Durées

| Token | Durée | Use |
|---|---|---|
| `motion-instant` | 80ms | Feedbacks immédiats (clic, toggle) |
| `motion-fast` | 160ms | Hover, focus, transitions d'état |
| `motion-base` | 240ms | Apparitions d'éléments, transitions de pages |
| `motion-slow` | 400ms | Célébrations, animations de récompense (rare) |
| `motion-celebrate` | 600ms | Streak atteint, première bio complétée — événement unique |

### Easing

| Token | Valeur | Use |
|---|---|---|
| `ease-out-soft` | `cubic-bezier(0.22, 1, 0.36, 1)` | Entrées d'éléments, apparitions |
| `ease-in-out-soft` | `cubic-bezier(0.65, 0, 0.35, 1)` | Transformations réciproques |
| `ease-celebrate` | `cubic-bezier(0.34, 1.56, 0.64, 1)` | Récompenses (un léger overshoot, jamais agressif) |

### Réduite

Toutes les animations doivent avoir un équivalent sous `@media (prefers-reduced-motion: reduce)` : passage instantané ou crossfade de 80ms. Pas d'exception. Tester en activant la préférence dans les DevTools avant chaque PR.

### Patterns gamification (subtile, jamais agressive)

- **Micro-célébration** : scale `1 → 1.05 → 1` sur l'élément validé, 240ms, ease-out-soft. Pas de popup, pas de son.
- **Streak discret** : un point coral apparaît à côté de l'avatar quand on a 3 jours d'activité. Pas de compteur visible, pas de "3 jours !".
- **Achievement** : badge rare (cœur plein + label court) qui apparaît dans le profil, jamais en popup. L'utilisateur le découvre en visitant son propre profil.
- **Premier match** : une seule fois, animation de cœurs qui s'épanouissent (1.2s, ease-celebrate, se répète jamais). Sinon, animation standard.

## Component Library

La rationalisation CSS passe par cette couche. **Aucun composant ne devrait être créé en dehors de ce set.** Si tu as besoin d'un nouveau composant, propose-le ici d'abord.

### Composants UI partagés (à créer dans `src/components/ui/`)

| Composant | États obligatoires | Variantes | Remplace |
|---|---|---|---|
| `Button` | default, hover, focus, active, disabled, loading | primary, secondary, ghost, danger | Tous les `<button>` et les liens stylés CTA |
| `Input` | default, hover, focus, error, disabled | text, email, password (œil de révélation), search, textarea | Tous les `<input>` et `<textarea>` |
| `Card` | default, hover (rare), interactive | profile, crossing, match, filter, modal, **media** (#348) | Tous les blocs `rounded-xl border` du site |
| `Tag` | default, selected, hover, disabled | chip, badge | Tous les chips/badges dispersés |
| `Avatar` | debout, en marche, sur le perron, assoupi ; mouvement réduit (figé) ; config inconnue (rendu par défaut) | pied, portrait (48 / 96 px) | Rendu « Affiche » des avatars du Passage (spec 014). L'ancienne ligne « avatar photo » n'a jamais été construite : la photo de profil garde ses composants. |
| `AvatarAtelier` | modifié, enregistrement, enregistré, refus (config, phrase, plafond) | — | L'atelier d'avatar du Passage (spec 014, US2) |
| `PassageScene` | jour, soir, nuit × clair, sombre ; mouvement réduit | — | La rue du Passage (spec 014, US1) |
| `PassageRencontre` | ouvert, fermé ; voisin là ou assoupi | panneau (≥ 900 px), feuille (< 900 px) | Le panneau de rencontre (spec 014) |
| `PorteBoite` | vide, levée (mot en attente) | — | La boîte aux lettres devant la porte (spec 014) |
| `PassageChezToi` | boîte vide, mots en attente, mot hors de la rue | panneau (≥ 900 px), feuille (< 900 px) | Ce qu'on trouve en ouvrant sa porte : la boîte à mots et l'atelier (spec 014) |
| `PassageAccueilCandidat` | — | — | L'accueil d'un candidat dans le Passage (spec 014) |
| `Modal` | open, closed | centered, bottom-sheet | Dialog, confirm, profile-modal |
| `EmptyState` | — | error, no-data, no-results, no-crossings | Tous les états vides "Nothing here" |
| `Toast` | enter, visible, exit (auto-dismiss) | success, info, error | Confirmations fugaces d'action (signalement, check-in validé, sauvegarde) |
| `ThemeMenu` | closed, open, focus-trap | popover (desktop), bottom-sheet (mobile) | `LobbyThemeSwitcher`, radios d'apparence en double |
| `ThemeToggle` | light, dark, auto | icon-button (cycle Mode) | boutons Mode ad hoc dans les headers |
| `ActionMenu` | closed, open | « ⋯ » + `role="menu"` (2–4 actions contextuelles) | actions inline qui débordent d'une ligne (en-tête du fil, #417) |
| `CityPicker` | idle, typing (< 3 lettres, sans recherche), loading, open (listbox, option active), empty, unavailable, rate-limited | — | Toute saisie de ville (profil, invite Découvrir) — spec 004 |
| `SiteShell` | — | content, reading, app | Les `mx-auto max-w-* px-*` ad hoc dispersés (448/512/672/768/1080) |
| `SiteNav` | guest, connecté | guest, authed (× width) | `LobbyNav`, `TopNav`, nav ad hoc de `/manifesto` |
| `HeartMark` | — | glyphe seul (taille via className/props) | Les deux glyphes de marque en double (cœur lobby + cœur-soleil à rayons) |
| `NotificationDot` | visible, masqué | absolute (sur icône), inline (liste) | Toute pastille de non-lu ad hoc (#389) |
| `CountChip` | n > 0, n = 0 (rendu nul) | — | Tout compteur de file admin ad hoc (#391) |
| `SeverityStripe` | bad, warn, info, aucune | — | Bandes de gravité du hub Membres (spec 012) |
| `CaseTag` | — | bad, warn, info, ok, neutre | Étiquettes de cas, de statut et de fiabilité du back-office (spec 012) |
| `BottomSheet` | ouverte, fermée, focus piégé ; largeur `standard` (520 px) ou `large` | bas d'écran (< 900 px), centrée (≥ 900 px) ; `large` : `min(1440px, 94vw)` × 92 vh au-delà de 900 px | Confirmations à motif du back-office (spec 012) ; atelier d'avatar en `large` (#580) ; `window.prompt` |

### Règles

- Tous utilisent les tokens définis plus haut. Jamais de valeur inline.
- Tous supportent `prefers-reduced-motion`.
- Tous ont un équivalent dark mode.
- Tous ont des props ARIA cohérentes (cf. section Accessibility de `PRODUCT.md`).
- Aucun n'utilise `bg-gray-*` Tailwind brut : on passe par les tokens coral/blush/sand/abricot/miel/rose-poudré.
- **Un champ `type="password"` porte l'œil de révélation par défaut** (`Input`,
  prop `revealable`, activée d'office). C'est le geste attendu partout sur le
  web, et la saisie à l'aveugle sur mobile est la première cause d'échec de
  connexion. L'œil est un vrai `<button>` de 44 px, `aria-pressed` + libellé qui
  annonce l'action à venir (« Voir le mot de passe » / « Masquer le mot de
  passe ») — à ne retirer (`revealable={false}`) que pour une raison explicite.

### Le Passage — avatars « Affiche » et scène (spec 014)

Décision de l'opérateur : la direction des avatars est **« Affiche »**, issue de
la direction Douce. Ce sont des silhouettes adultes en aplats, sans contour ni
visage. Seul le profil du nez se lit, et une ombre tombe d'un seul côté. La
posture, la coiffure et les couleurs disent qui l'on est. La référence est le
prototype `getlibre/014-avatars-adultes` (sélecteur `dir=affiche`). Figurine,
Croquis et Découpage sont écartés : le code ne porte que l'Affiche.

#### `Avatar` (`src/components/ui/Avatar.tsx`)

- **Entrée** : une config d'index (`AvatarConfig`, catalogue v2) et rien
  d'autre. Le dessin ne lit que des index traduits par le catalogue : aucune
  chaîne venue du client n'entre dans le SVG. Il n'y a pas non plus
  d'`innerHTML` : chaque forme est un élément React.
- **Config inconnue ou corrompue** (version inconnue, index hors borne, champ
  en trop) : rendu par défaut, sans erreur. Le validateur du serveur est
  réutilisé tel quel.
- **Poses** : `debout`, `marche`, `perron` (assis sur sa marche, éveillé),
  `sommeil` (assis, tête inclinée). Le fauteuil reste un fauteuil dans toutes
  les poses.
- **Cadres** : `pied` (vue en pied, `viewBox -15 0 130 200`, le sol à 98 %) et
  `portrait` (tête et épaules, carré, pour 48 et 96 px).
- **Mouvement** : le poids passe d'une jambe à l'autre, le haut du corps
  respire, la tête balance et l'écharpe flotte. En marche, les jambes et les
  bras alternent et le fauteuil roule. Tout est **figé** sous
  `prefers-reduced-motion: reduce`, et aussi avec la prop `fige` (vignettes).
  Les délais (`delai`) désynchronisent une rue entière.
- **Visage** : l'Affiche n'en dessine pas. Les yeux, la bouche, le fard à
  paupières, l'eye-liner et le fard à joues restent dans la config, mais on
  ne les voit pas. On voit le rouge à lèvres (un indice sur le profil), la
  pilosité, les lunettes, les boucles d'oreilles et les particularités de
  peau.
- **Taches de rousseur** : elles forment un semis de petits points de tailles
  inégales, *sous* la ligne des yeux, sur la pommette et le nez. Le prototype
  les alignait à hauteur des yeux : de loin, ou tête inclinée, on aurait dit
  des yeux clos. Un test garde leur position.
- **A11y** : le SVG est décoratif (`aria-hidden`). Le nom accessible est porté
  par le bouton ou la carte qui l'entoure.

#### `AvatarAtelier` (`src/components/ui/AvatarAtelier.tsx`)

- **Aperçu** : une scène de trottoir avec trois poses (« Debout », « En
  marche », « Sur le perron ») et trois tailles réelles (portrait de 96 px,
  portrait de 48 px, taille dans la rue).
- **Onglets** (`role="tablist"`, flèches gauche et droite) : Corps, Allure,
  Peau, Cheveux, Visage, Tenue, Accessoires, Pin's. **Aucun libellé genré**,
  aucun préréglage. La barbe, le maquillage, la jupe et les cheveux longs sont
  offerts à tout le monde.
- **Choix** : des puces (`aria-pressed`) et des nuanciers ronds de 44 px, avec
  un nom accessible en phrase (« Teinte de peau 3 sur 12… »). Focus ring
  coral partout (`focus-visible:shadow-focus`).
- **Onglet Visage** : une phrase dit que le dessin du Passage ne montre pas
  les visages, et que ces choix restent enregistrés.
- **« Tirer au hasard »** : le même tirage que le serveur (`tirerAvatar`),
  jamais de pin's.
- **Phrase de rue** (facultative, 80 caractères au plus).
- **Enregistrement** : `PUT /api/passage/avatar`. Chaque refus est dit en
  phrase complète : « Cet avatar n'a pas pu être enregistré… », « Ta phrase
  ne peut pas être publiée… », « Tu as beaucoup modifié ton avatar… ».

#### `PassageScene`, `PassageRencontre`, `PorteBoite`, `PassageAccueilCandidat`

Ces composants sont proposés ici pour la US1 et l'accueil des candidats. Ils
consomment **uniquement** les familles `--passage-*` et `--av-*` ci-dessous.

- **`PassageScene`** (`src/components/passage/`) : la rue en parallaxe (ciel,
  silhouettes lointaines et proches, façades, trottoir, lampadaires), le ciel
  posé par `data-ciel="jour|soir|nuit"` sur son conteneur, et une navigation
  au clavier (flèches, tabulation vers les avatars proches). Aucun scroll
  horizontal de page à 375 px.
- **`PassageRencontre`** : un panneau à côté de la scène à partir de 900 px,
  une feuille en bas d'écran en dessous. On y voit le portrait, la figure en
  pied, la phrase de rue, les mots, et les gestes « Son profil », « Signaler »
  et « Ne plus croiser ».
- **`PorteBoite`** : la boîte aux lettres devant sa porte. Son drapeau se lève
  quand un mot attend, sans aucun nombre (règle de `NotificationDot`).
- **`PassageAccueilCandidat`** : la phrase d'accueil d'un candidat et le
  chemin vers son atelier.
- **`PassageChezToi`** : le panneau ouvert depuis sa porte, même coque que
  `PassageRencontre`. La boîte liste les personnes qui ont laissé un mot,
  **sans les compter** ; un mot dont l'auteur n'est pas dans la rue servie se
  dit en une phrase, sans nom. Puis l'atelier de son avatar, et la mention
  FR-025.
- **Interface par-dessus la scène** (HUD, flèches, étiquette, pastille de
  présence) : surface translucide de l'app (`--surface` à 84 %, filet
  `--content` à 12 %, flou), posée en classes `ps-*` dans `globals.css`. Elle
  ne crée aucun token ; le décor, lui, ne lit que `--passage-*` et `--av-*`.
- **Mouvement réduit** : la rue passe de plan fixe en plan fixe (arrêts : à
  côté de chaque voisin, devant sa boîte, à l'entrée de chaque quartier) ;
  aucune animation ni transition dans la scène.

#### Tokens `--av-*` (avatars)

Ce sont des valeurs **nommées**, pas des `color-mix` des tokens de marque : la
couleur d'une personne ne doit pas changer avec le thème de celle qui la
regarde. Un pull « Corail » reste corail sous le skin arcade.

| Famille | Tokens | Valeurs |
|---|---|---|
| Peaux | `--av-peau-1` … `--av-peau-12` (de la plus foncée à la plus claire), `--av-peau-13` (menthe), `--av-peau-14` (lavande) | `#3A2219` → `#FCEDE2`, `#B9D9C4`, `#CFC2EE` |
| Cheveux | `--av-ch-{noir, brun, chatain, roux, blondfonce, blond, gris, blanc, corail, prune, menthe, encre}` | du `#1D1411` au `#ECE7E2`, puis fantaisie |
| Tissus | `--av-t-{corail, abricot, miel, rose, sauge, canard, prune, nuit, creme, olive, brique, jean, anthracite}` | repris du prototype |
| Maquillage | `--av-mq-{corail, prune, rose, brique, nude, or}` | repris du prototype |
| Encre | `--av-encre` (montures, note), `--av-fonce` (base du côté à l'ombre, par `color-mix`), `--av-clair` (cols), `--av-filet` (filet presque invisible) | `#24141A`, `#1A0E12`, `#FFFFFF`, `rgb(42 23 18 / .14)` |
| Ombre | `--av-ombre` (ombre d'un seul côté, en dégradé), `--av-ombre-sol` | `#2A1712`, `rgb(42 23 18 / .16)` ; la nuit et en sombre, `rgb(0 0 0 / .35)` |
| Matières | `--av-chaussure`, `--av-socket`, `--av-metal`, `--av-or`, `--av-bois`, `--av-verre`, `--av-fauteuil`, `--av-motif` | `--av-fauteuil` s'éclaircit la nuit et en sombre (`#6C6266`), sinon il disparaît sur le trottoir |
| Peau, détails | `--av-vitiligo`, `--av-rousseur`, `--av-rousseur-fonce`, `--av-cicatrice`, `--av-cicatrice-fonce`, `--av-grain` | la variante `-fonce` s'applique aux quatre peaux les plus foncées |

#### Tokens `--passage-*` (scène)

Ils sont posés par ciel, sur le conteneur de la scène (`data-ciel`), et
déclinés par mode. La nuit est la même dans les deux modes.

| Rôle | Tokens |
|---|---|
| Ciel | `--passage-ciel-haut`, `--passage-ciel-bas`, `--passage-horizon`, `--passage-astre` |
| Silhouettes du décor | `--passage-silhouette-loin`, `--passage-silhouette-proche`, `--passage-facade-1` à `-3`, `--passage-toit`, `--passage-fenetre`, `--passage-fenetre-allumee`, `--passage-porte`, `--passage-lampe`, `--passage-lampe-tete` |
| Sol | `--passage-sol`, `--passage-sol-joint`, `--passage-bordure` |
| Halo | `--passage-halo` (flaque des lampadaires, transparente le jour) |
| Perron | `--passage-perron`, `--passage-perron-bord`, `--passage-perron-arete`, `--passage-perron-lueur` |

| Ciel × mode | ciel (haut → horizon) | sol | perron / bord |
|---|---|---|---|
| jour, clair | `#FDF0ED` → `#F4B58A` | `#EDD9C7` | `#D9B79C` / `#9C6B52` |
| jour, sombre | `#2B1D26` → `#7A4A3E` | `#3A2A2E` | `#5E4248` / `#B08A90` |
| soir, clair | `#6A3550` → `#F4B58A` | `#DCB5A0` | `#C9957C` / `#7A4440` |
| soir, sombre | `#2E1424` → `#9A5440` | `#3E2628` | `#6A444A` / `#C4949A` |
| nuit (les deux modes) | `#12090F` → `#43202A` | `#26151B` | `#5A3A44` / `#C9A0A8` |

**Le perron reste lisible de nuit.** Dans le prototype, la marche de nuit
(`#27151C`, bord `#43293A`) se confondait avec le trottoir (`#26151B`) : un
contraste de 1,00 pour l'aplat et de 1,34 pour le bord. Les tokens corrigent
cela dans tous les ciels. Le bord fait au moins **3:1** contre le sol (WCAG
1.4.11, objet graphique), et l'aplat au moins 1,3:1. La nuit, une lueur de
porte (`--passage-perron-lueur`) éclaire aussi ses abords. La garde
`src/__tests__/passage-tokens.test.ts` recalcule ces contrastes depuis
`globals.css`.

### SiteNav (`src/components/ui/SiteNav.tsx`)

Nav **unique** du shell unifié (#276, épic #273) — une barre sticky translucide
thémée via les tokens **`--nav-*`** (`bg-nav-surface`, `border-nav-border`,
`text-nav-text[-dim]`, `backdrop-blur-md`, `pt-safe`), theme-aware. **Un seul
composant, deux instances de thème** : la base des `--nav-*` dérive de
`surface`/`content`/`hairline`/`muted` (suit le mode clair/sombre) ; sous
`[data-lobby]` (la home) ils sont **surchargés en instance always-dark** (noir
translucide + blur, texte lobby) → la barre reprend le look `LobbyNav` historique
**sans nav bespoke**. Colonne interne = `SiteShell` (échelle de largeurs #277 ; la
home en `content`, comme les autres zones contenu). Nav unique de **toutes** les
zones, home comprise (#273) : remplace `LobbyNav` (home, #273), `TopNav` (supprimé
au cleanup #283) et la nav ad hoc de `/manifesto` (branchées zone par zone en #278→#281).

- **Marque** = pastille coral signature (`bg-coral` + cœur `HeartMark` `text-white`,
  radius theme-aware `rounded-control`) + wordmark « Libre » (`text-nav-text`) —
  fidèle au logo lobby historique, en tokens sémantiques (rapprochement #282).
- **`SiteNavView`** (présentationnel pur) : `variant` (`guest` | `authed`),
  `isAdmin?`, `width?` (échelle #277, défaut `content`), `banner?`.
  - **guest** : marque → `/`, liens publics *Manifesto* / *Se connecter*, CTA
    **Créer un compte**. **Aucun** sélecteur (règle figée : landing = thème par
    défaut du site).
  - **authed** : marque → `/discover`, `ThemeToggle` (axe **Mode** seul),
    *Admin* (si `isAdmin`), *Paramètres*. La **bottom tab bar** reste la nav de
    sections de l'app — les deux coexistent, on ne les fusionne pas.
- **`SiteNav`** (défaut) : wrapper client qui résout `variant`/`isAdmin` depuis
  `useSession` (surchargeable pour les contextes forcés, ex. landing = `guest`).
- **A11y** : landmark `<nav aria-label="Navigation principale">`, marque
  labellisée, focus ring coral, cibles ≥ 44px.

### HeartMark (`src/components/ui/HeartMark.tsx`)

**Logo de référence unique** de la marque Libre (#294, épic #273) — le glyphe cœur
de la home (`lobby-nav`). Source de vérité unique du glyphe : remplace l'ancien
« cœur-soleil à rayons » qui vivait en double dans `SiteNav`, `TopNav` et `Logo`.

- **Glyphe seul** (pas de wordmark, pas de lien) : les surfaces l'enveloppent de
  leur propre `<Link aria-label="Accueil Libre">` + wordmark « Libre ». Il est
  posé dans une **pastille coral** : `.lobby-footer__logo` (lobby) et, depuis #282,
  `SiteNav` — home comprise (#273) — (tokens `bg-coral` + `rounded-control`).
- **`fill="currentColor"`** → theme-aware : hérite de la couleur du parent — cœur
  **blanc** (`text-white`) sur la pastille coral, `text-coral` sinon. Zéro hex inline.
- **Décoratif** (`aria-hidden`) ; taille via `className` (`h-8 w-8`…) ou attributs
  SVG (`width`/`height`), props SVG transmises.
- Consommé par : `SiteNav` (home comprise), `LobbyFooter` (`Logo` supprimé #281,
  `TopNav` supprimé #283, `LobbyNav` supprimé #273 — home migrée sur `SiteNav`).

### SiteShell (`src/components/ui/SiteShell.tsx`)

Conteneur central partagé du **shell unifié** (#277, épic #273) : une colonne
centrée (`mx-auto`), pleine largeur sous le plafond, avec gouttières responsives
(`px-4 sm:px-6`). **Source de vérité unique des largeurs** — remplace les
`mx-auto max-w-* px-*` recodés zone par zone.

- **Prop `width`** (défaut `content`) → échelle centralisée ci-dessus :
  `bleed` (`max-w-bleed`, 1400px) · `wide` (`max-w-wide`, 1180px) ·
  `content` (`max-w-content`, ~1080px) · `reading` (`max-w-reading`, ~720px) ·
  `app` (`max-w-lg`, 512px). Tous les utilitaires `max-w-*` de l'échelle
  proviennent des tokens `--container-*` de `globals.css`.
- **`bleed` est le seul échelon sans gouttières** (#282) : un bandeau ambiant
  touche les bords par définition, et `.lobby-band` n'en met pas. Lui imposer
  `px-4 sm:px-6` le rendrait plus étroit que son homologue home — donc plus le
  même système.
- **Prop `as`** : balise sémantique (`div` défaut, `main`, `section`, `article`).
- **`className` additif** (ex. `py-12`, alignement) — ne surcharge pas les
  largeurs/gouttières de l'échelle (passer par `width` pour ça).
- **Server Component** (pur wrapper, aucun hook) — utilisable dans les layouts.
- Consommé au fil de la migration : #278 manifesto, #279 légal, #280 app,
  #281 auth/admin. #282 a complété l'échelle (`wide`, `bleed`) ; #347 migre les
  surfaces de l'app connectée dessus.

### Toast (`src/components/ui/Toast.tsx` + `src/lib/toast.ts`)

Confirmation **fugace** d'une action réussie — jamais une mécanique
d'engagement (cf. PRODUCT.md, principe 4). Pas de compteur, pas de son, pas
d'appât. On l'utilise pour rassurer sur les succès silencieux (signalement pris
en compte, check-in validé, sauvegarde), pas pour récompenser l'usage répété
(pas de toast à chaque like).

- **Déclenchement** : `toast(message, { tone?, icon?, duration? })` (event-bus
  `libre:toast`, comme `libre:instant-match`). `<ToastHost />` est monté une
  seule fois dans `(main)/layout.tsx`.
- **Position** : `fixed`, empilé en bas, centré, **au-dessus de la tab bar**
  via l'utilitaire `.bottom-chrome` (= hauteur nav + safe-area, cf. § Safe-area)
  — mobile-first. Pleine largeur mobile, `max-w-sm` au-delà.
- **Tones** : `success`/`error` = `bg-blush text-coral-dark` (univers coral,
  jamais de rouge toxique — l'erreur se distingue par l'icône, pas par une
  couleur agressive) ; `info` = `bg-white text-label border-sand`. Dark mode
  dédié (`dark:bg-coral/10 dark:text-coral-light`).
- **Motion** : `animate-toast-in` (translateY 12px + fade, `motion-base`,
  `ease-out-soft`) ; ramené à 80ms sous `prefers-reduced-motion` (bloc global).
- **A11y** : conteneur `role="status" aria-live="polite"` (annonce non
  intrusive) ; bouton Fermer 44px avec `aria-label` ; auto-dismiss (3,5s défaut,
  max 3 visibles).

### ReportUserModal (`src/components/ui/ReportUserModal.tsx`)

Point d'entrée **unique** pour signaler ou bloquer un profil (#322). Monté dans
`ProfileModal`, qui est la fiche commune à Découvrir, Croisements, Messages et
Chat — un seul branchement couvre les quatre surfaces.

- **Pourquoi les deux actions ensemble** : elles répondent au même moment vécu
  (« cette personne me pose un problème »). On n'oblige pas à choisir d'emblée —
  un écran `choose` ouvre sur les deux chemins, et après un signalement on
  *propose* le blocage sans le présélectionner : signaler quelqu'un n'implique
  pas vouloir l'effacer.
- **Déclencheur** : lien texte discret « Signaler ou bloquer » en pied de fiche,
  séparé par une `border-t border-hairline`. Discret mais toujours atteignable —
  la sécurité ne se cache pas dans un menu kebab, et ne crie pas non plus.
- **Motifs** : miroir exact de `reportSchema` (`src/lib/validators.ts`), libellés
  français pleins (« Harcèlement ou intimidation », pas « harassment »).
- **Conséquences annoncées avant l'acte** : l'écran de blocage dit que la
  conversation sera supprimée, parce que l'API supprime le match et que les
  conversations tombent en cascade. On ne fait pas découvrir la perte après coup.
- **Copy** : aucun délai promis sur le traitement (« Un humain va regarder ce
  signalement ») — le traitement est humain, on ne s'engage pas sur un SLA.
  Erreurs traduites en langage humain, jamais de code brut type `rate_limited`.
- **A11y** : `role="dialog" aria-modal="true"` + `aria-labelledby`, focus trap
  (`useFocusTrap`), fermeture Échap, cibles `min-h-11` (44px), `aria-pressed`
  sur les motifs. `motion-reduce:transition-none` sur toutes les transitions.

### Prose (`src/components/ui/Prose.tsx`) — proposé pour la spec 007

Conteneur de **texte long** lisible : les publications du journal « Où en est
Libre » (#351), et plus tard toute page de lecture (CGU, manifeste) qui voudrait
s'y aligner. Il ne rend **aucun HTML** : il met en forme des enfants React déjà
échappés (cf. `TexteJournal`, spec 007 R2).

| Élément | Rendu | Tokens |
|---|---|---|
| conteneur | largeur `reading` (`SiteShell`), ~65 caractères par ligne | — |
| paragraphe | `text-base leading-relaxed`, espacement par `gap` du conteneur (jamais `mb-*` sur `<p>`, cf. règle CSS non layerisée) | `text-content` |
| listes | puces / numéros dans la marge, `pl-5`, même interligne | `text-content`, marqueurs `text-muted` |
| lien | souligné, `underline-offset-2`, focus ring coral ; externe suivi d'une flèche `↗` `aria-hidden` | `text-coral` (clair) / `text-coral-light` (sombre) |
| gras / italique | `font-semibold` / `italic` | hérités |
| mot sans espace, URL longue | `break-words` : jamais de défilement horizontal | — |

Aucune animation. Le titre, la date et la signature restent hors de `Prose`
(portés par la page) ; `Prose` ne connaît que le corps.

**Alertes éditoriales** (écran de rédaction, spec 007) : pas de nouveau
composant — `Alert` suffit. Alerte bloquante → `variant="error"` sans case ;
alerte levable → `variant="warning"` avec une case « Je maintiens cet extrait »
(`Input` case à cocher, cible ≥ 44 px). L'extrait incriminé s'affiche en
`font-mono text-sm` dans l'alerte, la règle en `title`.

### Photos publiées de la fiche membre (ex-`AdminUserPhotos`, repris par `FicheMembre`, spec 012)

Galerie de modération des photos d'un profil (#323). La fiche admin n'affichait
qu'un compteur (`photos.length`) : aucune vignette, aucun retrait possible — les
seuls leviers face à un avatar hors charte étaient bannir ou supprimer le compte.

- **L'avatar est distingué** (`Avatar (public)`, en coral) : c'est la seule photo
  visible par tout compte connecté, donc la priorité absolue en modération. Les
  autres ne sont accessibles qu'aux matches — et à l'admin, via la dérogation
  **tracée** du proxy `/api/photos/[key]` (`VIEW_PRIVATE_PHOTO`).
- **Conséquences dites avant l'acte** : retirer `photos[0]` promeut la suivante ;
  retirer la dernière laisse le profil sans avatar. Les deux sont annoncés dans
  le panneau de confirmation.
- **Motif obligatoire** (≥ 3 caractères, validé serveur *et* client) : un retrait
  de photo est invisible pour la personne concernée et indéfendable sans motif si
  elle conteste. C'est la différence avec le bannissement, qui se voit.
- **Vignettes** : `<img>` brut et non `next/image` — le proxy redirige vers une
  URL R2 signée à TTL court que le cache d'image mettrait en défaut. Tuile
  `bg-fill-subtle` + `overflow-hidden` : une clé orpheline (objet R2 disparu)
  dégrade en tuile neutre au lieu de faire déborder le texte alt.
- **Légende empilée** sous la vignette : à 128px de large, libellé et bouton
  côte à côte se chevauchaient dès que le libellé passait à la ligne.

### SensitivePhoto (`src/components/ui/SensitivePhoto.tsx`)

Photo classée sensible : surface floutée + action « Voir » (#330). Répond au cas
où une photo licite mais hors charte arrive dans le feed — jusqu'ici le seul
levier était de la supprimer.

- **Le flou vient du serveur, jamais du CSS.** `filter: blur()` laisserait
  l'original arriver dans le navigateur, donc lisible dans l'onglet réseau : la
  garantie ne serait qu'un décor. Le composant affiche l'URL que le proxy lui
  donne — c'est `/api/photos/[key]` qui décide quel objet R2 est servi.
- **Trois tailles, une seule logique** : `avatar` (48 px, feed), `tile`
  (galerie), `hero` (fiche). À 48 px le bouton ne peut pas tenir une cible de
  44 px : la pastille reste lisible mais la vraie zone cliquable est la carte,
  qui ouvre la fiche — c'est là que la révélation a de la place.
- **Révéler ne mémorise rien** : le clic ajoute `?reveal=1` à la requête suivante
  et ne modifie pas le réglage de la personne. Voir une photo n'est pas
  consentir à toutes les suivantes.
- **Le voile n'est pas un mur** : l'action reste disponible même quand le
  réglage du lecteur dit non. Le contraste du bouton (fond `rgb(23 23 23 / .55)`,
  bordure blanche translucide) est tenu sur n'importe quel flou, clair ou sombre
  — un bouton en tokens de surface deviendrait illisible sur une photo claire.
- **Le propriétaire voit net**, avec une pastille `Suggestive` / `Explicite` en
  bas à gauche : il doit savoir comment sa photo apparaît aux autres, sinon la
  classification est une sanction invisible.
- **Vignettes en `<img>` brut**, comme `AdminUserPhotos` : le proxy redirige vers
  une URL signée à TTL court que le cache de `next/image` mettrait en défaut.

### ThemeMenu (`src/components/ui/ThemeMenu.tsx`)

Point d'entrée **complet** du theming (mode **et** thème réunis), en **popover**.
Porté par l'**admin uniquement** — zone power sans nav app ni page Paramètres, où
l'on veut exposer le choix de thème sur place (#281, 2026-07-13). Les **contextes
invités — landing ET `(auth)`** — n'exposent **aucun** sélecteur (thème par défaut
du site) ; l'app connectée porte un `ThemeToggle` (mode seul) dans `SiteNav`, le
choix du thème passe par les Paramètres (`AppearanceSettings`). Consolide les
sélecteurs ad hoc historiques (`LobbyThemeSwitcher`, radios en double).

- **Déclencheur** : `Button` `ghost` compact = pastille du thème courant (swatch
  accent + surface) + nom court. `aria-haspopup="dialog"` + `aria-expanded`.
- **Panneau** : **popover** ancré sous le bouton (desktop, `shadow-pop`,
  `bg-surface`, `rounded-card`, `border-hairline`) ; **bottom-sheet** plein-largeur
  (mobile, `pb-safe`). Deux sections :
  1. **Mode** — segment 3 choix *Clair / Sombre / Auto* (`aria-pressed`),
     application instantanée.
  2. **Thème** — grille de cartes (une par `SITE_THEMES`) : **mini-aperçu des
     couleurs dominantes** (fond `--background` ambiant + accent `--coral` +
     pointe `--gold`), via `data-theme` local sur la vignette — cartoon/arcade/
     retro prévisualisés en **sombre** (leur identité dominante), libre/libre-warm
     en clair. Libellé, état sélectionné (anneau coral + coche). Application
     **optimiste** (le `<html>` re-skin au clic, avant toute I/O).
- **Invitation guest** (session absente) : ligne discrète en pied —
  « Crée un compte pour garder ton thème sur tous tes appareils » → `/register`,
  et « Se connecter » → `/login`. Jamais bloquant : le choix marche en local sans
  compte (`localStorage`).
- **État** : lit/écrit via `useThemePreference` (source de vérité unique :
  `localStorage` + DOM + synchro best-effort `PUT /api/users/skin`).
- **A11y** : panneau `role="dialog" aria-modal="true"` + `aria-label` ; **focus
  trap** ; **Esc** et **clic-dehors** ferment ; focus rendu au déclencheur ;
  cibles ≥ 44px ; ouverture animée (`motion-fast`, `ease-out-soft`) avec
  équivalent `prefers-reduced-motion` (apparition instantanée).
- **Garde-fou re-skin** : les vignettes d'aperçu **doivent** différer d'un thème à
  l'autre (elles portent `data-theme` en local) — c'est le contrôle visuel que le
  système de tokens fonctionne, en écho au render-check `variantsIdentical`.

### ActionMenu (`src/components/ui/ActionMenu.tsx`)

Le « ⋯ » du DS (#417). Quand une ligne porte plus d'actions qu'elle n'a de
place — l'en-tête d'un fil à 390 px : prénom + « On échange nos réseaux ? » +
« Activer un check-in de sécurité » — le contenu garde sa ligne et les actions
passent derrière **un seul déclencheur**. Ce n'est pas un menu de navigation :
deux à quatre actions contextuelles, jamais plus.

- **Déclencheur** : `icon-button` 44 × 44 (`rounded-control`, `text-muted` →
  `hover:bg-fill-subtle hover:text-content`), trois points, `aria-label`
  explicite (« Plus d’actions »), `aria-haspopup="menu"` + `aria-expanded`.
- **Panneau** : `role="menu"` ancré sous le bouton, aligné en fin de ligne
  (`align="end"` par défaut), `bg-surface`, `rounded-card`, `border-hairline`,
  `shadow-pop`, largeur min 220 px. **Pas d'animation** : deux lignes qui
  apparaissent n'ont rien à montrer — c'est déjà la version
  `prefers-reduced-motion`.
- **Éléments** : fournis par l'appelant (`children(fermer)`), avec
  `role="menuitem"`, pleine largeur, `min-h-[44px]`, `px-3`, `text-sm`,
  `hover:bg-fill-subtle`. Un composant existant y entre tel quel avec une
  `presentation="menu"` (cf. `ShareContactButton`). L'élément qui agit appelle
  `fermer()` lui-même.
- **A11y** : Échap et clic-dehors ferment ; focus sur le premier élément à
  l'ouverture, rendu au déclencheur à la fermeture.
- **Ce qui n'y va pas** : un état à montrer en permanence (le check-in **actif**
  reste un bandeau sous l'en-tête), une action primaire de la page.

### ThemeToggle (`src/components/ui/ThemeToggle.tsx`)

Bascule d'apparence **compacte** (axe **Mode** uniquement), portée par le `SiteNav`
de l'app connectée. Un `icon-button` qui **cycle** Clair → Sombre → Auto (système)
en un clic, **sans popover** — pensé pour un geste rapide et fréquent. Le **choix du
thème** (skin) n'est *pas* ici : il vit dans les Paramètres (`AppearanceSettings`) ;
le `ThemeMenu` complet ne subsiste qu'en admin ; les contextes invités (landing,
`(auth)`) n'exposent aucun sélecteur.

- **Bouton** : `icon-button` (`min-h-[44px]`, `rounded-control`, `text-muted` →
  `hover:bg-fill-subtle hover:text-content`) ; icône = état courant (soleil / lune /
  écran « système »), `aria-hidden`. S'aligne visuellement sur les autres boutons
  d'icône du `SiteNav` (Admin, Paramètres).
- **A11y** : `aria-label` **dynamique** annonçant le mode courant **et** l'action au
  clic (« Apparence : Sombre. Cliquer pour passer en Auto (système). ») ; cible
  ≥ 44px ; focus ring coral. Pas d'animation propre — le swap d'icône est instantané,
  la `transition-colors` est clampée par le bloc global `prefers-reduced-motion`.
- **État** : lit/écrit `mode` via `useThemePreference` (même source de vérité que
  `ThemeMenu` / `AppearanceSettings` : `localStorage['libre-theme']` + classe `.dark`
  sur `<html>`, `auto` suit l'OS).
- **Cohérence** : n'expose **jamais** le thème (skin) — un seul geste, un seul axe.

### NotificationDot (`src/components/ui/NotificationDot.tsx`)

Pastille de **présence** : « il y a quelque chose de nouveau ici », sans dire
combien. C'est la seule forme de badge autorisée côté membre — `PRODUCT.md`
bannit « le badge qui clignote » et « tu as 3 likes non lus » comme appât ; la
spec `specs/003-notifications-badges/` en fait un invariant testé (FR-006 :
aucun nombre de non-lus sur aucune surface membre).

- **Forme** : cercle **8 px** `bg-coral`, `rounded-full`, aucune bordure — sur
  fond coral (onglet actif) il reste lisible parce qu'il est posé sur l'**icône**,
  pas sur le libellé. Aucune ombre, aucune animation : `animate-*` y est interdit,
  et il n'y a donc rien à clamper sous `prefers-reduced-motion`.
- **Variantes** : `absolute` (défaut) — `absolute -top-0.5 -right-0.5` sur un
  parent `relative` (icône de tab bar, icône Admin du `SiteNav`) ; `inline` —
  `inline-block` aligné au texte, pour la liste des conversations (`/messages`).
- **A11y** : `<span role="status">` avec `aria-label` **obligatoire** (prop
  typée non optionnelle) : « Nouveaux messages », « Éléments en attente ». Ne
  porte jamais de texte visible. Masqué = non rendu (`null`), pas `hidden`.
- **Où** : onglet Messages de la tab bar et conversations de `/messages` (#389),
  icône Administration du `SiteNav` (#391). Nulle part ailleurs sans amendement.
- **Jamais** : un nombre à côté, un halo, une pulsation, une couleur « alerte ».

### CountChip (`src/components/ui/CountChip.tsx`)

Compteur de **file de travail**, réservé aux surfaces **admin** (sidebar
`(admin)/layout.tsx` : Signalements, Vérifications, Retours). Là, le chiffre est
légitime : c'est une charge à traiter, pas une mécanique de rétention. Il ne
doit **jamais** apparaître sur une surface membre — c'est `NotificationDot` qui y
tient ce rôle.

- **Forme** : pill `rounded-full bg-coral text-white text-xs font-medium`,
  `min-w-5 px-1.5`, hauteur 20 px, centré. Tokens seulement.
- **État** : `n = 0` → rendu **nul** (pas de « 0 », pas de pill vide).
  `n ≥ 100` → « 99+ ».
- **A11y** : `aria-label` = « {n} en attente » ; le chiffre visible reste dans le
  DOM pour les lecteurs qui ignorent `aria-label`.
- **Jamais** : d'animation, de couleur par seuil (pas de rouge à 10) — la sidebar
  n'est pas un tableau de bord d'alerte.

### Parcours d'accueil (`src/components/onboarding/`, route `/bienvenue`) — spec 005

Le premier quart d'heure d'un compte : trois étapes (photo · ce que tu
cherches · où) puis la proposition push, chacune **passable** d'un geste.
Prototype validé le 2026-09-20 :
`http://192.168.1.116:8101/getlibre/feat-005-premier-quart-d-heure/bienvenue.html`.

- **Cadre** (`OnboardingShell`) : `SiteShell` largeur `app` (512 px),
  `py-6`. Progression en **trois segments fins** (`h-[3px] rounded-full`,
  `bg-fill-subtle` / `bg-coral-light` fait / `bg-coral` courant), `aria-hidden`
  — pas de « Étape 1 sur 3 » : la progression se sent, elle ne se compte pas.
  Eyebrow optionnel (« Bienvenue, {prénom} », `text-xs uppercase tracking-wider
  text-muted`), `h1` `text-2xl font-bold`, lead `text-muted`.
- **Actions** : empilées, pleine largeur : `Button primary` (Continuer /
  action de l'étape) puis `Button ghost` « Plus tard » — **toujours visible,
  jamais `disabled`, jamais conditionné**.
- **Étape photo** : zone `bg-sunken rounded-card border border-dashed
  border-coral-light`, avatar initiale 96 px, contraintes en `text-muted` ;
  après ajout, aperçu `aspect-[4/5] rounded-card` avec pill « Ajoutée ».
- **Étape ce que tu cherches** : `Card` plate, trois groupes de `TagButton`
  (type de relation ; « Qui veux-tu voir ? · facultatif » ; « Orientation ·
  facultatif »). Même taxonomie que le profil.
- **Étape où** : deux cartes d'option (`rounded-2xl border-hairline-strong`,
  pictogramme dans un carré `bg-sunken rounded-xl`), `CityPicker` déplié sous
  la seconde ; rappel de confidentialité avec cadenas (« une tranche, jamais
  un point sur une carte »).
- **Proposition push** : hero `bg-sunken rounded-card` avec `HeartMark` coral
  52 px ; copie qui dit ce qu'on ne fera **pas** ; « Oui, sur cet appareil » /
  « Plus tard » ; renvoi vers Paramètres en `text-xs text-muted`.
- **Shell** : `SiteNav` conservée (déconnexion possible), **tab bar masquée**
  sur `/bienvenue` — tunnel court, une seule issue latérale : « Plus tard ».
- **Jamais** : de compteur, de mention des autres membres, d'étape bloquante,
  de nouvelle DA.

### Page profil — lire d'un coup d'œil (#413)

Prototype validé le 2026-09-20 :
`http://192.168.1.116:8101/getlibre/feat-413-profil-invitant/profil-v2.html`.
Largeur `reading` (720 px). Rien de la page n'a été retiré ; tout est
réordonné pour qu'on comprenne en une seconde ce qu'il reste à faire.

- **Tuiles « Ce qui permet d'être choisi·e »** (`ProfileGlance`) : trois
  tuiles (photo · ce que je cherche · où je suis) = les trois critères de
  `deriveMissing`. **Coral = à faire** (`border-coral bg-sunken`), **vert ✓ =
  fait**. Chacune est un lien vers l'ancre de sa section. Aucun chiffre.
- **Ordre par impact, en trois groupes** : *Ce que les autres voient*
  (Photos, Ce que je cherche, Bio, Identité, Intérêts) · *Où et qui je
  cherche* (Position, Préférences de recherche) · *Intimité et
  confidentialité* (Pratiques, Photos sensibles, Liens, Conseils, Supprimer).
- **`ProfileSection`** porte un **picto** (`SectionIcons`, trait 1.5 comme la
  tab bar), un **badge d'état** (`todo` coral « À compléter » — bordure coral,
  section forcée ouverte ; `set` « Réglé » ; `optional` « Facultatif ») et un
  **résumé** d'une ligne quand elle est repliée (« Aucune pratique · visibles
  par mes matches seulement »). L'ancre `#profile-section-<id>` est sur la
  section, pas sur son contenu : un lien y arrive même repliée.
- **Sans photo** : la section Photos ouvre sur `PhotoDropZone` — la même
  invitation que le parcours d'accueil. **Avec photo** : en-tête compact
  (rond 64 px, nom, ville) et grille de vignettes 3 colonnes (« Principale »,
  « + Ajouter »). L'aperçu public s'ouvre à la demande (« Voir comme les
  autres », dialogue, Échap ferme).
- **Jamais** : de pourcentage ou de « 5/6 », d'aperçu vide en tête de page,
  de section de réglage avant la photo.

### Carte de relance (`src/components/ProfileNudgeCard.tsx`) — spec 005

Première cellule de la grille « Pour toi » quand il manque au profil une
photo, un type de relation ou une position (dans cet ordre). Même précédent
que la carte de parrainage : une cellule non-profil dans la grille.

- **Forme** : silhouette de `ProfileCard` (`rounded-card border-hairline
  shadow-soft overflow-hidden`), zone haute `bg-sunken` sans photo avec un
  cœur coral 36 px, puis eyebrow « Ton profil », titre `text-lg font-semibold`,
  texte `text-sm text-muted`, rangée `Button primary` (lien vers la section
  du profil) + `Button ghost` « Plus tard ».
- **Copie** : parle du profil de la personne, et d'elle seule. **Aucun
  chiffre, aucune référence aux autres** (test : la copie ne matche pas `/\d/`).
- **Écartement** : par appareil (`localStorage`), 7 jours ; disparaît d'elle-même
  dès que l'élément manquant est renseigné.
- **Où** : `tab === 'all'`, page 1, avant les profils. Nulle part ailleurs.

### Questions en miroir (`AnswerInput`, `AnswerBlock`, `ProfileAnswers`) — spec 009

- **Trois formats, une annonce écrite.** *Choix* : pastilles de 44 px
  (`min-h-11`, `rounded-full`, coral plein quand choisie) ; sous l'intitulé,
  « Choisis une réponse. » ou « Tu peux choisir plusieurs réponses. » — jamais
  une nuance visuelle seule (rond/carré) pour dire unique ou multiple. Une
  option exclusive (« Aucun des quatre ») retire les autres. La précision
  reste repliée derrière « Ajouter quelques mots (facultatif) » jusqu'au choix.
  *Ouverte* : `Input` multiligne, aide de la question en `hint`. *Ceci ou
  cela* : deux grandes pastilles (`min-h-16`, `rounded-2xl`) séparées de « ou ».
- **Deux entrées ludiques avant toute liste** (profil) : cartes `bg-sunken`
  « Répondre aux questions une par une » et « Jouer à « Ceci ou cela » »,
  chacune avec une phrase complète qui dit ce qui va se passer. Aucun
  compteur, aucune jauge, aucune série ; « Passer cette question » et
  « Arrêter pour le moment » toujours visibles.
- **Fiche** : réponses aux mêmes questions en cartes `bg-blush` d'abord,
  « Ceci ou cela » en ligne compacte, puis au plus trois cartes voilées
  (`bg-fill-subtle`, deux barres `bg-hairline` décoratives, « Réponds à cette
  question pour découvrir sa réponse. », bouton « Répondre à cette question »),
  le reste replié derrière « Voir toutes ses réponses ». Aucun nombre.
- **Copie** : phrases complètes, lisibles de 18 à 79 ans ; « choisis », pas
  « touche » ; boutons qui disent l'action entière (FR-011). Espace insécable
  avant « ? » dans la banque.

### Hub Membres et fiche membre (spec 012, US3/US4) — proposé le 2026-11-12

Surface **admin** seulement. Prototype validé le 2026-11-11 :
`specs/012-bureau-refonte/proto-bureau.html` (onglet Membres). Les couleurs de
gravité reprennent la palette de statut déjà utilisée par `Tag`
(`pending`, `refused`, `verified`) : rouge = signalement, ambre = à juger,
bleu = pour information, vert = validé, avec leur pendant sombre.

- **Mise en page liste | fiche** (`/admin/membres`) : mobile d'abord. Sous
  900 px, une colonne : la liste, puis la fiche **à la place** de la liste
  avec « ← Membres » (cible 44 px) ; aucun défilement horizontal dès 360 px.
  À partir de 900 px, deux volets : liste de 360 px à gauche (filet
  `border-hairline`), fiche à droite, chacun défile seul. L'état (filtre,
  recherche, tri, membre ouvert) vit dans l'adresse (FR-016).
- **`SeverityStripe`** (`src/components/ui/`) : bande verticale de 4 px, coins
  droits arrondis de 3 px, couleur de gravité (`bad`, `warn`, `info`) ou
  transparente. Décorative (`aria-hidden`) : la gravité est toujours dite
  aussi par un `CaseTag`.
- **`CaseTag`** (`src/components/ui/`) : étiquette de 10 px, capitales
  espacées (`tracking-[0.06em]`), rayon 3 px, fond doux et texte de la
  gravité ; variantes `bad`, `warn`, `info`, `ok`, `neutre`. Sert aux types de
  cas (« Signalement ×3 »), aux statuts (« Banni », « Masqué », « Non
  confirmé ») et à la fiabilité (« Douteux », « À surveiller »).
- **`MembreRow`** (`src/components/admin/`) : un `<button>` pleine largeur,
  hauteur ≥ 64 px, grille `4px 40px 1fr auto` : bande de gravité du cas le
  plus grave, avatar rond de 40 px (initiale sur `bg-sunken` sans photo),
  pseudo (tronqué, ✓ vert si vérifié), « Inscrit il y a … · vu … », puis les
  étiquettes ; à droite, l'âge du cas le plus grave. `aria-current` sur le
  membre ouvert (fond `bg-sunken`).
- **Puces de filtre** : `rounded-full`, hauteur 44 px (cible tactile ; 36 px
  au prototype) dans une barre qui
  défile en mobile et passe à la ligne en deux volets ; puce active
  `border-coral bg-coral/10 text-coral-dark`. Les filtres de travail portent
  un `CountChip` (FR-014) ; les autres jamais.
- **`CaseCard`** (`src/components/admin/`) : carte `rounded-card`, filet
  gauche de 4 px à la couleur de gravité ; en-tête `CaseTag` + titre 16 px +
  âge en mono ; corps propre au type (signalement : contenu cité sur
  `bg-sunken` ; selfie : la carte du lot 1 ; photo : vignette + texte lu ;
  indice : détail + compte lié ouvrable) ; gestes ; puis **« Repère. »** en
  12 px sous un filet pointillé, lu dans `src/lib/moderation/reperes.ts`.
- **`FicheMembre`** (`src/components/admin/`) : dans l'ordre de FR-019 —
  en-tête (avatar 56 px, pseudo 22 px, méta, badges), cas, puis deux colonnes
  dès 640 px : fiabilité et photos publiées (« Voiler… », « Retirer… ») à
  gauche, historique (« · par Sam » ou « · automatique ») et autres gestes à
  droite, la zone sensible repliée dans un `<details>` rouge.
- **`BottomSheet`** (`src/components/ui/`) : feuille de confirmation. Voile
  `bg-ink/45` (`bg-black/60` en sombre), feuille `bg-surface` collée en bas,
  coins hauts de 14 px, `max-h-[85vh]` défilante, marges de zone sûre ; au-delà
  de 900 px, centrée, coins de 14 px. `role="dialog"` + `aria-modal`, titre
  relié par `aria-labelledby`, piège du focus, Échap et clic sur le voile
  ferment, le focus revient au déclencheur. Pas d'animation d'entrée (aucune
  à réduire). Contenu type : motif (options `aria-pressed` ou liste),
  encadré **« Le membre verra »** (`bg-sunken`, intitulé 10 px en capitales),
  puis « Annuler » et l'action en `danger`.
- **Boutons des gestes** : `Button` en forme `pill` (prop ajoutée) et deux
  variantes ajoutées : `success` (valider, garder : fond vert de statut) et
  `danger-outline` (retirer, refuser : contour et texte rouges) ; le geste
  irréversible reste `danger` (plein).
  Variante **`largeur="large"`** (#580), pour un outil plutôt qu'une
  confirmation (atelier d'avatar) : au-delà de 900 px, `min(1440px, 94vw)` de
  large et 92 vh de haut, contenu calé en haut ; en dessous, feuille du bas
  inchangée. Les actions principales d'un outil s'y collent en bas
  (`sticky bottom-0`, ≥ 900 px seulement) pour rester visibles.

### Coque du bureau et hub Membres — amendement du 2026-11-18 (#568)

Prototype validé : `specs/012-bureau-refonte/proto-bo-membres-ui.html`. Il
corrige la livraison de #540/#541, mesurée sur l'app servie : liste coupée et
sans défilement sur grand écran, bouton du thème à cheval sur la barre
latérale, 417 px de filtres avant la première ligne. Ce qui suit **remplace**
les points correspondants de la section précédente.

- **Coque du bureau** (`src/app/(admin)/layout.tsx`, `AdminNav`) : plus de
  barre latérale. Un en-tête `bg-surface` + `border-hairline` de 60 px porte
  la marque (`HeartMark` + « Libre Admin », sur une ligne), puis, à partir de
  900 px, les quatre entrées de FR-042 : **Activité** (le tableau de bord
  actuel, en attendant #544), **Membres**, **Retours**, **Outils**. Entrée
  courante : `bg-sunken text-content` + `aria-current="page"`. À droite :
  `ThemeMenu` puis « ← Retour à l’app ». Sous 900 px, les quatre entrées
  passent dans une barre d'onglets en bas (`min-h-14`, icône 20 px + libellé de
  10 px en capitales, filet corail de 2 px sur l'onglet courant, `pb-safe`).
  Les onglets ne sont pas en position fixe : ils sont la dernière rangée de
  la coque, donc ils ne recouvrent jamais le contenu.
  Un seul seuil, 900 px, pour la coque et pour le hub. Liens : cible de 44 px
  et `focus-visible:shadow-focus`. Les compteurs restent des `CountChip`
  (surface admin).
- **`ThemeMenu` dans l'en-tête** : placé en fin d'en-tête, son panneau ancré
  à droite tient dans la fenêtre. Il ne va jamais dans une colonne étroite
  collée au bord gauche. Seul ajout au composant : la prop `labelClassName`
  (défaut `hidden sm:inline`, inchangé ailleurs) ; l'en-tête du bureau, plus
  chargé, ne montre le nom du thème qu'à partir de 1280 px, et le bouton ne
  passe jamais à la ligne (`whitespace-nowrap`).
- **Outils** (`/admin/outils`) : index des pages existantes, en trois
  groupes (Modération, Site, Technique), chaque lien haut de 48 px. Les pages
  gardent leur adresse.
- **La coque tient dans la fenêtre** : `h-dvh`, `main` en `min-h-0`. Une page
  ordinaire défile dans `main` ; le hub Membres occupe toute la hauteur et
  fait défiler ses deux volets.
- **Volet de liste : une zone fixe, une zone qui défile.** Colonne
  `flex` : l'en-tête du volet (recherche, filtres, tri) ne défile pas ; la
  liste (`aria-label="Liste des membres"`, `overflow-y-auto`,
  `overscroll-contain`) défile seule, et la fenêtre jamais. La liste n'est
  **pas** dans une carte arrondie `overflow-hidden` : c'est elle qui coupait
  les lignes. Le chargement de la suite observe cette zone (`root` de
  l'`IntersectionObserver`), avec un bouton « Afficher les membres suivants »
  en secours ; la liste se termine par « Fin de la liste · N membres ».
  Largeur du volet : `clamp(360px, 36vw, 420px)` à partir de 900 px.
- **Filtres** : à partir de 900 px, les six filtres de travail restent des
  puces avec leur `CountChip` et passent à la ligne ; les six filtres de
  statut (Douteux, Vérifiés, Masqués, Bannis, Non confirmés, Tous) tiennent
  dans une liste « Statut du compte… » à côté du tri. Sous 900 px, les douze
  puces restent sur une ligne qui défile. Contrôles hauts de 44 px fixes
  (`min-h-[44px]`, pas `min-h-11` qui vaut 50 px avec la base à 18 px).
- **Fiche** : un seul en-tête, collé en haut du volet (`sticky top-0`,
  `bg-surface`, filet bas) : « ← Membres » sous 900 px, avatar de 40 px,
  pseudo en `h1` de 18 px tronqué, nombre de cas en `CaseTag`. Les
  méta-données et les étiquettes de statut suivent et défilent. Contenu
  plafonné à 920 px. Les `<details>` portent un chevron.
- **Signalements regroupés** : les signalements en attente d'un même motif
  tiennent dans une `CaseCard` (« Signalement ×3 »), avec chaque signalement
  sur sa ligne (texte cité s'il y en a un, « Signalé par … · il y a … »), une
  seule rangée de gestes et un seul repère. Le geste s'applique à **tous les
  signalements affichés** du groupe, en une transaction
  (`PATCH /api/admin/membres/[id]/signalements`) : tout ou rien, et une seule
  ligne de journal, celle du geste unitaire. La feuille de confirmation
  (avertir, bannir) dit combien de signalements seront clos.
- **Aucune animation ajoutée** : rien à réduire.

## Responsive

| Breakpoint | Width | Key Changes |
|---|---|---|
| Mobile | < 640px | Bottom tab nav; single column; full-width cards |
| Tablet | 640–1024px | Bottom tab nav; 2-column grids |
| Desktop | > 1024px | Side nav (future); 3-column grids |

Touch targets: minimum 44px for interactive elements. Buttons at 36–40px height.

### Safe-area & chrome mobile

L'app tourne en `display: standalone` (PWA/TWA) : le contenu s'étend sous
l'encoche et la barre d'accueil. Le `viewport` racine porte `viewportFit: 'cover'`
(sinon `env(safe-area-inset-*)` reste à 0). Utilitaires dédiés dans `globals.css`
— **jamais de valeur `env()` inline dans un composant** :

| Utilitaire | Effet | Où |
|---|---|---|
| `.pt-safe` | `padding-top: env(safe-area-inset-top)` | Chrome sticky du haut (bannière + header) |
| `.pb-safe` | `padding-bottom: env(safe-area-inset-bottom)` | Bottom tab bar |
| `.pb-nav` | réserve `--nav-h` + safe-area du bas | `<main>` défilant, pour ne pas passer sous la nav |
| `.bottom-chrome` | ancre à `--nav-h` + safe-area + 0.75rem | Chrome flottant (feedback, thème, toast) |

- `--nav-h` (`:root`, `3.5rem`) est la hauteur de contenu de la tab bar ; la nav
  la matérialise via `min-h-14` et tout le reste s'y réfère → une seule source.
- La **bottom tab bar** est séparée du contenu par un `border-t` hairline
  (`border-gray-200 / dark:border-gray-800`), jamais une ombre grise neutre.
- **Pas de footer légal fixe** dans la coquille **app connectée** : les liens
  légaux y vivent dans `/settings` (§ « Informations légales »), standard mobile.
  _Exception_ : la **landing publique** (visiteurs non connectés) garde un footer
  légal — cf. § Theming Axe 3 « Footer landing » (`LobbyFooter`).

## Do's and Don'ts

### Do

- Anchor every page on white/blush — warm tint is the brand differentiator
- Reserve coral for primary CTAs, logo, and active states; don't paint everything coral
- Use `text-gray-600` minimum on light backgrounds (WCAG AAA)
- Write French copy that assumes nothing about the user's abilities or circumstances
- Pair white cards with blush section backgrounds for warmth
- Use pill radius for tags/badges/avatars; md for buttons/inputs; lg/xl for cards

### Don't

- Don't use `text-gray-400` or `text-gray-500` on light backgrounds for content text (fails WCAG or limits readability)
- Don't make placeholder as visible as input value text — placeholder must be lighter + italic
- Don't use cool blues or pure grays as brand accent — coral is Libre
- Don't write exclusionary copy ("sortez", "IRL", "on se voit")
- Don't expose technical error details to users — generic French messages only
- Don't use serif fonts — Libre is modern, not literary
- Don't add shadow for depth — use surface color contrast instead
- Don't use English in the UI — always French

## Iteration Guide

1. Reference token names, never inline hex values. `text-coral` not `text-[#E8634A]`.
2. Variants (hover, focus, disabled, dark) live in this doc as separate entries.
3. When adding a new component, define it here with token refs before building.
4. Accessibility first: follow the 5-level visual hierarchy. Input text > labels > body > secondary > placeholders.
5. Placeholders are always `text-gray-400 italic` — lighter than typed text, with italic for visual distinction.
5. Copy changes must pass the inclusivity checklist (no mobility assumptions).