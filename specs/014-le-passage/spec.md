# Feature Specification: Le Passage

**Feature Branch**: `feat/014-le-passage`

**Created**: 2026-12-04

**Status**: Draft

**Input**: User description: "Le Passage : une scène à défilement horizontal, née de la bande d'ambiance de l'accueil, où chaque membre est un avatar. On avance, on recule, on croise les autres avant tout match et sans photo : on se parle avant de se voir. Les nouveaux inscrits n'accèdent au reste du site qu'après validation par la modération, éclairée par les pouces que leur donnent les promeneurs au fil des rencontres. Les membres existants gardent l'accès. Une seule PR pour l'ensemble."

## Contexte

Libre veut que la communauté se rencontre et, en partie, s'autorégule. Aujourd'hui, un nouvel inscrit arrive directement sur Découvrir, devant des profils à photos. C'est là que se jouent les faux profils, priorité n°1 depuis le 2026-11-12. La Place, le seul espace collectif, est éphémère et vide.

Le Passage inverse l'ordre des choses : **on se croise d'abord comme des silhouettes, on se parle, et le profil détaillé devient une étape qu'on atteint ensuite.** Pour un nouvel inscrit, c'est un sas : il se promène, rencontre des promeneurs, et la modération lui ouvre le reste du site à la main, éclairée par les pouces que ces rencontres ont laissés.

**Mesures du 2026-12-04** (agrégats de production, cases < 5 masquées) :

- environ 390 comptes, dont 109 actifs sur 30 jours, 29 sur 7 jours et 6 dans la journée ;
- sur 2 880 créneaux de 15 minutes en 30 jours, moins de 5 ont vu deux membres agir en même temps. **Croiser quelqu'un en direct sera rare : l'asynchrone est le cas nominal**, et toute la conception part de la rue calme ;
- 105 comptes ont été créés dans les 30 derniers jours, ce qui fait environ 3 à 4 candidats par jour à valider. Seuls 6 comptes de plus de 30 jours sont actifs, et moins de 5 membres actifs sont vérifiés par selfie. **Le vivier de promeneurs anciens est minuscule** : le pouce ne peut pas être une clé, la validation reste humaine.

**Prototypes de référence** (proto-server) : `getlibre/014-la-rue-v2` pour la scène, `getlibre/014-avatars` pour l'atelier d'avatars, en trois directions de DA dont le choix attend l'opérateur.

## User Scenarios & Testing *(mandatory)*

### User Story 1 - Se promener dans le Passage et y trouver des traces (Priority: P1)

Une membre ouvre le Passage. Elle voit son avatar devant sa porte, au début d'une scène qui défile horizontalement. En avançant, elle traverse des quartiers de plus en plus éloignés : Tout près, Dans ta ville, Ton département, Ta région. Elle y croise des avatars : la plupart sont assoupis devant leur porte, car leur membre n'est pas connecté. Certaines portes ont des mots déposés, et le décor garde des traces de passage. Elle s'arrête devant un avatar assoupi et lui laisse un mot. Le lendemain, en revenant, elle trouve sa boîte aux lettres avec le drapeau levé : on lui a répondu.

**Why this priority**: c'est le cas nominal mesuré. Si le Passage n'est pas agréable vide, il n'existe pas.

**Independent Test**: avec des membres factices tous hors ligne, une membre traverse les quatre quartiers, laisse un mot à un assoupi, puis l'assoupi répond. Au retour de la membre, la boîte signale la réponse et la conversation est lisible.

**Acceptance Scenarios**:

