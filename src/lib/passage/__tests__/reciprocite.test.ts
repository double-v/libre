/**
 * Réciprocité du Passage (spec 014, R4, FR-003) : table de vérité.
 *
 * Deux membres se croisent si chacun figure dans ce que l'autre cherche,
 * s'il n'y a de blocage ni d'écart dans aucun sens, et jamais avec soi-même.
 * `searchGenders` vide = « tout le monde ». `genderIdentity` vide : on ne
 * figure que chez qui cherche tout le monde (sens fermé).
 */
import { describe, it, expect } from 'vitest';
import { seCroisent, clePaire, type Croiseur, type Liens } from '@/lib/passage/reciprocite';

const AUCUN_LIEN: Liens = { blocages: new Set(), ecarts: new Set() };
const m = (id: string, genderIdentity: string, searchGenders: string[]): Croiseur => ({ id, genderIdentity, searchGenders });

describe('table de vérité du genre', () => {
  // [identité A, cherche A, identité B, cherche B, attendu]
  const cas: [string, string[], string, string[], boolean][] = [
    // Les deux cherchent tout le monde.
    ['femme', [], 'homme', [], true],
    ['', [], '', [], true],
    // Recherche ciblée, satisfaite des deux côtés.
    ['femme', ['homme'], 'homme', ['femme'], true],
    ['femme', ['femme'], 'femme', ['femme'], true],
    ['non-binaire', ['femme', 'non-binaire'], 'femme', ['non-binaire'], true],
    // Asymétrie : un seul côté satisfait.
    ['femme', ['homme'], 'homme', ['homme'], false],
    ['femme', [], 'homme', ['homme'], false],
    ['femme', ['homme'], 'homme', [], true],
    ['femme', ['femme'], 'homme', [], false],
    // Identité non déclarée : seulement chez qui cherche tout le monde.
    ['', [], 'homme', [], true],
    ['', [], 'homme', ['femme'], false],
    ['', ['homme'], 'homme', [], true],
    ['', ['homme'], 'homme', ['homme'], false],
    // Une recherche qui contient la valeur vide ne voit pas pour autant l'identité vide.
    ['', [], 'homme', [''], false],
    ['femme', [], 'homme', [''], false],
  ];

  for (const [ia, sa, ib, sb, attendu] of cas) {
    it(`A(${ia || '∅'} cherche ${JSON.stringify(sa)}) × B(${ib || '∅'} cherche ${JSON.stringify(sb)}) → ${attendu}`, () => {
      expect(seCroisent(m('a', ia, sa), m('b', ib, sb), AUCUN_LIEN)).toBe(attendu);
    });
  }
});

describe('propriétés sur toute la grille', () => {
  const identites = ['', 'femme', 'homme', 'non-binaire'];
  const recherches = [[], ['femme'], ['homme'], ['femme', 'homme'], ['non-binaire', 'femme']];
  const membres = identites.flatMap((i) => recherches.map((r) => [i, r] as const));

  it('la relation est symétrique', () => {
    for (const [ia, sa] of membres) {
      for (const [ib, sb] of membres) {
        expect(seCroisent(m('a', ia, sa), m('b', ib, sb), AUCUN_LIEN)).toBe(seCroisent(m('b', ib, sb), m('a', ia, sa), AUCUN_LIEN));
      }
    }
  });

  it('une identité non déclarée n’apparaît jamais chez qui cherche précisément', () => {
    for (const [, sa] of membres) {
      for (const [ib, sb] of membres) {
        if (sb.length > 0) expect(seCroisent(m('a', '', sa), m('b', ib, sb), AUCUN_LIEN)).toBe(false);
      }
    }
  });

  it('chacun doit figurer dans la recherche de l’autre', () => {
    for (const [ia, sa] of membres) {
      for (const [ib, sb] of membres) {
        const r = seCroisent(m('a', ia, sa), m('b', ib, sb), AUCUN_LIEN);
        if (r && sa.length > 0) expect(sa).toContain(ib);
        if (r && sb.length > 0) expect(sb).toContain(ia);
      }
    }
  });

  it('des valeurs absentes (null, undefined) valent « rien déclaré », sans planter', () => {
    const vide = { id: 'a', genderIdentity: null, searchGenders: null };
    expect(seCroisent(vide, { id: 'b', genderIdentity: undefined, searchGenders: undefined }, AUCUN_LIEN)).toBe(true);
    expect(seCroisent(vide, m('b', 'homme', ['femme']), AUCUN_LIEN)).toBe(false);
  });
});

describe('blocages et écarts', () => {
  const a = m('a', 'femme', []);
  const b = m('b', 'homme', []);

  it('sans lien, ils se croisent', () => {
    expect(seCroisent(a, b, AUCUN_LIEN)).toBe(true);
  });

  it.each([
    ['blocage A→B', { blocages: new Set([clePaire('a', 'b')]), ecarts: new Set<string>() }],
    ['blocage B→A', { blocages: new Set([clePaire('b', 'a')]), ecarts: new Set<string>() }],
    ['écart A→B', { blocages: new Set<string>(), ecarts: new Set([clePaire('a', 'b')]) }],
    ['écart B→A', { blocages: new Set<string>(), ecarts: new Set([clePaire('b', 'a')]) }],
  ])('%s les sépare, vu de chaque côté', (_nom, liens) => {
    expect(seCroisent(a, b, liens)).toBe(false);
    expect(seCroisent(b, a, liens)).toBe(false);
  });

  it('un lien avec un tiers ne les sépare pas', () => {
    const liens = { blocages: new Set([clePaire('a', 'c'), clePaire('c', 'b')]), ecarts: new Set([clePaire('b', 'c')]) };
    expect(seCroisent(a, b, liens)).toBe(true);
  });

  it('la clé de paire est orientée et sans collision', () => {
    expect(clePaire('a', 'b')).not.toBe(clePaire('b', 'a'));
    expect(clePaire('a:b', 'c')).not.toBe(clePaire('a', 'b:c'));
  });
});

describe('soi-même', () => {
  it('on ne se croise jamais soi-même', () => {
    const a = m('a', 'femme', []);
    expect(seCroisent(a, { ...a }, AUCUN_LIEN)).toBe(false);
  });
});
