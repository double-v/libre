// @vitest-environment node
/**
 * Deux premiers mots simultanés pour la même paire, sur PostgreSQL réel
 * (spec 014, revue métier V13).
 *
 * La revue craignait que l'`upsert` à `update` vide de `trouverOuCreer`
 * lève P2002 sous concurrence, comme l'avatar de `lireMoi`
 * (`passage-premiere-entree`). Ce test le dément : la clé de paire seule et
 * un `update` vide en font un upsert natif (`INSERT … ON CONFLICT`). Il
 * reste en garde : changer cette forme (un champ dans `update`, une
 * relation dans `create`) le ferait retomber en lecture puis écriture.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { getDb } from '@/lib/db';
import { trouverOuCreer } from '@/lib/passage/rencontres';
import { creerCompte, effacerPrefixe, prefixe } from './aides-hub';

const P = prefixe('premier-mot');
let a = '';
let b = '';

beforeAll(async () => {
  a = await creerCompte(P, { pseudo: 'Aube' });
  b = await creerCompte(P, { pseudo: 'Brise' });
});

afterAll(async () => {
  await effacerPrefixe(P);
});

describe('trouverOuCreer — premier mot', () => {
  it('trente-deux appels simultanés, dans les deux sens, aboutissent tous sur une seule rencontre', async () => {
    const resultats = await Promise.allSettled(Array.from({ length: 32 }, (_, i) => (i % 2 ? trouverOuCreer(a, b) : trouverOuCreer(b, a))));
    const echecs = resultats.filter((r) => r.status === 'rejected');
    expect(echecs.map((e) => String((e as PromiseRejectedResult).reason).slice(0, 120))).toEqual([]);
    const lignes = await getDb().passageRencontre.findMany({ where: { OR: [{ userA: a }, { userB: a }] }, select: { id: true } });
    expect(lignes).toHaveLength(1);
    for (const r of resultats) expect((r as PromiseFulfilledResult<{ id: string }>).value.id).toBe(lignes[0].id);
  });
});