1. **Given** des membres actifs sur 30 jours, tous hors ligne, **When** une membre ouvre le Passage, **Then** elle voit leurs avatars assoupis, répartis par quartier selon la tranche de distance, sans aucune distance chiffrée ni compteur.
2. **Given** un avatar assoupi, **When** la membre s'en approche, **Then** le geste « Laisser un mot à <pseudo> » apparaît, et le mot envoyé se dépose devant la porte.
3. **Given** un mot reçu pendant son absence, **When** le membre ouvre le Passage, **Then** sa boîte aux lettres signale qu'un mot l'attend, sans chiffre, et il peut le lire et y répondre.
4. **Given** deux membres dont l'un ne veut pas croiser le genre de l'autre (`searchGenders`), **When** l'un ou l'autre parcourt le Passage, **Then** aucun des deux ne voit l'autre.
5. **Given** un blocage entre deux membres, **When** l'un parcourt le Passage, **Then** l'autre n'y figure pas, et un mot déjà déposé entre eux n'est plus lisible.
6. **Given** une membre qui recharge le Passage, **When** les quartiers se redessinent, **Then** l'ordre des avatars change à l'intérieur de chaque quartier, et rien ne permet de classer deux voisins par distance.
7. **Given** la préférence « mouvement réduit », **When** la membre avance, **Then** la scène passe de plan fixe en plan fixe, sans marche animée.

---

### User Story 2 - Composer son avatar (Priority: P1)

À sa première entrée dans le Passage, un membre reçoit un avatar tiré au hasard. Il peut l'ouvrir dans l'atelier et le composer : corps, âge, peau, cheveux, visage, tenue, couvre-chef, accessoires, façon de se déplacer et pin's décoratifs. L'avatar ne le représente pas forcément. Rien n'y est rangé par genre.

**Why this priority**: sans avatar, pas de Passage. Et c'est le premier geste d'appropriation d'un candidat.

**Independent Test**: un membre sans avatar ouvre le Passage, reçoit un avatar aléatoire, le modifie dans l'atelier, l'enregistre et le retrouve à l'identique sur un autre appareil.

**Acceptance Scenarios**:

1. **Given** un membre sans avatar, **When** il entre dans le Passage, **Then** un avatar lui est attribué au hasard sur toute la gamme, sans pin's.
2. **Given** l'atelier ouvert, **When** le membre parcourt les options, **Then** aucune n'est présentée comme masculine ou féminine, aucun préréglage genré n'existe, et la barbe, le maquillage, la jupe et les cheveux longs sont offerts à tout le monde.
3. **Given** le catalogue d'options, **When** on l'inspecte, **Then** il ne contient ni référence religieuse, ni drapeau d'identité, ni élément détournable (moustache en brosse, brassard, cagoule, uniforme, texte ou logo sur les vêtements).
4. **Given** une configuration d'avatar forgée hors de l'atelier (option inconnue, champ en trop, taille excessive), **When** elle est envoyée, **Then** elle est refusée et l'avatar enregistré ne change pas.
5. **Given** un avatar enregistré, **When** un autre membre le croise, **Then** il le voit tel qu'il a été composé.

---

### User Story 3 - Entrer comme candidat, puis être accueilli (Priority: P1)

Un nouvel inscrit, après avoir confirmé son e-mail, arrive dans le Passage. Une phrase lui explique qu'il commence par se promener : le reste de Libre s'ouvre après un premier passage, validé par l'équipe. En attendant, il a accès au Passage et à son propre profil, qu'il peut remplir. Découvrir, Messages et les profils détaillés des autres lui sont fermés. La modération voit les candidats dans une file, avec les pouces reçus et ses indices habituels, et valide ou non, à la main. À la validation, le candidat reçoit une notification et découvre le site tel qu'on le connaît.

**Why this priority**: c'est le sas voulu par l'opérateur contre les faux profils, et la raison d'être de la livraison.

**Independent Test**: un compte inscrit après la mise en service est refusé sur Découvrir, Messages et les profils détaillés, à l'écran comme par l'API. Il apparaît dans la file de la modération. Validé, il accède à tout. Un compte inscrit avant la mise en service n'a jamais rien perdu.

**Acceptance Scenarios**:

