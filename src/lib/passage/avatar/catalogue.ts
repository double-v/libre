/**
 * Catalogue des avatars du Passage (spec 014, R7) — direction « Affiche ».
 *
 * Repris du prototype adulte validé (`getlibre/014-avatars-adultes`), après sa
 * passe anti-détournement : aucune coiffe religieuse, aucun drapeau, rien de
 * détournable (FR-014, garde `avatar-catalogue-exclusions.test.ts`). Aucune
 * option n'est rangée, nommée ni proposée par genre (FR-013) : barbe,
 * maquillage, jupe ou cheveux longs sont libres pour tout le monde.
 *
 * **Version 2.** Écarts voulus avec la version 1 (Figurine, jamais publiée ni
 * enregistrée en production, donc sans table de correspondance) :
 * - retiré : les yeux « Grands », un trait de bébé ;
 * - renommés : « Jeunesse » devient « Jeune adulte », « Joues rosies »
 *   devient « Fard à joues » ;
 * - ajoutés : l'allure (`al`), parce que la gestuelle dit la personnalité
 *   quand le visage se tait, l'objet tenu en main (`ob`) et le manteau long.
 *
 * Une config enregistrée ne contient que des index : ils ne prennent leur sens
 * que par l'ordre des listes ci-dessous. On n'insère, ne retire ni ne
 * réordonne jamais rien dans une version publiée ; une évolution passe par une
 * version 3 et sa table de correspondance (FR-015). Le rendu Affiche ne dessine
 * ni les yeux, ni la bouche, ni le maquillage des yeux : ces choix restent dans
 * la config, l'atelier le dit. Le module est partagé client/serveur : aucune
 * dépendance au serveur.
 */

export type Option = { readonly id: string; readonly nom: string };

const L = (paires: readonly (readonly [string, string])[]): readonly Option[] =>
  Object.freeze(paires.map(([id, nom]) => Object.freeze({ id, nom })));

export const VERSION_CATALOGUE = 2;
export const MAX_PINS = 3;

/** 12 teintes réelles, de la plus foncée à la plus claire, puis 2 imaginaires. Aucune par défaut. */
export const NB_PEAU = 14;
export const NB_PEAU_REELLES = 12;

function nomPeau(i: number): string {
  if (i < NB_PEAU_REELLES) return `Teinte de peau ${i + 1} sur 12, de la plus foncée à la plus claire`;
  return i === NB_PEAU_REELLES ? 'Teinte imaginaire menthe' : 'Teinte imaginaire lavande';
}

export const OPTIONS = Object.freeze({
  mo: L([['fine', 'Fine'], ['mediane', 'Médiane'], ['ronde', 'Ronde'], ['forte', 'Forte']]),
  ta: L([['petite', 'Petite'], ['moyenne', 'Moyenne'], ['grande', 'Grande']]),
  ag: L([['jeunesse', 'Jeune adulte'], ['mur', 'Âge mûr'], ['grand', 'Grand âge']]),
  mb: L([['pied', 'À pied'], ['canne', 'Avec une canne'], ['prothese', 'Avec une prothèse de jambe'], ['fauteuil', 'En fauteuil']]),
  pe: L(Array.from({ length: NB_PEAU }, (_, i) => [String(i), nomPeau(i)] as const)),
  ch: L([
    ['ras', 'Rasés'], ['calvitie', 'Calvitie'], ['nu', 'Crâne nu'], ['raides', 'Courts raides'], ['frises', 'Courts frisés'],
    ['crepus', 'Courts crépus'], ['afro', 'Afro'], ['locks', 'Locks'], ['tresses', 'Tresses'], ['nattes', 'Nattes collées'],
    ['carre', 'Carré'], ['longs', 'Longs raides'], ['ondules', 'Longs ondulés'], ['boucles', 'Longues boucles'],
    ['queue', 'Queue-de-cheval'], ['chignon', 'Chignon'], ['banane', 'Banane'], ['crete', 'Crête'],
  ]),
  cc: L([
    ['noir', 'Noir'], ['brun', 'Brun'], ['chatain', 'Châtain'], ['roux', 'Roux'], ['blondfonce', 'Blond foncé'], ['blond', 'Blond'],
    ['gris', 'Gris'], ['blanc', 'Blanc'], ['corail', 'Corail'], ['prune', 'Prune'], ['menthe', 'Menthe'], ['encre', 'Encre'],
  ]),
  ye: L([['points', 'Points'], ['amande', 'Amande'], ['rieurs', 'Rieurs'], ['paisibles', 'Paisibles']]),
  bo: L([['sourire', 'Sourire'], ['calme', 'Calme'], ['rire', 'Rire']]),
  pi: L([
    ['aucune', 'Aucune'], ['moustache', 'Moustache fine'], ['courte', 'Barbe de quelques jours'], ['barbe', 'Barbe'],
    ['longue', 'Longue barbe'], ['bouc', 'Bouc'],
  ]),
  mq: L([['levres', 'Rouge à lèvres'], ['paupieres', 'Fard à paupières'], ['liner', 'Trait d’eye-liner'], ['joues', 'Fard à joues']]),
  mc: L([['corail', 'Corail'], ['prune', 'Prune'], ['rose', 'Rose'], ['brique', 'Brique'], ['nude', 'Nude'], ['or', 'Or']]),
  pd: L([['vitiligo', 'Vitiligo'], ['rousseur', 'Taches de rousseur'], ['cicatrice', 'Cicatrice'], ['grain', 'Grain de beauté']]),
  ha: L([
    ['pull', 'Pull'], ['tshirt', 'T-shirt'], ['chemise', 'Chemise'], ['veste', 'Veste'], ['sweat', 'Sweat à capuche'],
    ['tunique', 'Tunique'], ['robe', 'Robe'], ['salopette', 'Salopette'], ['manteau', 'Manteau long'],
  ]),
  ba: L([['pantalon', 'Pantalon'], ['short', 'Short'], ['jupe', 'Jupe'], ['jupelongue', 'Jupe longue']]),
  tx: L([
    ['corail', 'Corail'], ['abricot', 'Abricot'], ['miel', 'Miel'], ['rose', 'Rose poudré'], ['sauge', 'Sauge'], ['canard', 'Bleu canard'],
    ['prune', 'Prune'], ['nuit', 'Nuit'], ['creme', 'Crème'], ['olive', 'Olive'], ['brique', 'Brique'], ['jean', 'Jean'], ['anthracite', 'Anthracite'],
  ]),
  mf: L([['uni', 'Uni'], ['rayures', 'Rayures'], ['pois', 'Pois']]),
  co: L([['aucune', 'Aucun'], ['bonnet', 'Bonnet'], ['casquette', 'Casquette'], ['beret', 'Béret'], ['bob', 'Bob'], ['bandeau', 'Bandeau']]),
  lu: L([['aucune', 'Aucune'], ['rondes', 'Rondes'], ['rect', 'Rectangulaires'], ['soleil', 'De soleil']]),
  ac: L([
    ['auditif', 'Appareil auditif'], ['echarpe', 'Écharpe'], ['sacoche', 'Sacoche'], ['collier', 'Collier'], ['boucles', 'Boucles d’oreilles'],
  ]),
  pn: L([
    ['coeur', 'Cœur'], ['etoile', 'Étoile'], ['fleur', 'Fleur'], ['soleil', 'Soleil'], ['feuille', 'Feuille'], ['lune', 'Lune'],
    ['note', 'Note de musique'],
  ]),
  al: L([
    ['libre', 'Bras le long du corps'], ['poches', 'Mains dans les poches'], ['croises', 'Bras croisés'],
    ['hanche', 'Main sur la hanche'], ['dos', 'Mains dans le dos'],
  ]),
  ob: L([['aucun', 'Rien'], ['livre', 'Un livre'], ['tasse', 'Une tasse'], ['fleurs', 'Des fleurs'], ['parapluie', 'Un parapluie']]),
} as const);

