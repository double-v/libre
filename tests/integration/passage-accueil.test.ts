// @vitest-environment node
/**
 * « Accueillir » un candidat (spec 014, US3, T041 ; FR-033, menace P4) sur un
 * vrai PostgreSQL.
 *
 * Ce qui se prouve ici, et nulle part ailleurs : l'écriture conditionnelle
 * `WHERE accueil_at IS NULL`. Un second appel, ou deux modérateurs qui
 * cliquent en même temps, ne doivent laisser qu'**une** ligne de journal et
 * une seule notification. Une base simulée ne verrait pas la course.
 *
 * Seules les frontières qu'on ne contrôle pas sont simulées : la session
 * (next-auth), l'envoi push et `after()`, dont on garde les rappels pour
 * prouver que la notification part **après** la réponse. Comptes factices
 * `.test`, effacés à la fin.
 */
import { vi, describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';

const session: { id: string | null } = { id: null };
const envois: Array<{ userId: string; payload: unknown }> = [];
const apres: Array<() => unknown> = [];

vi.mock('next-auth', () => ({
  __esModule: true,
  default: vi.fn(),
  getServerSession: vi.fn(async () => (session.id ? { user: { id: session.id } } : null)),
}));
vi.mock('@/lib/push/server', async () => ({
  ...(await vi.importActual<typeof import('@/lib/push/server')>('@/lib/push/server')),
  sendPushToUser: async (userId: string, payload: unknown) => {
    envois.push({ userId, payload });
  },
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

const P = prefixe('accueil');
let admin: string;
let admin2: string;
let membre: string;

async function accueillir(id: string, entetes: Record<string, string> = { 'content-type': 'application/json', origin: 'http://localhost' }) {
  const { POST } = await import('@/app/api/admin/membres/[id]/accueil/route');
  const res = await POST(
    new NextRequest(`http://localhost/api/admin/membres/${id}/accueil`, { method: 'POST', headers: entetes, body: '{}' }),
    { params: Promise.resolve({ id }) },
  );
  return { status: res.status, corps: await res.json() };
}

/** Rejoue les rappels `after()` en attente, comme Next.js le fait une fois la réponse partie. */
async function viderApres() {
  const a = apres.splice(0);
  for (const f of a) await f();
}

async function journal(cible: string) {
  return getDb().moderationLog.findMany({ where: { targetUserId: cible, action: 'ACCUEIL' }, select: { adminId: true, reason: true } });
}

async function candidat(pseudo: string) {
  return creerCompte(P, { pseudo, accueilAt: null });
}

beforeAll(async () => {
  admin = await creerCompte(P, { pseudo: 'admin', role: 'ADMIN' });
  admin2 = await creerCompte(P, { pseudo: 'admin2', role: 'ADMIN' });
  membre = await creerCompte(P, { pseudo: 'membre' });
});
beforeEach(() => {
  session.id = admin;
  envois.length = 0;
  apres.length = 0;
});
afterAll(async () => {
  session.id = null;
  await effacerPrefixe(P);
});

describe('POST /api/admin/membres/[id]/accueil (T041)', () => {
  it('accueille : pose accueil_at et accueil_par, puis journalise ACCUEIL', async () => {
    const id = await candidat('cand-simple');
    const avant = Date.now();
    const { status, corps } = await accueillir(id);
    expect(status).toBe(200);
    expect(corps).toEqual({ ok: true, deja: false });
    const u = await getDb().user.findUniqueOrThrow({ where: { id }, select: { accueilAt: true, accueilPar: true } });
    expect(u.accueilAt).not.toBeNull();
    expect(u.accueilAt!.getTime()).toBeGreaterThanOrEqual(avant - 1000);
    expect(u.accueilPar).toBe(admin);
    expect(await journal(id)).toEqual([{ adminId: admin, reason: null }]);
  });

  it('le push « accueil » part après la réponse, sans contenu qui identifie', async () => {
    const id = await candidat('cand-push');
    const { status } = await accueillir(id);
    expect(status).toBe(200);
    // La réponse est rendue : rien n'est encore parti, l'envoi attend `after()`.
    expect(envois).toEqual([]);
    expect(apres.length).toBeGreaterThan(0);
    await viderApres();
    expect(envois).toHaveLength(1);
    expect(envois[0].userId).toBe(id);
    expect(envois[0].payload).toMatchObject({ kind: 'accueil', url: '/discover', title: 'Libre s’ouvre à toi.' });
    const charge = JSON.stringify(envois[0].payload);
    for (const interdit of [id, admin, 'cand-push', P, '@exemple.test', 'accueil_at', 'accueilAt']) {
      expect(charge, `la charge laisse passer « ${interdit} »`).not.toContain(interdit);
    }
  });

  it('un second appel répond deja: true, sans second journal ni second push', async () => {
    const id = await candidat('cand-deux-fois');
    expect((await accueillir(id)).corps).toEqual({ ok: true, deja: false });
    await viderApres();
    const premier = await getDb().user.findUniqueOrThrow({ where: { id }, select: { accueilAt: true, accueilPar: true } });

    session.id = admin2;
    const second = await accueillir(id);
    expect(second.status).toBe(200);
    expect(second.corps).toEqual({ ok: true, deja: true });
    await viderApres();

    const ensuite = await getDb().user.findUniqueOrThrow({ where: { id }, select: { accueilAt: true, accueilPar: true } });
    expect(ensuite).toEqual(premier);
    expect(await journal(id)).toHaveLength(1);
    expect(envois).toHaveLength(1);
  });

  it('P4 : deux accueils concurrents ne laissent qu’un journal et un push', async () => {
    const id = await candidat('cand-course');
    const reponses = await Promise.all([accueillir(id), accueillir(id), accueillir(id)]);
    expect(reponses.map((r) => r.status)).toEqual([200, 200, 200]);
    expect(reponses.filter((r) => r.corps.deja === false)).toHaveLength(1);
    expect(reponses.filter((r) => r.corps.deja === true)).toHaveLength(2);
    await viderApres();
    expect(await journal(id)).toHaveLength(1);
    expect(envois).toHaveLength(1);
  });

  it('un membre ordinaire reçoit 404, et rien ne change', async () => {
    const id = await candidat('cand-par-membre');
    session.id = membre;
    const { status, corps } = await accueillir(id);
    expect(status).toBe(404);
    expect(corps.ok).toBeUndefined();
    session.id = null;
    expect((await accueillir(id)).status).toBe(404);
    const u = await getDb().user.findUniqueOrThrow({ where: { id }, select: { accueilAt: true } });
    expect(u.accueilAt).toBeNull();
    expect(await journal(id)).toEqual([]);
    expect(apres).toEqual([]);
  });

  it('une origine étrangère est refusée (403), comme toute écriture admin', async () => {
    const id = await candidat('cand-origine');
    const { status } = await accueillir(id, { 'content-type': 'application/json', origin: 'https://attaquant.exemple' });
    expect(status).toBe(403);
    expect((await accueillir(id, { origin: 'http://localhost' })).status).toBe(403);
    const u = await getDb().user.findUniqueOrThrow({ where: { id }, select: { accueilAt: true } });
    expect(u.accueilAt).toBeNull();
    expect(await journal(id)).toEqual([]);
  });

  it.each([
    ['inconnu', '3f2b8c1e-1d2a-4c3b-9a8e-7f6d5c4b3a21'],
    ['mal formé', 'pas-un-uuid'],
  ])('un membre %s : 404, rien n’est écrit', async (_n, id) => {
    const { status } = await accueillir(id);
    expect(status).toBe(404);
    expect(apres).toEqual([]);
  });
});
