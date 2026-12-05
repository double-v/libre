/**
 * Garde de non-régression — ce que l'interface a le droit de promettre (#337).
 *
 * Depuis l'escrow (#198), le service détient de quoi déchiffrer les messages.
 * Toute formulation qui affirme le contraire — « de bout en bout », « nous ne
 * pouvons pas les lire », « seuls l'expéditeur et le destinataire » — décrit une
 * garantie qui n'existe plus.
 *
 * La charte est explicite là-dessus (principe III, corollaire acquis en #328) :
 * une promesse affichée doit être adossée à du code. Une phrase qui décrit une
 * garantie inexistante est un **défaut de sécurité**, pas une maladresse de
 * copie. Ce test échoue donc à la CI, avant qu'une telle phrase n'atteigne
 * quiconque.
 *
 * Si l'application redevient un jour réellement zéro-knowledge, c'est ce test
 * qu'on supprime — en connaissance de cause, pas par inadvertance.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync, readdirSync } from 'node:fs';
import path from 'node:path';
import { MENTION_PASSAGE } from '@/lib/passage/mention';
import { regle } from '@/lib/retention/regles';

const SRC = path.resolve(__dirname, '..');

/** Formulations interdites, en minuscules, apostrophes normalisées. */
const PROMESSES_INTERDITES = [
  'bout en bout',
  'end-to-end',
  'ne peut pas les lire',
  'ne peut pas lire vos messages',
  'on ne les lit pas. on ne peut pas',
  "seuls l'expediteur et le destinataire",
  'personne d\'autre ne peut les lire',
];

/**
 * Spec 014, FR-025 : la seule négation permise, dans le seul fichier qui porte
 * la mention du Passage. Elle dit ce qui n'est **pas** garanti ; toute autre
 * occurrence de « bout en bout », y compris dans ce fichier, reste une faute.
 */
const NEGATION_PERMISE = { fichier: path.join('lib', 'passage', 'mention.ts'), phrase: 'ne sont pas chiffres de bout en bout' };

function fichiersSources(dir: string): string[] {
  const out: string[] = [];
  for (const entree of readdirSync(dir, { withFileTypes: true })) {
    const complet = path.join(dir, entree.name);
    if (entree.isDirectory()) {
      if (entree.name === '__tests__' || entree.name === 'generated') continue;
      out.push(...fichiersSources(complet));
    } else if (/\.tsx?$/.test(entree.name)) {
      out.push(complet);
    }
  }
  return out;
}

/**
 * Retire commentaires de bloc et de ligne — même patron que
 * `lobby-confinement.test.ts` (#282). On ne juge que ce qui atteint l'écran :
 * « end-to-end » dans un commentaire décrivant un flux de code n'a rien à voir
 * avec une promesse de confidentialité.
 */
function sansCommentaires(src: string): string {
  return src.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:])\/\/[^\n]*/g, '$1');
}

/** Normalise pour attraper `&apos;`, les apostrophes typographiques et la casse. */
function normalise(src: string): string {
  return src
    .replace(/&apos;|&#39;|’/g, "'")
    .replace(/[éè]/g, 'e')
    .toLowerCase();
}

describe('promesses de chiffrement (#337)', () => {
  it("aucun écran ne promet une confidentialité que le code ne tient pas", () => {
    const fautifs: string[] = [];

    for (const fichier of fichiersSources(SRC)) {
      let contenu = normalise(sansCommentaires(readFileSync(fichier, 'utf8')));
      if (path.relative(SRC, fichier) === NEGATION_PERMISE.fichier) contenu = contenu.replace(NEGATION_PERMISE.phrase, '');
      for (const promesse of PROMESSES_INTERDITES) {
        if (contenu.includes(normalise(promesse))) {
          fautifs.push(`${path.relative(SRC, fichier)} → « ${promesse} »`);
        }
      }
    }

    expect(fautifs).toEqual([]);
  });
});

/**
 * Spec 014, FR-025 : les mots du Passage sont en clair côté serveur. La
 * mention du panneau de rencontre le dit, en phrases complètes, et la durée
 * qu'elle annonce est celle que la purge applique. Aucune autre copie du
 * Passage ne parle de chiffrement : une seule phrase fait foi.
 */
describe('promesse du Passage (spec 014, FR-025)', () => {
  const mention = normalise(MENTION_PASSAGE);

  it('la mention dit que les mots ne sont pas chiffrés de bout en bout', () => {
    expect(mention).toContain('ne sont pas chiffres de bout en bout');
  });

  it('elle dit qu’ils sont lisibles par l’équipe en cas de signalement', () => {
    expect(mention).toContain("l'equipe");
    expect(mention).toMatch(/signale/);
    expect(mention).toContain('en clair');
  });

  it('la durée annoncée est celle de la règle de purge', () => {
    expect(MENTION_PASSAGE).toContain(`${regle('messagesPassage').jours} jours`);
  });

  it('en phrases complètes : majuscule au début, point à la fin de chaque phrase', () => {
    const phrases = MENTION_PASSAGE.split(/(?<=\.)\s+/);
    expect(phrases.length).toBeGreaterThanOrEqual(2);
    for (const p of phrases) expect(p, p).toMatch(/^[A-ZÀ-Ý].*\.$/);
  });

  it('la politique de conservation ne promet rien non plus', () => {
    expect(normalise(regle('messagesPassage').donnees)).not.toMatch(/chiffr/);
  });

  /** Fichiers d'écran du Passage : pages et composants dont le chemin le nomme. */
  function ecransDuPassage(): string[] {
    return ['app', 'components']
      .flatMap((d) => fichiersSources(path.join(SRC, d)))
      .filter((f) => /passage/i.test(path.relative(SRC, f)));
  }

  /** Ce qu'un écran du Passage dit du chiffrement, hors la mention importée. */
  function parleDeChiffrement(source: string): boolean {
    return /chiffr|crypt|e2e|securis/.test(normalise(sansCommentaires(source)).replace(/mention_passage/g, ''));
  }

  it('aucun écran du Passage ne parle de chiffrement en dehors de la mention', () => {
    const fautifs = ecransDuPassage().filter((f) => parleDeChiffrement(readFileSync(f, 'utf8')));
    expect(fautifs.map((f) => path.relative(SRC, f))).toEqual([]);
  });

  it('le détecteur mord : une copie fautive est attrapée, la mention importée passe', () => {
    expect(parleDeChiffrement('<p>Tes mots sont chiffrés.</p>')).toBe(true);
    expect(parleDeChiffrement('<p>Échanges sécurisés.</p>')).toBe(true);
    expect(parleDeChiffrement('<p>{MENTION_PASSAGE}</p>')).toBe(false);
  });
});
