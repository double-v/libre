// @vitest-environment node
/**
 * La première entrée au Passage, sur PostgreSQL réel (spec 014).
 *
 * Un compte sans avatar en reçoit un, tiré au hasard, à sa première entrée.
 * Deux entrées simultanées sont le cas courant, pas l'exception : React
 * monte l'effet deux fois en développement, et deux onglets suffisent en
 * production. Les deux doivent aboutir, sur la même ligne. L'E2E du Passage
 * a vu la seconde tomber en 500 (« Le Passage n'a pas pu s'ouvrir »).
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getDb } from '@/lib/db';
import { lireMoi } from '@/lib/passage/voisins';
import { creerCompte, effacerPrefixe, prefixe } from './aides-hub';

const P = prefixe('premiere-entree');
let id = '';

beforeAll(async () => {
  id = await creerCompte(P, { pseudo: 'Neuve' });
});

afterAll(async () => {
  await effacerPrefixe(P);
});

describe('lireMoi — première entrée', () => {
  it('huit entrées simultanées aboutissent toutes, sur un seul avatar', async () => {
    const resultats = await Promise.allSettled(Array.from({ length: 8 }, () => lireMoi(id)));
    const echecs = resultats.filter((r) => r.status === 'rejected');
    expect(echecs.map((e) => String((e as PromiseRejectedResult).reason).slice(0, 120))).toEqual([]);
    const avatars = await getDb().avatar.findMany({ where: { userId: id }, select: { config: true } });
    expect(avatars).toHaveLength(1);
    // Toutes les entrées rendent l'avatar enregistré, pas chacune le sien.
    for (const r of resultats) {
      expect((r as PromiseFulfilledResult<Awaited<ReturnType<typeof lireMoi>>>).value?.avatar).toEqual(avatars[0].config);
    }
  });
});