export type NomListe = keyof typeof OPTIONS;

export type Champ = {
  /** Clé courte du format d'échange. */
  readonly cle: string;
  /** Libellé du groupe dans l'atelier (onglets de T040). */
  readonly groupe: string;
  /** Liste d'options dont les index sont tirés. */
  readonly liste: NomListe;
  /** Plusieurs choix possibles : une liste d'index sans doublon. */
  readonly multi?: true;
  /** Nombre d'index au plus (1 pour un choix unique). */
  readonly max: number;
};

/**
 * Les champs, dans l'ordre du format d'échange : **ne jamais réordonner**
 * (compatibilité avec les configs enregistrées et le prototype).
 */
export const CHAMPS: readonly Champ[] = Object.freeze([
  { cle: 'mo', groupe: 'Silhouette', liste: 'mo', max: 1 },
  { cle: 'ta', groupe: 'Taille', liste: 'ta', max: 1 },
  { cle: 'ag', groupe: 'Âge', liste: 'ag', max: 1 },
  { cle: 'mb', groupe: 'Façon de se déplacer', liste: 'mb', max: 1 },
  { cle: 'pe', groupe: 'Teinte de peau', liste: 'pe', max: 1 },
  { cle: 'ch', groupe: 'Coiffure, texture et longueur', liste: 'ch', max: 1 },
  { cle: 'cc', groupe: 'Couleur des cheveux', liste: 'cc', max: 1 },
  { cle: 'ye', groupe: 'Yeux', liste: 'ye', max: 1 },
  { cle: 'bo', groupe: 'Bouche', liste: 'bo', max: 1 },
  { cle: 'pi', groupe: 'Pilosité du visage', liste: 'pi', max: 1 },
  { cle: 'mq', groupe: 'Maquillage', liste: 'mq', multi: true, max: 4 },
  { cle: 'mc', groupe: 'Couleur du maquillage', liste: 'mc', max: 1 },
  { cle: 'pd', groupe: 'Particularités de la peau', liste: 'pd', multi: true, max: 4 },
  { cle: 'ha', groupe: 'Haut', liste: 'ha', max: 1 },
  { cle: 'ba', groupe: 'Bas', liste: 'ba', max: 1 },
  { cle: 'c1', groupe: 'Couleur du haut', liste: 'tx', max: 1 },
  { cle: 'c2', groupe: 'Couleur du bas', liste: 'tx', max: 1 },
  { cle: 'c3', groupe: 'Couleur des accessoires', liste: 'tx', max: 1 },
  { cle: 'mf', groupe: 'Motif du haut', liste: 'mf', max: 1 },
  { cle: 'co', groupe: 'Couvre-chef', liste: 'co', max: 1 },
  { cle: 'lu', groupe: 'Lunettes', liste: 'lu', max: 1 },
  { cle: 'ac', groupe: 'Accessoires', liste: 'ac', multi: true, max: 5 },
  { cle: 'pn', groupe: 'Pin’s', liste: 'pn', multi: true, max: MAX_PINS },
  { cle: 'al', groupe: 'Allure', liste: 'al', max: 1 },
  { cle: 'ob', groupe: 'Dans la main', liste: 'ob', max: 1 },
] satisfies Champ[]);

/**
 * Config d'avatar au format d'échange : des index seulement, zéros et listes
 * vides omis. Le rendu (T039) ne lit que ces index, jamais une chaîne venue
 * du client (P19).
 */
export type AvatarConfig = { v: typeof VERSION_CATALOGUE } & { [cle: string]: number | number[] | undefined };
