// @vitest-environment node
/**
 * Jeton de présence du Passage (spec 014, R6, securite.md P13/P14, T048).
 *
 * Le canal `presence-passage` ne transporte que ce jeton : quiconque y est
 * abonné le lit. Il doit donc être opaque (l'identifiant n'y figure sous
 * aucune forme), non reliable d'une visite à l'autre (deux jetons du même
 * membre ne se ressemblent pas), infalsifiable (un octet changé, une autre
 * clé : refusé) et périssable (2 h). Les secrets sont factices, posés par le
 * test : le `.env` de la machine n'est jamais lu ici.
 */
import { describe, it, expect, beforeEach, afterEach, vi } from 'vitest';
import { DUREE_JETON_MS, emettreJeton, lireJeton } from '../jeton';

const SECRET = 'secret-factice-de-test-passage-jeton';
const AUTRE_SECRET = 'un-autre-secret-factice-de-test';
const MOI = '0f8e7d6c-5b4a-4392-8170-6f5e4d3c2b1a';
const T0 = Date.UTC(2026, 11, 5, 12, 0, 0);

const BASE64URL = 'ABCDEFGHIJKLMNOPQRSTUVWXYZabcdefghijklmnopqrstuvwxyz0123456789-_';

beforeEach(() => vi.stubEnv('NEXTAUTH_SECRET', SECRET));
afterEach(() => vi.unstubAllEnvs());

function jeton(id = MOI, t = T0): string {
  const j = emettreJeton(id, t);
  if (!j) throw new Error('jeton non émis');
  return j;
}

describe('aller-retour', () => {
  it('un jeton émis se relit en l’identifiant du membre', () => {
    expect(lireJeton(jeton(), T0)).toBe(MOI);
    expect(lireJeton(jeton(), T0 + DUREE_JETON_MS - 1)).toBe(MOI);
  });

  it('la durée de vie est de deux heures', () => {
    expect(DUREE_JETON_MS).toBe(2 * 60 * 60 * 1000);
  });

  it('le jeton tient dans un user_id Pusher (128 caractères au plus) et ne contient que du base64url', () => {
    const j = jeton();
    expect(j.length).toBeLessThanOrEqual(128);
    expect(j).toMatch(/^[A-Za-z0-9_-]+$/);
  });
});

describe('opaque et non reliable', () => {
  it('deux jetons du même membre, au même instant, diffèrent (cent tirages)', () => {
    const tirages = new Set(Array.from({ length: 100 }, () => jeton()));
    expect(tirages.size).toBe(100);
  });

  it('deux jetons du même membre ne partagent aucun bloc de 6 caractères', () => {
    const a = jeton();
    const b = jeton();
    for (let i = 0; i + 6 <= a.length; i++) expect(b).not.toContain(a.slice(i, i + 6));
  });

  it('l’identifiant n’y figure sous aucune forme', () => {
    const j = jeton();
    const hex = MOI.replace(/-/g, '');
    const octets = Buffer.from(hex, 'hex');
    expect(j).not.toContain(MOI);
    expect(j.toLowerCase()).not.toContain(hex);
    expect(j).not.toContain(octets.toString('base64url').slice(0, 12));
    expect(j).not.toContain(Buffer.from(MOI).toString('base64url').slice(0, 12));
    const brut = Buffer.from(j, 'base64url');
    expect(brut.includes(octets)).toBe(false);
    expect(brut.includes(Buffer.from(MOI))).toBe(false);
    expect(brut.includes(Buffer.from(hex))).toBe(false);
  });
});

describe('infalsifiable', () => {
  it('chaque octet altéré fait refuser le jeton', () => {
    const brut = Buffer.from(jeton(), 'base64url');
    for (let i = 0; i < brut.length; i++) {
      const altere = Buffer.from(brut);
      altere[i] ^= 0x01;
      expect(lireJeton(altere.toString('base64url'), T0), `octet ${i}`).toBeNull();
    }
  });

  it('chaque caractère remplacé fait refuser le jeton, y compris le dernier (bits de bourrage)', () => {
    const j = jeton();
    for (let i = 0; i < j.length; i++) {
      for (const c of BASE64URL) {
        if (c === j[i]) continue;
        const altere = j.slice(0, i) + c + j.slice(i + 1);
        expect(lireJeton(altere, T0), `caractère ${i} → ${c}`).toBeNull();
      }
    }
  });

  it('un jeton tronqué ou rallongé est refusé', () => {
    const j = jeton();
    expect(lireJeton(j.slice(0, -1), T0)).toBeNull();
    expect(lireJeton(j.slice(1), T0)).toBeNull();
    expect(lireJeton(`${j}A`, T0)).toBeNull();
    expect(lireJeton(`${j}=`, T0)).toBeNull();
  });

  it('un jeton signé par une autre clé est refusé, dans les deux sens', () => {
    const j = jeton();
    vi.stubEnv('NEXTAUTH_SECRET', AUTRE_SECRET);
    expect(lireJeton(j, T0)).toBeNull();
    const k = jeton();
    vi.stubEnv('NEXTAUTH_SECRET', SECRET);
    expect(lireJeton(k, T0)).toBeNull();
  });

  it('sans secret, rien n’est émis et rien n’est lu (fermé par défaut)', () => {
    const j = jeton();
    vi.stubEnv('NEXTAUTH_SECRET', '');
    expect(emettreJeton(MOI, T0)).toBeNull();
    expect(lireJeton(j, T0)).toBeNull();
  });

  it.each([
    ['vide', ''],
    ['un caractère', 'A'],
    ['hors alphabet', '!!!!'],
    ['base64 classique', 'ab+/cd=='],
    ['très long', 'A'.repeat(10_000)],
    ['l’identifiant en clair', MOI],
    ['l’identifiant en base64url', Buffer.from(MOI).toString('base64url')],
  ])('une entrée hostile (%s) est refusée sans lever', (_nom, entree) => {
    expect(() => lireJeton(entree, T0)).not.toThrow();
    expect(lireJeton(entree, T0)).toBeNull();
  });

  it('un identifiant qui n’est pas un uuid n’est pas emballé', () => {
    expect(emettreJeton('pas-un-uuid', T0)).toBeNull();
    expect(emettreJeton('', T0)).toBeNull();
  });
});

describe('périssable', () => {
  it('expiré à deux heures pile, et rejoué ensuite : refusé', () => {
    const j = jeton();
    expect(lireJeton(j, T0 + DUREE_JETON_MS)).toBeNull();
    expect(lireJeton(j, T0 + DUREE_JETON_MS + 1)).toBeNull();
    expect(lireJeton(j, T0 + 24 * DUREE_JETON_MS)).toBeNull();
  });

  it('un jeton qui expirerait au-delà de deux heures (horloge du futur) est refusé', () => {
    const futur = jeton(MOI, T0 + 3 * 60 * 60 * 1000);
    expect(lireJeton(futur, T0)).toBeNull();
  });
});