1. **Given** un compte créé plus de 30 jours avant la mise en service, **When** il se connecte, **Then** il garde l'accès complet, sans étape nouvelle. Un compte plus récent devient candidat.
2. **Given** un candidat, **When** il tente d'ouvrir Découvrir, Messages, une conversation ou le profil détaillé d'un membre, par l'interface ou directement par l'API, **Then** l'accès est refusé et il est renvoyé vers le Passage avec une phrase explicative, jamais une erreur sèche.
3. **Given** un candidat, **When** il navigue, **Then** la barre de navigation ne lui propose que le Passage et son profil, et rien ne lui affiche de délai, de rang ou de nombre de pouces.
4. **Given** la file des candidats côté admin, **When** un modérateur l'ouvre, **Then** chaque candidat montre son ancienneté, ses rencontres du Passage (nombre, longueur), les pouces reçus en distinguant ceux de promeneurs éligibles et vérifiés, son niveau de fiabilité et ses indices d'inscription, avec les gestes « Accueillir » et ceux de modération qui existent déjà.
5. **Given** un candidat sans aucun pouce, **When** un modérateur l'accueille, **Then** l'accès complet s'ouvre : le pouce n'est jamais une condition.
6. **Given** un candidat accueilli, **When** l'accueil est enregistré, **Then** il reçoit une notification sans contenu sensible (« Libre s'ouvre à toi »), l'action est journalisée avec son auteur, et le geste ne peut pas s'appliquer deux fois.
7. **Given** un candidat retiré ou banni par la modération, **When** il revient, **Then** les règles de retrait et de bannissement existantes s'appliquent, inchangées.

---

### User Story 4 - Croiser quelqu'un en direct (Priority: P2)

Rarement, deux membres se promènent en même temps. L'un voit alors l'autre éveillé dans le Passage, parfois signalé de loin par « Quelqu'un est là, plus loin → ». Il s'approche, dit bonjour, et l'échange s'affiche en bulles au-dessus des deux têtes. Les échanges des autres promeneurs restent invisibles : leurs mots ne regardent qu'eux.

**Why this priority**: c'est le moment précieux du Passage, mais il est rare. Le Passage doit d'abord fonctionner sans lui (US1).

**Independent Test**: deux navigateurs connectés avec deux comptes compatibles se voient éveillés, s'écrivent en direct et se voient partir. Un troisième compte incompatible ne voit ni l'un ni l'autre. Aucun identifiant de membre ne transite par le canal de présence.

**Acceptance Scenarios**:

1. **Given** deux membres compatibles connectés au Passage, **When** l'un arrive, **Then** l'autre le voit passer d'assoupi à éveillé, sans recharger la page.
2. **Given** deux membres éveillés, **When** l'un écrit, **Then** l'autre voit le message en bulle presque aussitôt, et un tiers ne voit rien de l'échange.
3. **Given** un membre incompatible ou bloqué, **When** il est connecté en même temps, **Then** il ne voit pas les deux autres éveillés, ni ne peut savoir qu'ils sont en ligne.
4. **Given** un membre qui quitte le Passage, **When** il ferme la page, **Then** son avatar redevient assoupi pour les autres.
5. **Given** le canal du direct, **When** on inspecte ce qu'il transporte, **Then** on n'y trouve ni identifiant de membre, ni position : seulement des jetons de visite opaques.

---

### User Story 5 - Donner un pouce après une vraie rencontre (Priority: P2)

