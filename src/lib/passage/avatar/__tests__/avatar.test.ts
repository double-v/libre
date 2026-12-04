/**
 * Avatars du Passage (spec 014, R7, FR-010, FR-013, P19) : validation stricte
 * par liste blanche, et tirage au hasard sur toute la gamme.
 *
 * La config est un objet d'index courts, zéros omis : `{ v: 1, mo: 2, mq: [0, 3] }`.
 * Le serveur n'accepte rien d'autre : pas de champ inconnu, pas d'index hors
 * de son énumération, pas de chaîne, pas de doublon, 256 octets au plus.
 */
import { describe, it, expect } from 'vitest';
import { CHAMPS, OPTIONS, VERSION_CATALOGUE, MAX_PINS } from '@/lib/passage/avatar/catalogue';
import { validerAvatar, tailleOk, TAILLE_MAX_OCTETS } from '@/lib/passage/avatar/valider';
import { tirerAvatar } from '@/lib/passage/avatar/tirage';

function graine(n: number): () => number {
  return () => {
    n = (n + 0x6d2b79f5) | 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

/** La config la plus lourde possible : chaque champ au dernier index, chaque liste pleine. */
function configMaximale(): Record<string, unknown> {
  const c: Record<string, unknown> = { v: VERSION_CATALOGUE };
  for (const champ of CHAMPS) {
    const n = OPTIONS[champ.liste].length;
    c[champ.cle] = champ.multi ? Array.from({ length: Math.min(n, champ.max) }, (_, i) => n - 1 - i) : n - 1;
  }
  return c;
}

describe('validation stricte', () => {
  it('accepte la config minimale et une config ordinaire', () => {
    expect(validerAvatar({ v: 1 })).toEqual({ v: 1 });
    const c = { v: 1, mo: 2, pe: 13, ch: 6, mq: [0, 3], ac: [1], pn: [0, 4] };
    expect(validerAvatar(c)).toEqual(c);
  });

  it('accepte la config la plus lourde, qui tient dans 256 octets', () => {
    const c = configMaximale();
    expect(new TextEncoder().encode(JSON.stringify(c)).length).toBeLessThanOrEqual(TAILLE_MAX_OCTETS);
    expect(validerAvatar(c)).toEqual(c);
  });

  it('refuse un champ en trop', () => {
    expect(validerAvatar({ v: 1, mo: 1, couleur: 'red' })).toBeNull();
    expect(validerAvatar({ v: 1, __proto__x: 1 })).toBeNull();
    expect(validerAvatar(JSON.parse('{"v":1,"__proto__":{"mo":1}}'))).toBeNull();
  });

  it('refuse une version inconnue ou absente', () => {
    expect(validerAvatar({ v: 2 })).toBeNull();
    expect(validerAvatar({ mo: 1 })).toBeNull();
  });

  it('refuse chaque index hors borne, de chaque champ', () => {
    for (const champ of CHAMPS) {
      const n = OPTIONS[champ.liste].length;
      const hors = champ.multi ? { v: 1, [champ.cle]: [n] } : { v: 1, [champ.cle]: n };
      const negatif = champ.multi ? { v: 1, [champ.cle]: [-1] } : { v: 1, [champ.cle]: -1 };
      expect(validerAvatar(hors), champ.cle).toBeNull();
      expect(validerAvatar(negatif), champ.cle).toBeNull();
    }
  });

  it('refuse une chaîne, un décimal, un booléen ou un objet à la place d’un entier', () => {
    for (const valeur of ['1', 1.5, true, null, { x: 1 }, [1], Number.NaN, Number.POSITIVE_INFINITY]) {
      expect(validerAvatar({ v: 1, mo: valeur }), String(valeur)).toBeNull();
    }
    expect(validerAvatar({ v: 1, mq: ['0'] })).toBeNull();
    expect(validerAvatar({ v: 1, mq: 0 })).toBeNull();
    expect(validerAvatar({ v: '1' })).toBeNull();
  });

  it('refuse les doublons et les listes trop longues', () => {
    expect(validerAvatar({ v: 1, mq: [1, 1] })).toBeNull();
    expect(validerAvatar({ v: 1, pn: Array.from({ length: MAX_PINS + 1 }, (_, i) => i) })).toBeNull();
    expect(validerAvatar({ v: 1, pn: Array.from({ length: MAX_PINS }, (_, i) => i) })).not.toBeNull();
  });

  it('refuse plus de 256 octets', () => {
    const lourd = { v: 1, mq: Array.from({ length: 200 }, (_, i) => i % 4) };
    expect(validerAvatar(lourd)).toBeNull();
    expect(tailleOk({ x: 'a'.repeat(300) })).toBe(false);
    expect(tailleOk({ x: 'a'.repeat(240) })).toBe(true);
    // Un caractère accentué compte pour deux octets : la limite est en octets, pas en caractères.
    expect(tailleOk({ x: 'é'.repeat(125) })).toBe(false);
  });

  it('refuse ce qui n’est pas un objet', () => {
    for (const x of [null, undefined, 1, 'v', [], [{ v: 1 }]]) expect(validerAvatar(x)).toBeNull();
  });

  it('refuse sans planter une valeur que JSON ne sait pas écrire', () => {
    const boucle: Record<string, unknown> = { v: 1 };
    boucle.moi = boucle;
    expect(validerAvatar(boucle)).toBeNull();
    expect(validerAvatar({ v: 1, mo: BigInt(1) })).toBeNull();
  });
});

describe('tirage au hasard', () => {
  const N = 4000;
  const tirages = Array.from({ length: N }, ((alea) => () => tirerAvatar(alea))(graine(42)));

  it('chaque tirage passe la validation stricte', () => {
    for (const t of tirages) expect(validerAvatar(t)).toEqual(t);
  });

  it('ne met jamais de pin’s', () => {
    for (const t of tirages) expect(t.pn ?? []).toEqual([]);
  });

  it('couvre toute la gamme : chaque option de chaque champ sort au moins une fois (hors pin’s)', () => {
    for (const champ of CHAMPS) {
      if (champ.cle === 'pn') continue;
      const vus = new Set<number>();
      for (const t of tirages) {
        const v = (t as Record<string, unknown>)[champ.cle];
        if (champ.multi) for (const i of (v as number[] | undefined) ?? []) vus.add(i);
        else vus.add((v as number | undefined) ?? 0);
      }
      expect(vus.size, champ.cle).toBe(OPTIONS[champ.liste].length);
    }
  });

  it('écrit la forme compacte : zéros et listes vides omis, version posée', () => {
    for (const t of tirages.slice(0, 200)) {
      expect(t.v).toBe(VERSION_CATALOGUE);
      for (const [k, v] of Object.entries(t)) {
        if (k === 'v') continue;
        expect(v === 0 || (Array.isArray(v) && v.length === 0), k).toBe(false);
      }
    }
  });

  it('sans graine, deux tirages diffèrent (générateur du serveur)', () => {
    const vus = new Set(Array.from({ length: 20 }, () => JSON.stringify(tirerAvatar())));
    expect(vus.size).toBeGreaterThan(1);
  });
});
