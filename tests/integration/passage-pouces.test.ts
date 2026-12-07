// @vitest-environment node
/**
 * Le pouce du Passage sur un vrai PostgreSQL (spec 014, US5, R9, contrat
 * `POST /api/passage/pouces`, securite.md P7 à P10, T057).
 *
 * Ce qui se prouve ici : la contrainte unique `[rencontreId, donneurId]`
 * sous deux pouces concurrents (une base simulée ne verrait pas la course),
 * le seuil lu en base, et le fait que la réponse ne dit **jamais** si le
 * pouce a compté comme cooptation. Seules les frontières non contrôlées sont
 * simulées : la session, le push et `after()`, dont les rappels sont rejoués
 * à la main. Comptes factices `.test`, effacés à la fin.
 */
import { vi, describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';

const session: { id: string | null } = { id: null };
const apres: Array<() => unknown> = [];

vi.mock('next-auth', () => ({
  __esModule: true,
  default: vi.fn(),
  getServerSession: vi.fn(async () => (session.id ? { user: { id: session.id } } : null)),
}));
vi.mock('@/lib/push/server', async () => ({
  ...(await vi.importActual<typeof import('@/lib/push/server')>('@/lib/push/server')),
  sendPushToUser: async () => {},
}));
vi.mock('next/server', async () => ({
  ...(await vi.importActual<typeof import('next/server')>('next/server')),
  after: (f: () => unknown) => {
    apres.push(f);
  },
}));

import { NextRequest } from 'next/server';
import { getDb } from '@/lib/db';
import { creerCompte, effacerPrefixe, prefixe } from './aides-hub';

const P = prefixe('pouces');
const JOUR = 86_400_000;
const ANCIEN = new Date(Date.now() - 60 * JOUR);

async function viderApres() {
  const a = apres.splice(0);
  for (const f of a) await f();
}

async function donner(rencontreId: unknown) {
  const { POST } = await import('@/app/api/passage/pouces/route');
  const res = await POST(new NextRequest('http://localhost/api/passage/pouces', {
    method: 'POST',
    headers: { 'content-type': 'application/json' },
    body: JSON.stringify({ rencontreId }),
  }));
  return { status: res.status, corps: await res.text() };
}

let n = 0;
async function compte(c: Parameters<typeof creerCompte>[1] = { pseudo: '' }) {
  n += 1;
  return creerCompte(P, { createdAt: ANCIEN, ...c, pseudo: c.pseudo || `m${n}` });
}

/** Une rencontre entre deux comptes, avec ses compteurs posés directement. */
async function rencontre(a: string, b: string, r: { nb?: number; aEcritA?: boolean; aEcritB?: boolean } = {}) {
  const [userA, userB] = a < b ? [a, b] : [b, a];
  const ligne = await getDb().passageRencontre.create({
    data: { userA, userB, nbMessages: r.nb ?? 6, aEcritA: r.aEcritA ?? true, aEcritB: r.aEcritB ?? true, dernierMessageAt: new Date() },
    select: { id: true },
  });
  return ligne.id;
}

async function pouces(donneurId: string) {
  return getDb().passagePouce.findMany({ where: { donneurId }, select: { receveurId: true, cooptation: true, motif: true } });
}

async function signaux(userId: string, type: string) {
  return getDb().profileSignal.findMany({ where: { userId, type }, select: { force: true } });
}

beforeEach(() => {
  session.id = null;
  apres.length = 0;
});
beforeAll(async () => {
  // Le seuil par défaut (5) : on s'assure qu'aucun réglage d'un autre test ne traîne.
  const { invaliderReglagesPassage } = await import('@/lib/passage/reglages');
  invaliderReglagesPassage();
});
afterAll(async () => {
  await effacerPrefixe(P);
});

describe('POST /api/passage/pouces (T057)', () => {
  it('sous le seuil : 400 trop_tot, rien d’écrit', async () => {
    const moi = await compte();
    const autre = await compte({ pseudo: '', accueilAt: null });
    const id = await rencontre(moi, autre, { nb: 4 });
    session.id = moi;
    const r = await donner(id);
    expect(r.status).toBe(400);
    expect(JSON.parse(r.corps)).toEqual({ error: 'trop_tot' });
    expect(await pouces(moi)).toEqual([]);
  });

  it('un seul côté a écrit : 400 trop_tot, même au-dessus du seuil', async () => {
    const moi = await compte();
    const autre = await compte({ pseudo: '', accueilAt: null });
    const [a] = moi < autre ? [moi] : [autre];
    const id = await rencontre(moi, autre, { nb: 9, aEcritA: a === moi, aEcritB: a !== moi });
    session.id = moi;
    expect((await donner(id)).status).toBe(400);
    expect(await pouces(moi)).toEqual([]);
  });

  it('deux pouces concurrents : un seul enregistré, 409 deja_donne pour l’autre', async () => {
    const moi = await compte();
    const autre = await compte({ pseudo: '', accueilAt: null });
    const id = await rencontre(moi, autre);
    session.id = moi;
    const resultats = await Promise.all([donner(id), donner(id)]);
    expect(resultats.map((r) => r.status).sort()).toEqual([201, 409]);
    expect(JSON.parse(resultats.find((r) => r.status === 409)!.corps)).toEqual({ error: 'deja_donne' });
    expect(await pouces(moi)).toHaveLength(1);
  });

  it('la réponse est identique, que le pouce compte comme cooptation ou non', async () => {
    const moi = await compte();
    const candidat = await compte({ pseudo: '', accueilAt: null });
    const accueilli = await compte();
    session.id = moi;
    const r1 = await donner(await rencontre(moi, candidat));
    const r2 = await donner(await rencontre(moi, accueilli));
    expect(r1).toEqual(r2);
    expect(r1.status).toBe(201);
    expect(JSON.parse(r1.corps)).toEqual({ ok: true });
    const lignes = await pouces(moi);
    expect(lignes.find((p) => p.receveurId === candidat)).toMatchObject({ cooptation: true, motif: null });
    expect(lignes.find((p) => p.receveurId === accueilli)).toMatchObject({ cooptation: false, motif: 'receveur_accueilli' });
  });

  it('donneur candidat : enregistré sans cooptation', async () => {
    const moi = await compte({ pseudo: '', accueilAt: null });
    const autre = await compte({ pseudo: '', accueilAt: null });
    session.id = moi;
    expect((await donner(await rencontre(moi, autre))).status).toBe(201);
    expect(await pouces(moi)).toEqual([{ receveurId: autre, cooptation: false, motif: 'donneur_non_eligible' }]);
  });

  it('quota atteint : la quatrième cooptation de la semaine ne compte pas', async () => {
    const moi = await compte();
    session.id = moi;
    for (let i = 0; i < 3; i++) {
      const c = await compte({ pseudo: '', accueilAt: null });
      expect((await donner(await rencontre(moi, c))).status).toBe(201);
    }
    const quatrieme = await compte({ pseudo: '', accueilAt: null });
    expect((await donner(await rencontre(moi, quatrieme))).status).toBe(201);
    const lignes = await pouces(moi);
    expect(lignes.filter((p) => p.cooptation)).toHaveLength(3);
    expect(lignes.find((p) => p.receveurId === quatrieme)).toMatchObject({ cooptation: false, motif: 'quota' });
  });

  it('même appareil : sans cooptation, signal fort pouce_empreinte au receveur', async () => {
    const appareil = `${P}-appareil`;
    const moi = await compte({ pseudo: '', deviceId: appareil });
    const autre = await compte({ pseudo: '', accueilAt: null, deviceId: appareil });
    session.id = moi;
    expect((await donner(await rencontre(moi, autre))).status).toBe(201);
    expect(await pouces(moi)).toEqual([{ receveurId: autre, cooptation: false, motif: 'empreinte_partagee' }]);
    await viderApres();
    expect(await signaux(autre, 'pouce_empreinte')).toEqual([{ force: 'fort' }]);
  });

  it('la connexion à l’inscription n’entre pas en compte (décision du 2026-12-07)', async () => {
    // La trace d'inscription est purgée à 7 jours et le donneur a 14 jours
    // d'ancienneté au moins : la parade ne pouvait jamais se déclencher (V7).
    // Elle est retirée plutôt que de garder l'IP plus longtemps.
    const moi = await compte();
    const autre = await compte({ pseudo: '', accueilAt: null });
    const ipHash = `${P}-ip`;
    await getDb().signupTrace.createMany({ data: [{ userId: moi, ipHash }, { userId: autre, ipHash }] });
    session.id = moi;
    expect((await donner(await rencontre(moi, autre))).status).toBe(201);
    expect(await pouces(moi)).toEqual([{ receveurId: autre, cooptation: true, motif: null }]);
    await viderApres();
    expect(await signaux(autre, 'pouce_empreinte')).toEqual([]);
  });

  it('un anneau de pouces lève pouces_anneau (faible) chez les deux', async () => {
    const a = await compte();
    const b = await compte();
    const id = await rencontre(a, b);
    session.id = a;
    expect((await donner(id)).status).toBe(201);
    await viderApres();
    expect(await signaux(a, 'pouces_anneau')).toEqual([]);
    session.id = b;
    expect((await donner(id)).status).toBe(201);
    await viderApres();
    expect(await signaux(a, 'pouces_anneau')).toEqual([{ force: 'faible' }]);
    expect(await signaux(b, 'pouces_anneau')).toEqual([{ force: 'faible' }]);
  });

  it('pas membre de la rencontre : 404, rien d’écrit', async () => {
    const a = await compte();
    const b = await compte();
    const intrus = await compte();
    const id = await rencontre(a, b);
    session.id = intrus;
    const r = await donner(id);
    expect(r.status).toBe(404);
    expect(await pouces(intrus)).toEqual([]);
  });

  it('rencontre rompue par un blocage : 404', async () => {
    const moi = await compte();
    const autre = await compte({ pseudo: '', accueilAt: null });
    const id = await rencontre(moi, autre);
    await getDb().block.create({ data: { blockerId: autre, blockedId: moi } });
    session.id = moi;
    expect((await donner(id)).status).toBe(404);
    expect(await pouces(moi)).toEqual([]);
  });

  it('corps invalide : 400 ; sans session : 401', async () => {
    const moi = await compte();
    session.id = moi;
    expect((await donner('pas-un-uuid')).status).toBe(400);
    session.id = null;
    expect((await donner('00000000-0000-4000-8000-000000000000')).status).toBe(401);
  });
});
