/**
 * Catalogue d'avatars du Passage (spec 014, FR-013, FR-014, P18) : garde des
 * exclusions.
 *
 * Aucun libellé, identifiant ou nom de groupe du catalogue ne doit évoquer
 * une référence religieuse, un drapeau ou un symbole d'identité ou
 * d'appartenance, ni un élément détournable (moustache en brosse, brassard,
 * cagoule ou capuche qui couvre le visage, uniforme, texte ou logo sur un
 * vêtement). Aucune option n'est nommée par genre. La comparaison se fait
 * sans accents ni casse, par mots entiers ou expressions.
 *
 * Le dernier bloc prouve que la garde mord, sur un catalogue factice.
 */
import { describe, it, expect } from 'vitest';
import { CHAMPS, OPTIONS } from '@/lib/passage/avatar/catalogue';

const EXCLUSIONS = [
  // Religion
  'kippa', 'kipa', 'turban', 'foulard', 'voile', 'hijab', 'niqab', 'burqa', 'burka', 'tchador', 'keffieh',
  'croix', 'crucifix', 'chapelet', 'kirpan', 'soutane', 'cornette', 'mitre', 'bindi', 'tilak', 'etoile de david',
  'croissant', 'main de fatma', 'hamsa', 'menorah', 'om', 'religieux', 'religieuse', 'sacre',
  // Drapeaux, symboles d'identité ou d'appartenance
  'drapeau', 'arc en ciel', 'rainbow', 'pride', 'fierte', 'svastika', 'swastika', 'runes', 'nazi', 'kkk',
  'ecusson', 'insigne', 'blason', 'embleme', 'parti', 'equipe', 'supporter', 'nation', 'patrie', 'cocarde',
  // Détournables
  'brosse', 'brassard', 'cagoule', 'passe montagne', 'capuche rabattue', 'capuche sur le visage', 'visage couvert',
  'masque', 'uniforme', 'treillis', 'militaire', 'police', 'rangers', 'texte', 'logo', 'slogan', 'inscription', 'lettres',
];

const GENRE = [
  'homme', 'hommes', 'femme', 'femmes', 'masculin', 'masculine', 'feminin', 'feminine', 'fille', 'filles',
  'garcon', 'garcons', 'mec', 'nana', 'monsieur', 'madame', 'mademoiselle', 'dame', 'gars', 'viril', 'virile',
  'unisexe', 'pour elle', 'pour lui', 'male', 'female', 'man', 'woman',
];

function normaliser(s: string): string {
  return ` ${s.normalize('NFD').replace(/\p{M}/gu, '').toLowerCase().replace(/[^a-z0-9]+/g, ' ').trim()} `;
}

/** Les termes de `liste` trouvés, en mots entiers, dans `textes`. */
function trouves(textes: readonly string[], liste: readonly string[]): string[] {
  const out: string[] = [];
  for (const t of textes) {
    const n = normaliser(t);
    for (const terme of liste) if (n.includes(normaliser(terme))) out.push(`${terme} ← « ${t} »`);
  }
  return out;
}

function textesDuCatalogue(): string[] {
  const textes: string[] = [];
  for (const champ of CHAMPS) textes.push(champ.groupe, champ.cle);
  for (const [cle, liste] of Object.entries(OPTIONS)) {
    textes.push(cle);
    for (const o of liste) textes.push(o.id, o.nom);
  }
  return textes;
}

describe('catalogue d’avatars : exclusions de FR-014', () => {
  it('le catalogue n’est pas vide (la garde ne passe pas à vide)', () => {
    expect(CHAMPS.length).toBeGreaterThanOrEqual(20);
    expect(textesDuCatalogue().length).toBeGreaterThan(150);
  });

  it('aucune référence religieuse, aucun drapeau ni symbole, rien de détournable', () => {
    expect(trouves(textesDuCatalogue(), EXCLUSIONS)).toEqual([]);
  });

  it('aucune option ni aucun groupe nommé par genre (FR-013)', () => {
    expect(trouves(textesDuCatalogue(), GENRE)).toEqual([]);
  });
});

describe('la garde mord (catalogue factice)', () => {
  it.each([
    ['Kippa', 'kippa'], ['Turban noué', 'turban'], ['Foulard sur la tête', 'foulard'], ['Petit drapeau', 'drapeau'],
    ['Moustache en brosse', 'brosse'], ['Brassard', 'brassard'], ['Cagoule', 'cagoule'], ['Croix dorée', 'croix'],
    ['Pin’s arc-en-ciel', 'arc en ciel'], ['T-shirt à logo', 'logo'], ['Uniforme', 'uniforme'], ['Étoile de David', 'etoile de david'],
  ])('« %s » est refusé', (libelle, terme) => {
    expect(trouves([libelle], EXCLUSIONS).map((x) => x.split(' ←')[0])).toContain(terme);
  });

  it.each(['Coupe homme', 'Robe pour femme', 'Pull masculin', 'Boucles (féminin)', 'Barbe de mec'])('« %s » est refusé', (libelle) => {
    expect(trouves([libelle], GENRE)).not.toEqual([]);
  });

  it('les mots entiers seulement : « Pull », « Bob », « Sweat à capuche » passent', () => {
    expect(trouves(['Pull', 'Bob', 'Sweat à capuche', 'Pommettes', 'Combinaison'], [...EXCLUSIONS, ...GENRE])).toEqual([]);
  });
});
