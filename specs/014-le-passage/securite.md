# Sécurité — Spec 014 (modèle de menaces)

Le dépôt est public : l'attaquant connaît le code, les seuils, les paliers et cette page. La sécurité repose sur les contrôles serveur, les limites de fréquence et la décision humaine, jamais sur un secret de conception.

## Acteurs hostiles

| Acteur | Ce qu'il veut |
|---|---|
| **Fraudeur** (arnaque sentimentale, faux profil) | franchir le sas, atteindre Découvrir et les Messages, contacter des membres hors du site |
| **Ferme de comptes** | se coopter entre ses propres comptes, inonder la file, saturer le Passage |
| **Harceleur** | retrouver, suivre ou localiser une membre ; contourner un blocage |
| **Troll** | détourner l'avatar ou la phrase de rue (symbole haineux, caricature), insulter |
| **Promeneur abusif** | monnayer son pouce, faire pression sur un candidat |
| **Curieux technique** | lire ce qui ne lui est pas destiné : statut d'autrui, pouces, positions, présence |

## Menaces et parades

### Le sas (US3)

| # | Menace | Parade | Exigence |
|---|---|---|---|
| P1 | Un candidat appelle directement une API fermée (`/api/discover`, `/api/chat/*`, `/api/users/[id]`…) | `exigerAccueil` sur chaque route, fermé en cas d'erreur de base. Garde de fichiers : toute route doit appeler la garde ou figurer dans la liste blanche commentée | FR-031, R3 |
| P2 | Une route ajoutée plus tard oublie la garde | La même garde de fichiers échoue sur toute route sans décision explicite | R3 |
| P3 | Un statut d'accueil périmé dans un jeton | Le statut est lu en base, jamais dans le JWT. Cache du proxy limité à 30 s | R1 |
| P4 | Un double accueil, ou un accueil concurrent par deux admins | `UPDATE … WHERE accueil_at IS NULL`, journal unique | FR-033 |
| P4 bis | L'accueil automatique ouvre à un compte banni, signalé ou douteux entre la sélection et l'écriture, ou à un faux compte patient | Mêmes conditions dans le `SELECT` et l'`UPDATE` ; tout signal non tranché, même faible, laisse le compte à l'équipe ; interrupteur coupé par défaut et non public. Risque résiduel assumé : un faux profil sans aucun signal passe, et relève alors des signalements | FR-032 bis |
| P5 | Énumération du statut d'autrui (qui est candidat ?) | `accueilAt` est privé, ajouté à la garde de non-fuite. `GET /api/passage` ne le renvoie que pour soi | FR-034 |

### Cooptation et pouce (US5)

| # | Menace | Parade | Exigence |
|---|---|---|---|
| P6 | Un multicompte se coopte lui-même | Le donneur doit être **accueilli** et ancien de 14 jours : un compte neuf ne coopte personne. Un même appareil (`deviceId`) annule la cooptation et lève un signal fort. La connexion à l'inscription n'est pas comparée : sa trace est purgée à 7 jours, avant les 14 jours du donneur, et la garder plus longtemps n'a pas été retenu (décision du 2026-12-07). Limite connue : `deviceId` est fourni par le client | FR-036, FR-037 |
| P7 | Une ferme de vieux comptes accueillis | Quota de 3 cooptations par 7 jours, signal `pouces_anneau`, et validation humaine : **le pouce n'est jamais une clé** | FR-036, US3-5 |
| P8 | Pouce forcé par 5 messages vides ou d'un seul côté | Au moins un message de chaque côté, seuil calculé côté serveur, pouce unique par rencontre | FR-035 |
| P9 | Pouce monnayé, pression sur le candidat | Le candidat ne sait jamais s'il a reçu un pouce, ni combien : la promesse est invérifiable. Le signalement couvre ce comportement | FR-039 |
| P10 | Déduire un pouce de la réponse de l'API | La réponse est identique, que le pouce compte comme cooptation ou non. Aucun champ de pouce dans les réponses lues par autrui | contrat `POST /pouces` |

### Localisation et présence (US1, US4)