Après quelques échanges dans une rencontre du Passage (5 messages par défaut, réglable dans l'admin), chacun voit un geste discret : « Cette rencontre m'a fait du bien ». Le pouce n'existe qu'en positif : sinon, on ne fait rien. Personne d'autre que l'admin ne le voit. Pour un candidat, c'est un signal dans la file de validation. Pour tous, il nourrit un indice de sociabilité que seul l'admin lit.

**Why this priority**: c'est l'autorégulation voulue par l'opérateur, mais l'accueil fonctionne sans elle (US3).

**Independent Test**: dans une rencontre de moins de N messages, le pouce est absent et refusé par l'API. À N messages avec au moins un message de chaque côté, il apparaît. Donné, il est visible dans la fiche admin et jamais côté membre. Un second pouce sur la même rencontre est sans effet.

**Acceptance Scenarios**:

1. **Given** une rencontre de moins de N messages, ou dont un seul membre a écrit, **When** l'un veut donner un pouce, **Then** le geste est absent et l'API le refuse.
2. **Given** une rencontre de N messages ou plus, avec au moins un de chaque côté, **When** un membre donne son pouce, **Then** il est enregistré une seule fois par rencontre et par donneur, et le geste confirme sans rien compter.
3. **Given** un pouce reçu, **When** son destinataire consulte le Passage, son profil ou ses notifications, **Then** rien ne lui indique qu'il a reçu un pouce, ni combien.
4. **Given** deux comptes qui partagent une empreinte d'appareil ou de réseau, **When** l'un donne un pouce à l'autre, **Then** le pouce ne compte pas comme cooptation, et le lien est versé aux signaux de fiabilité.
5. **Given** un promeneur qui a atteint son quota de pouces de cooptation sur la période, **When** il donne un nouveau pouce à un candidat, **Then** le geste reste possible pour lui, mais ce pouce n'est pas compté comme cooptation.
6. **Given** des comptes qui ne se donnent des pouces qu'entre eux (anneau), **When** l'admin consulte leur fiabilité, **Then** l'anneau y apparaît comme un signal.
7. **Given** la fiche admin d'un membre, **When** un modérateur la consulte, **Then** il voit un indice de sociabilité dérivé (rencontres, pouces reçus et donnés), calculé à la lecture et jamais stocké.
8. **Given** le réglage N dans l'admin, **When** l'opérateur le modifie, **Then** la nouvelle valeur s'applique aux rencontres suivantes, et le changement est journalisé.

---

### User Story 6 - Un Passage modéré (Priority: P2)

Dans une rencontre, chacun peut signaler l'autre ou choisir de ne plus le croiser. Les mots bannis de la modération s'appliquent aux messages du Passage. Les derniers échanges sont conservés côté serveur, le temps de la rétention, pour servir de preuve à un signalement. Une phrase dans le panneau de rencontre dit clairement que ces échanges ne sont pas chiffrés comme les Messages et que l'équipe peut les lire en cas de signalement.

**Why this priority**: un espace public sans modération devient une backroom. Mais cette story s'appuie sur des outils qui existent déjà.

**Independent Test**: un message contenant un mot banni est refusé. Un signalement depuis une rencontre arrive dans la file de modération avec les derniers échanges. « Ne plus croiser » retire durablement l'autre du Passage, dans les deux sens. Après la durée de rétention, les échanges sont effacés.

**Acceptance Scenarios**:

1. **Given** un message qui contient un mot banni ou une coordonnée de contact externe, **When** il est envoyé, **Then** il est refusé avec une phrase qui explique pourquoi.
2. **Given** une rencontre, **When** un membre signale l'autre, **Then** le signalement rejoint la file de modération existante, avec les derniers échanges de la rencontre comme contexte.
3. **Given** « Ne plus croiser », **When** un membre l'active, **Then** l'autre disparaît de son Passage et lui-même de celui de l'autre, sans que l'autre en soit informé.
4. **Given** des échanges du Passage plus vieux que la durée de rétention, **When** la purge par le trafic passe, **Then** ils sont effacés, sauf ceux rattachés à un signalement ouvert.
5. **Given** le panneau de rencontre, **When** un membre l'ouvre pour la première fois, **Then** il lit que ces échanges ne sont pas chiffrés de bout en bout, et pourquoi.
6. **Given** un membre qui écrit à la chaîne, **When** il dépasse le plafond d'envoi, **Then** ses messages sont refusés pour un temps, avec une phrase explicative.

---

### User Story 7 - Piloter le Passage (Priority: P3)

L'opérateur peut couper le Passage avec l'interrupteur de fonctionnalités, régler le nombre de messages avant le pouce et le quota de cooptation, et le Passage prend sa place dans la navigation de l'app.

**Why this priority**: c'est de l'outillage d'exploitation, nécessaire à la livraison mais pas au parcours.

**Independent Test**: Passage coupé, la page renvoie vers « en pause », toutes ses routes répondent par le refus standard, et les candidats voient une phrase d'attente au lieu d'un site vide. Réglages modifiés, ils s'appliquent et sont journalisés.

**Acceptance Scenarios**:

1. **Given** le Passage coupé, **When** un membre ou un candidat l'ouvre, **Then** il voit la page « en pause » commune, et chaque route du Passage commence par la garde de fonctionnalité.
2. **Given** le Passage coupé, **When** un candidat se connecte, **Then** il voit une phrase qui lui dit que l'équipe l'accueillera bientôt, et la file de validation reste utilisable côté admin.
3. **Given** l'app connectée, **When** un membre ouvre la navigation, **Then** le Passage y figure selon la place décidée (voir FR-040).

---

### Edge Cases

- **Le Passage est vide** (aucun membre compatible dans tous les quartiers) : la scène reste vivante (décor, heure du ciel, traces), et une phrase invite à laisser un mot plus tard. Jamais d'écran d'erreur.
- **Un membre change sa position** : il change de quartier pour les autres à leur prochaine visite. Aucune trace de son ancien quartier ne subsiste.
- **Un membre sans position déclarée** : il apparaît dans un quartier « Plus loin » au-delà de Ta région, ou dans aucun. Il n'est jamais placé « Tout près » par défaut.
- **Un membre change `searchGenders`** : les croisements qui ne sont plus réciproques disparaissent. Les mots déjà échangés restent lisibles pour celui qui les a écrits, mais plus pour l'autre.
- **Un candidat écrit des mots à tout le monde** pour récolter des pouces : le plafond d'envoi et l'absence totale de compteur limitent l'intérêt. Le volume de mots envoyés apparaît dans la file admin.
- **Un promeneur monnaye son pouce** (« je te mets un pouce si… ») : le candidat ne sait jamais s'il a reçu un pouce, et le pouce n'est pas une clé, donc la promesse est invérifiable et sans valeur. Le signalement couvre ce comportement.
- **Deux candidats se croisent** : ils peuvent se parler. Leurs pouces mutuels sont enregistrés pour l'indice de sociabilité, mais ne comptent pas comme cooptation.
- **Un membre supprime son compte** : son avatar, ses mots et ses pouces partent avec lui (cascade). Les pouces qu'il a donnés disparaissent aussi des fiches des candidats.
- **Un compte récent redevient candidat à la mise en service** alors qu'il avait déjà des matchs ou des conversations : il les retrouve intacts une fois accueilli. En attendant, une phrase lui explique pourquoi ils lui sont fermés, et ses interlocuteurs ne voient aucun changement de statut. Les messages qu'on lui envoie restent en attente, sans être perdus. S'il avait liké des membres avant, un like en retour est gardé sans créer de match : le match naît à son accueil, si aucun blocage, retrait ou bannissement ne s'y oppose à ce moment-là, et rien ne lui est annoncé pendant qu'il est candidat (décision du 2026-12-07).
- **Le direct est indisponible** (service temps réel en panne ou quota atteint) : le Passage reste utilisable en asynchrone, et tous les avatars paraissent assoupis.
- **Un mot arrive pendant la lecture** : la boîte se met à jour au prochain chargement ou par le direct, jamais par un sondage périodique.

## Requirements *(mandatory)*

### Functional Requirements

**Scène et présence**

- **FR-001**: Le Passage MUST montrer les membres actifs sur les 30 derniers jours, ni bannis, ni retirés, ni masqués, compatibles par réciprocité et non bloqués, dans un sens comme dans l'autre.
- **FR-002**: Chaque membre MUST être placé dans un quartier selon une tranche de distance (Tout près, Dans ta ville, Ton département, Ta région, et éventuellement Plus loin). Aucune distance chiffrée ni coordonnée ne quitte le serveur, et l'ordre à l'intérieur d'un quartier MUST être aléatoire à chaque chargement.
- **FR-003**: La réciprocité MUST suivre la décision existante : chacun doit figurer dans les `searchGenders` de l'autre. Si l'un des deux n'a rien déclaré, la règle MUST trancher dans le sens le plus fermé, comme toute donnée sensible.
- **FR-004**: Un membre hors ligne MUST apparaître assoupi, et un membre présent dans le Passage MUST apparaître éveillé, sans aucun compteur de présence.
- **FR-005**: Le Passage MUST se charger en une seule requête d'entrée (voisins, avatars, quartiers, mots en attente). Il MUST NOT interroger le serveur périodiquement.
- **FR-006**: La présence en direct MUST passer par un canal temps réel où chaque visite est représentée par un jeton opaque, non lié à l'identifiant du membre et renouvelé à chaque visite. La correspondance entre jeton et membre, ainsi que la décision de compatibilité, MUST rester côté serveur.
- **FR-007**: Les positions dans la scène MUST NOT être partagées : un membre éveillé se tient devant sa porte, et seule sa propre marche est animée chez chacun. Aucun événement émis par un navigateur ne circule vers les autres (les *client events* restent coupés, #152). Les messages passent par le serveur, qui les modère puis prévient le destinataire.
- **FR-008**: L'application MUST NOT recevoir d'appel automatique du service temps réel (webhook).

**Avatars**

- **FR-010**: Un avatar MUST être décrit par une configuration compacte d'options énumérées (au plus 256 octets), validée côté serveur par liste blanche. Toute option inconnue, tout champ en trop ou toute taille excessive est refusé.
- **FR-011**: Le rendu de l'avatar MUST se faire dans le navigateur. Aucune image d'avatar n'est générée ni stockée côté serveur.
- **FR-012**: Le catalogue MUST couvrir une large diversité de corps (silhouettes, tailles, trois âges), de peaux (au moins 12 teintes réelles et 2 imaginaires, sans teinte par défaut, plus vitiligo, taches de rousseur et cicatrice), de cheveux (dont crépus, afro, locks, tresses, calvitie, gris et blancs) et de mobilité (à pied, canne, prothèse, fauteuil), ainsi que des tenues, des couvre-chefs neutres, des accessoires et des pin's décoratifs.
- **FR-013**: Aucune option MUST NOT être rangée, nommée ou proposée par genre. Le premier avatar MUST être tiré au hasard sur toute la gamme.
- **FR-014**: Le catalogue MUST NOT contenir de référence religieuse, de drapeau ou symbole d'identité ou d'appartenance, ni d'élément détournable (moustache en brosse, brassard, cagoule ou capuche couvrant le visage, uniforme, texte ou logo sur un vêtement). Un test MUST garder cette liste d'exclusions.
- **FR-015**: Le schéma de configuration MUST être versionné, pour que le catalogue puisse évoluer sans casser les avatars enregistrés.

**Mots et rencontres**

- **FR-020**: Un membre MUST pouvoir laisser un mot à un avatar assoupi et parler en direct à un avatar éveillé. Les deux alimentent la même rencontre entre ces deux membres.
- **FR-021**: Un message du Passage MUST faire au plus 280 caractères. Il est filtré par les mots bannis et par la détection de contact externe existante (mode texte).
- **FR-022**: L'envoi de messages du Passage MUST être plafonné par compte et par IP, avec des plafonds plus stricts pour les candidats.
- **FR-023**: Le retour d'un mot MUST être signalé sur la porte du membre (boîte au drapeau levé) et par un point de notification existant, sans chiffre. La notification push éventuelle MUST suivre la whitelist existante : ni texte, ni pseudo.
- **FR-024**: Les messages du Passage MUST être conservés côté serveur, non chiffrés de bout en bout, pendant la durée fixée dans la source unique de rétention (30 jours par défaut). Ils sont ensuite purgés par le trafic, sauf rattachement à un signalement ouvert.
- **FR-025**: Le panneau de rencontre MUST dire, en phrases complètes, que les échanges du Passage ne sont pas chiffrés de bout en bout et peuvent être lus par l'équipe en cas de signalement. Un test MUST adosser cette promesse au code.
- **FR-026**: « Signaler » MUST alimenter la file de modération existante avec les derniers échanges de la rencontre. « Ne plus croiser » MUST être réciproque, silencieux et durable.
- **FR-027**: Un membre accédant pleinement au site MUST pouvoir, depuis une rencontre avec un autre membre de plein accès, ouvrir son profil détaillé. Un candidat ne le peut pas, et le profil d'un candidat n'est pas consultable en détail par les promeneurs.

**Candidats et accueil**

- **FR-030**: Tout compte créé après la mise en service MUST commencer « candidat ». À la mise en service, la migration MUST marquer « accueilli », une seule fois et en SQL, tout compte créé plus de 30 jours avant cette date. Les autres comptes existants deviennent candidats.
- **FR-031**: Un candidat MUST n'avoir accès qu'au Passage, à son propre profil, à ses paramètres et aux pages légales. Toute autre route membre (Découvrir, Messages, conversations, profils détaillés, likes, La Place, Croisements) MUST le refuser côté serveur, avec un motif lisible par l'interface. La garde MUST se fermer en cas d'erreur.
- **FR-032**: La file admin des candidats MUST présenter pour chacun : ancienneté, volume de rencontres et de mots, pouces reçus (en distinguant éligibles et vérifiés), niveau de fiabilité et indices d'inscription. Elle MUST offrir le geste « Accueillir » à côté des gestes de modération existants.
- **FR-032 bis** (décision du 2026-12-23) : l'application MAY accueillir seule un candidat dont l'e-mail est confirmé depuis au moins 48 h, l'avatar composé, sans signal non tranché, signalement en attente, selfie en attente ou refusé, avertissement, sanction, pays de connexion étranger sans ville à comparer, ni invitation au selfie restée sans suite. Elle MUST NOT refuser un accueil : tout autre compte reste dans la file. Interrupteur admin `accueil_auto`, coupé par défaut et absent de la réponse publique. L'accueil est journalisé sans auteur. Remplace la validation systématique à la main.
- **FR-033**: « Accueillir » MUST être idempotent (écriture conditionnelle), journalisé avec son auteur, et suivi d'une notification sans contenu sensible, envoyée en best-effort après la réponse.
- **FR-034**: Le statut de candidat, les pouces, les quotas et l'indice de sociabilité MUST être privés : jamais dans une réponse lue par autrui, ni dans une charge utile push. Ils sont ajoutés à la garde de non-fuite existante.

**Pouce et sociabilité**

- **FR-035**: Le pouce MUST n'être disponible que dans une rencontre d'au moins N messages (N = 5 par défaut, réglable par l'admin entre 1 et 50), dont au moins un de chaque membre. Il est unique par donneur et par rencontre, positif seulement, et sans retrait visible pour l'autre.
- **FR-036**: Un pouce MUST compter comme cooptation seulement si le donneur est éligible et si le destinataire est candidat. Le donneur est éligible s'il a le plein accès, au moins 14 jours d'ancienneté, aucune sanction en cours, s'il est dans son quota (3 cooptations par période de 7 jours par défaut, réglable) et ne partage aucune empreinte d'appareil avec le destinataire. La connexion à l'inscription n'est pas comparée : sa trace est effacée à 7 jours, avant que le donneur puisse coopter (décision du 2026-12-07).
- **FR-037**: Les pouces entre comptes à empreinte partagée et les pouces en anneau MUST être versés aux signaux de fiabilité de la spec 010, sans sanction automatique.
- **FR-038**: L'indice de sociabilité MUST être dérivé à la lecture (rencontres, pouces reçus et donnés, éligibles ou non), jamais stocké, et lu par l'admin seulement.
- **FR-039**: Aucun écran membre MUST NOT montrer de nombre de pouces, d'indice, de rang ou de délai d'accueil. La garde existante « pas de compteur côté membre » MUST couvrir le Passage.

**Pilotage**

- **FR-040**: Le Passage MUST remplacer La Place (décision du 2026-12-04). L'onglet « La Place » de la barre mobile et de la navigation devient « Le Passage », et la barre garde quatre onglets : Découvrir, Messages, Le Passage, Profil. La page et les routes membres de La Place MUST être retirées : leurs adresses renvoient vers le Passage. Ses contenus (messages, réactions, signalements) sont effacés par la migration du lot (décision du 2026-12-07), et ses tables pourront être supprimées dans un lot ultérieur. Les outils admin de La Place (thèmes, mots bannis) qui servent au Passage sont conservés, les autres retirés.
- **FR-041**: Le Passage MUST avoir son interrupteur dans la liste des fonctionnalités coupables. Toute route API du Passage commence par la garde de fonctionnalité, et la garde de test des routes MUST les couvrir.
- **FR-042**: Les réglages N et le quota MUST être modifiables dans l'admin, validés par bornes et journalisés.
- **FR-043**: Toute animation du Passage et de l'atelier MUST avoir sa variante « mouvement réduit ». Toutes les cibles MUST faire au moins 44 px, avec un focus ring coral. Le Passage MUST être utilisable au clavier (flèches, tabulation vers les avatars proches).
- **FR-044**: La copie MUST être en phrases complètes, en français, sans « IRL » ni formule excluante. Les avatars et le Passage MUST n'utiliser que des tokens nommés : les nouvelles familles de tokens (avatars, scène) sont proposées dans `DESIGN.md` avant le code.

### Key Entities

- **Avatar**: la configuration versionnée d'un membre (options énumérées), une par membre.
- **Rencontre**: le fil entre deux membres dans le Passage, unique par paire. Elle porte l'état de lecture de chacun.
- **Message du Passage**: un mot ou une réplique en direct, rattaché à une rencontre, avec son auteur, sa date et son état de modération. Conservé le temps de la rétention.
- **Pouce**: le geste positif d'un donneur envers l'autre membre d'une rencontre, unique par donneur et par rencontre, marqué « compte comme cooptation » ou non, avec le motif.
- **Statut d'accueil**: candidat ou accueilli, avec la date et l'auteur de l'accueil. Privé.
- **Ne plus croiser**: un retrait réciproque entre deux membres, propre au Passage, distinct du blocage.
- **Réglages du Passage**: N messages avant le pouce, quota de cooptation par période. Journalisés.

## Success Criteria *(mandatory)*

### Measurable Outcomes

- **SC-001**: Un nouvel inscrit est dans le Passage, avec un avatar, moins d'une minute après sa première connexion.
- **SC-002**: Dans une rue entièrement assoupie, un membre peut laisser un mot en moins de trois gestes depuis l'entrée.
- **SC-003**: Aucun candidat ne peut lire une donnée réservée au plein accès. Chaque route fermée est couverte par un test qui échoue si la garde saute.
- **SC-004**: Une visite du Passage sollicite le serveur de l'application au plus 3 fois, hors messages envoyés, et jamais de façon périodique.
- **SC-005**: Aucun identifiant de membre, aucune coordonnée et aucune distance chiffrée ne sont observables dans le canal temps réel ni dans la réponse d'entrée.
- **SC-006**: La modération statue sur un candidat en moins de deux minutes depuis la file, sans ouvrir d'autre écran.
- **SC-007**: 30 jours après la mise en service, on mesure par agrégats la part de candidats accueillis, le délai médian d'accueil, la part des rencontres qui dépassent N messages et le nombre de mots restés sans réponse, à comparer au parcours actuel.
- **SC-008**: Aucune régression pour les membres existants : leurs parcours actuels (Découvrir, Messages, profil) restent identiques, vérifiés sur l'app servie.

## Assumptions

- **Membres existants** (décision du 2026-12-04, prise sur la mesure) : seuls les comptes **confirmés** créés **plus de 30 jours avant la mise en service** sont accueillis automatiquement. Un compte jamais confirmé n'a jamais été membre : il reste candidat (décision du 2026-12-07). Les plus récents deviennent candidats et rejoignent la file, où la modération peut les accueillir d'un geste. C'est voulu contre les faux profils récents, la priorité n°1.
- L'éligibilité d'un promeneur n'exige pas le selfie vérifié, car moins de 5 membres actifs le sont. Un pouce de membre vérifié est seulement mis en valeur dans la file.
- Le profil détaillé, les photos et les intentions restent régis par les décisions existantes (réciprocité miroir, questions en miroir). Le Passage n'expose que l'avatar, le pseudo, une courte phrase de rue facultative et le quartier.
- La phrase de rue est soumise à la même validation que la bio (contact externe, mots bannis), et limitée à 80 caractères.
- La purge des échanges suit la mécanique de rétention existante, déclenchée par le trafic, sans cron.
- Le service temps réel déjà utilisé (offre gratuite) suffit aux volumes mesurés. La découpe en canaux régionaux est hors périmètre.
- La direction de DA des avatars est **Figurine** (personnages ronds façon vinyle, grosse tête, grands yeux), choisie par l'opérateur le 2026-12-04 sur `getlibre/014-avatars`. La scène du Passage reste à valider sur pixels avec ces avatars avant le code d'interface (gate du principe V).
- Livraison : un lot = une PR, conformément au mode « branche tampon par lot » demandé par l'opérateur. Chaque user story garde son issue, et la PR les ferme toutes.
