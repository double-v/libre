// @vitest-environment node
/**
 * Match différé jusqu'à l'accueil (spec 014, V4, décision du 2026-12-07) sur
 * un vrai PostgreSQL.
 *
 * Un compte redevenu candidat par la migration a pu liker des membres avant.
 * Si l'un d'eux le like en retour, le match n'est **pas** créé : le like est
 * gardé, rien n'est annoncé au candidat (ni Pusher, ni push), et le likeur
 * reçoit la réponse d'un like sans retour. Le match naît à l'accueil, s'il
 * tient encore à ce moment-là : ni blocage, ni retrait, ni bannissement, et
 * l'autre déjà accueilli.
 *
 * Seules les frontières qu'on ne contrôle pas sont simulées : la session,
 * Pusher, l'envoi push et `after()`. Comptes factices `.test`, effacés à la fin.
 */
import { vi, describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';

const session: { id: string | null } = { id: null };
const envois: Array<{ userId: string; kind: unknown }> = [];
const declenchements: Array<{ canal: string; evenement: string }> = [];
const apres: Array<() => unknown> = [];

vi.mock('next-auth', () => ({
  __esModule: true,
  default: vi.fn(),
  getServerSession: vi.fn(async () => (session.id ? { user: { id: session.id } } : null)),
}));
vi.mock('@/lib/push/server', async () => ({
  ...(await vi.importActual<typeof import('@/lib/push/server')>('@/lib/push/server')),
  sendPushToUser: async (userId: string, payload: { kind: unknown }) => {
    envois.push({ userId, kind: payload.kind });
  },
}));
vi.mock('@/lib/pusher', () => ({
  __esModule: true,
  pusher: {
    trigger: async (canal: string, evenement: string) => {
      declenchements.push({ canal, evenement });
    },
  },
  getUserChannel: (id: string) => `private-user-${id}`,
}));
vi.mock('next/server', async () => ({
  ...(await vi.importActual<typeof import('next/server')>('next/server')),
  after: (f: () => unknown) => {
    apres.push(f);
  },
}));

import { NextRequest } from 'next/server';
import { getDb } from '@/lib/db';
import { creerCompte, effacerPrefixe, prefixe, type CompteFactice } from './aides-hub';

const P = prefixe('match-differe');
let admin: string;

async function aimer(likerId: string, likedId: string) {
  const { POST } = await import('@/app/api/likes/route');
  session.id = likerId;
  const res = await POST(new Request('http://localhost/api/likes', { method: 'POST', body: JSON.stringify({ likedId }) }));
  return { status: res.status, corps: await res.json() };
}

async function accueillir(id: string) {
  const { POST } = await import('@/app/api/admin/membres/[id]/accueil/route');
  session.id = admin;
  const res = await POST(
    new NextRequest(`http://localhost/api/admin/membres/${id}/accueil`, {
      method: 'POST',
      headers: { 'content-type': 'application/json', origin: 'http://localhost' },
      body: '{}',
    }),
    { params: Promise.resolve({ id }) },
  );
  return { status: res.status, corps: await res.json() };
}

async function viderApres() {
  const a = apres.splice(0);
  for (const f of a) await f();
}

/** Un like d'avant le sas : écrit en base, comme la migration l'a trouvé. */
async function likeAncien(likerId: string, likedId: string) {
  await getDb().like.create({ data: { likerId, likedId } });
}

async function matchEntre(a: string, b: string) {
  const [userA, userB] = a < b ? [a, b] : [b, a];
  return getDb().match.findUnique({ where: { userA_userB: { userA, userB } }, select: { id: true, conversation: { select: { id: true } } } });
}

let n = 0;
const compte = (c: Omit<CompteFactice, 'pseudo'> = {}) => creerCompte(P, { pseudo: `c${n++}`, ...c });

beforeAll(async () => {
  admin = await creerCompte(P, { pseudo: 'admin', role: 'ADMIN' });
});
beforeEach(() => {
  session.id = null;
  envois.length = 0;
  declenchements.length = 0;
  apres.length = 0;
});
afterAll(async () => {
  session.id = null;
  await effacerPrefixe(P);
});

describe('V4 : un like vers un candidat attend son accueil', () => {
  it('le like réciproque est gardé, sans match ni annonce, puis le match naît à l’accueil', async () => {
    const membre = await compte();
    const candidat = await compte({ accueilAt: null });
    await likeAncien(candidat, membre);

    const like = await aimer(membre, candidat);
    expect(like.status).toBe(201);
    expect(like.corps).toEqual({ liked: true, match: false });
    await viderApres();
    expect(await getDb().like.count({ where: { likerId: membre, likedId: candidat } })).toBe(1);
    expect(await matchEntre(membre, candidat)).toBeNull();
    expect(declenchements).toEqual([]);
    expect(envois.filter((e) => e.kind === 'match')).toEqual([]);

    const accueil = await accueillir(candidat);
    expect(accueil).toEqual({ status: 200, corps: { ok: true, deja: false } });
    const m = await matchEntre(membre, candidat);
    expect(m).not.toBeNull();
    expect(m!.conversation).not.toBeNull();

    // Le membre apprend le match comme un match ordinaire (push sans nom) ; le
    // candidat reçoit l'accueil, qui suffit à lui ouvrir ses messages.
    await viderApres();
    expect(envois).toEqual(expect.arrayContaining([{ userId: candidat, kind: 'accueil' }, { userId: membre, kind: 'match' }]));
    expect(envois.filter((e) => e.userId === candidat && e.kind === 'match')).toEqual([]);
  });

  it('un second accueil ne crée pas de second match', async () => {
    const membre = await compte();
    const candidat = await compte({ accueilAt: null });
    await likeAncien(candidat, membre);
    await likeAncien(membre, candidat);
    await accueillir(candidat);
    expect((await accueillir(candidat)).corps).toEqual({ ok: true, deja: true });
    expect(await getDb().match.count({ where: { OR: [{ userA: candidat }, { userB: candidat }] } })).toBe(1);
  });

  it('un blocage posé entre-temps, dans un sens ou dans l’autre, empêche le match', async () => {
    const membre1 = await compte();
    const membre2 = await compte();
    const candidat = await compte({ accueilAt: null });
    for (const m of [membre1, membre2]) {
      await likeAncien(candidat, m);
      await likeAncien(m, candidat);
    }
    await getDb().block.create({ data: { blockerId: membre1, blockedId: candidat } });
    await getDb().block.create({ data: { blockerId: candidat, blockedId: membre2 } });
    await accueillir(candidat);
    expect(await matchEntre(membre1, candidat)).toBeNull();
    expect(await matchEntre(membre2, candidat)).toBeNull();
    await viderApres();
    expect(envois.filter((e) => e.kind === 'match')).toEqual([]);
  });

  it('un autre en retrait ou banni n’obtient pas de match', async () => {
    const enRetrait = await compte({ retraitAt: new Date() });
    const banni = await compte({ isBanned: true });
    const candidat = await compte({ accueilAt: null });
    for (const m of [enRetrait, banni]) {
      await likeAncien(candidat, m);
      await likeAncien(m, candidat);
    }
    await accueillir(candidat);
    expect(await matchEntre(enRetrait, candidat)).toBeNull();
    expect(await matchEntre(banni, candidat)).toBeNull();
  });

  it('un candidat accueilli alors qu’il est en retrait n’obtient aucun match', async () => {
    const membre = await compte();
    const candidat = await compte({ accueilAt: null, retraitAt: new Date() });
    await likeAncien(candidat, membre);
    await likeAncien(membre, candidat);
    await accueillir(candidat);
    expect(await matchEntre(membre, candidat)).toBeNull();
  });

  it('deux candidats qui s’étaient likés : le match attend le second accueil', async () => {
    const c1 = await compte({ accueilAt: null });
    const c2 = await compte({ accueilAt: null });
    await likeAncien(c1, c2);
    await likeAncien(c2, c1);
    await accueillir(c1);
    expect(await matchEntre(c1, c2)).toBeNull();
    await accueillir(c2);
    expect(await matchEntre(c1, c2)).not.toBeNull();
  });

  it('un like à sens unique ne devient pas un match', async () => {
    const membre = await compte();
    const candidat = await compte({ accueilAt: null });
    await likeAncien(candidat, membre);
    await accueillir(candidat);
    expect(await matchEntre(membre, candidat)).toBeNull();
  });

  it('un match déjà présent (d’avant la migration) n’est pas doublé', async () => {
    const membre = await compte();
    const candidat = await compte({ accueilAt: null });
    await likeAncien(candidat, membre);
    await likeAncien(membre, candidat);
    const [userA, userB] = membre < candidat ? [membre, candidat] : [candidat, membre];
    await getDb().match.create({ data: { userA, userB, conversation: { create: { userA, userB } } } });
    expect((await accueillir(candidat)).status).toBe(200);
    expect(await getDb().match.count({ where: { userA, userB } })).toBe(1);
    await viderApres();
    expect(envois.filter((e) => e.kind === 'match')).toEqual([]);
  });
});