| # | Menace | Parade | Exigence |
|---|---|---|---|
| P11 | Trilatération en déplaçant sa propre position et en observant les paliers | Grille de 0,1° des deux côtés, paliers larges, positions déjà floutées côté client, géolocalisation limitée à 12/min. La résolution reste celle d'une maille d'environ 10 km | R5, FR-002 |
| P12 | Classer les voisins par distance à partir de l'ordre | Ordre aléatoire dans chaque palier, rebrassé à chaque chargement | FR-002 |
| P13 | Savoir qu'une personne précise est en ligne, y compris quand on est incompatible ou bloqué | Jetons de présence opaques, chiffrés et non reliables. `croiser` renvoie une 404 uniforme hors compatibilité | FR-006, R6 |
| P14 | Rejouer ou forger un jeton | AES-GCM authentifié, expiration à 2 h. Un jeton volé ne révèle rien de plus à un incompatible | R6 |
| P15 | Compter les membres en ligne par la liste de présence | **Risque accepté** : le nombre seul, sans identité, n'est jamais affiché | R6 |
| P16 | Émettre des événements vers les autres navigateurs | Les *client events* restent coupés (#152) : tout passe par le serveur | FR-007 |
| P17 | Contourner un blocage par le Passage | Blocages et écarts filtrés dans `GET /passage`, `croiser`, l'envoi de messages et la lecture de rencontre | FR-001, R4 |

### Contenu (US2, US6)

| # | Menace | Parade | Exigence |
|---|---|---|---|
| P18 | Avatar détourné (symbole, caricature) | Catalogue fermé sans symbole, liste blanche serveur stricte, garde de test des exclusions. Une combinaison douteuse se signale et se modère | FR-013, FR-014 |
| P19 | Config d'avatar forgée (champ en trop, très grosse, injection SVG) | zod `.strict()`, entiers bornés, 256 octets au plus. Le rendu ne lit que des index, jamais de chaîne venue du client | FR-010 |
| P20 | Contact externe dans la phrase ou les mots (arnaque qui sort du site) | `contientUnContact` en mode texte, mots bannis, `signalerLexique` → `lexique_arnaque` | FR-021 |
| P21 | Inondation de mots par un candidat pour pêcher des pouces | Limites par compte et par IP, 10 nouvelles rencontres par jour pour un candidat, volume visible dans la file admin | FR-022 |
| P22 | XSS par un message ou une phrase | Rendu en texte React, sans HTML ni markdown | — |
| P23 | Preuve effacée avant traitement d'un signalement | Copie des 20 derniers messages dans `Report.passageSnapshot`, qui suit la rétention des signalements | R8 |

### Garde-fous ajoutés après la mise en service (2026-12-07)

| # | Menace | Parade | Exigence |
|---|---|---|---|
| P28 | Un compte jetable signale « faux profil » ou « mineur » un membre vu au Passage, pour le faire marquer « douteux » et inviter au selfie | Le signal fort n'est versé que si le signaleur est accueilli et inscrit depuis 7 jours, ou si la cible a créé le lien (elle a écrit le premier mot de la rencontre, ou match). Sinon, « faux profil » ne lève rien et « semble mineur » lève un signal faible (file et repère d'âge, sans invitation). Un signal par paire et par jour (`signaleurCredible`) | FR-026 |
| P29 | Écrire en boucle à une personne qui ne répond pas | 3 mots tant que l'autre n'a jamais écrit, puis 10 d'affilée sans réponse ; compte fait sous le verrou de la ligne de rencontre. Plafond quotidien de nouvelles rencontres pour les accueillis aussi | FR-022 |
| P30 | Un compte écarté par plusieurs membres reste invisible pour l'équipe | `verifierEcarts` après l'écart : 3 auteurs accueillis et anciens en 7 jours lèvent `ecarte_repetition`. Nombre d'écarts reçus dans la fiche admin, jamais côté membre | FR-026 |
| P31 | Sortir de l'app par une messagerie nommée, un numéro coupé en plusieurs mots, ou un mot que l'équipe veut masquer | `messagerie_nommee` (indice faible, un par compte), numéro recollé sur la série de mots que l'auteur vient d'envoyer d'affilée (10 minutes, sans réponse entre eux), virgule et barre oblique comprises, sévérité `censor` appliquée à l'écriture (mots et phrase), masque de même longueur. Refus journalisés par motif seulement (`passage.message.refus`) | FR-021 |
| P32 | Revenir avec un nouveau compte sur le même appareil pour retrouver qui l'avait écarté ou bloqué | À l'inscription, le nouveau compte hérite des écarts et blocages reçus par les comptes du même appareil, et porte `liens_herites` (fort). Les lignes copiées sont marquées `herite`, gardent leur date d'origine, sortent de l'export de leur auteur comme de celui du nouveau compte (l'appareil a pu changer de mains), et tombent sur une décision « rien à signaler » prise sur la fiche. La politique de confidentialité le dit. Parade de confort : l'identifiant d'appareil vient du client | FR-001 |

### Vie privée et RGPD

| # | Menace | Parade | Exigence |
|---|---|---|---|
| P24 | Croire à tort que le Passage est chiffré | Mention fixe dans le panneau, CGU et politique mises à jour, test qui adosse la phrase au code (`promesse-chiffrement` étendu) | FR-025 |
| P25 | Fuite de l'indice de sociabilité ou des pouces | Le module de sociabilité n'est importé que sous `/api/admin` (garde de fichiers), et rien n'en sort dans les réponses membres ni dans le push | FR-034, FR-038 |
| P26 | Conservation excessive | Règles `messagesPassage` (30 j) et `rencontresPassage` (365 j), purge par le trafic | FR-024 |
| P27 | Droit d'accès | L'export contient l'avatar, les messages écrits, les pouces donnés et, une fois le compte accueilli, le nombre de pouces reçus, sans identité de donneur. Tant que le compte est candidat, ce nombre est omis et la note de l'export le dit : deux exports comparés rendraient une promesse de pouce vérifiable (P9 prime, décision du 2026-12-07) | R12 |

## Tests hostiles exigés (rouge prouvé avant le vert)

- **Candidat** : chaque route fermée répond 403 `candidat`. Une route factice sans garde fait échouer `candidats-gardes`.
- **`croiser`** : un jeton forgé, un jeton expiré, un voisin incompatible, bloqué ou écarté donnent tous une 404 identique (statut et corps).
- **Pouce** :
  - refusé sous le seuil ;
  - refusé si un seul côté a écrit ;
  - doublon → 409 ;
  - empreinte partagée → `cooptation=false` et signal fort ;
  - donneur candidat → `cooptation=false` ;
  - quota dépassé → `cooptation=false`.
- **Avatar** : un champ en trop, un index hors borne ou 300 octets donnent une 400. Une chaîne à la place d'un entier donne une 400.
- **Non-fuite** : une sentinelle dans `accueilAt`, `cityLabel` et les coordonnées n'apparaît dans aucune réponse du Passage. Aucun `distanceKm` n'y figure.
- **Grille** : deux positions dans la même maille donnent le même palier pour tout voisin, ce qui prouve que la position fine ne fuit pas.
- **Rétention** : un message de 31 jours est purgé. Un signalement garde sa copie.
- **Mutation** : retirer la condition « un de chaque côté », ou la garde `exigerAccueil` d'une route, doit faire échouer un test.
- **Garde-fous (P28 à P32)**, sur PostgreSQL réel (`tests/integration/passage-garde-fous.test.ts`) :
  - un candidat jetable, un jeune compte sans lien, ou une rencontre ouverte par le signaleur (même avec une réponse polie) ne lèvent aucun signal fort ;
  - le quatrième mot sans réponse est refusé, et une rafale de vingt envois simultanés n'en écrit que trois ;
  - le compte des mots se fait sous le verrou : une réponse arrivée pendant le verrou est vue (mutant sans verrou tué de façon déterministe) ;
  - trois écarts de comptes jetables ou candidats ne lèvent rien ;
  - le retour sur le même appareil copie écarts et blocages, marqués et datés d'origine, sans doublon quand l'analyse est rejouée ; « rien à signaler » efface les lignes héritées seulement.
