// @vitest-environment node
/**
 * Le sas du Passage (spec 014, T013) sur un vrai PostgreSQL : les routes
 * fermées, appelées directement avec la session d'un vrai compte candidat,
 * répondent 403 `candidat`. Accueilli, le même compte reçoit 200. Base
 * coupée pendant la garde : 403, la garde se ferme.
 *
 * Seule la session (next-auth) est simulée. Comptes factices `.test`,
 * effacés à la fin.
 */
import { vi, describe, it, expect, beforeAll, afterAll } from 'vitest';

const session: { id: string | null } = { id: null };
vi.mock('next-auth', () => ({
  __esModule: true,
  default: vi.fn(),
  getServerSession: vi.fn(async () => (session.id ? { user: { id: session.id } } : null)),
}));

import { NextRequest } from 'next/server';
import { PrismaPg } from '@prisma/adapter-pg';
import { PrismaClient } from '@/generated/client/client';
import { getDb } from '@/lib/db';
import { URL_NEUTRALISEE } from '../garde-base';

const EMAILS = ['passage-sas-candidat@exemple.test', 'passage-sas-cible@exemple.test'];
let candidat: string;
let cible: string;

async function nettoyer() {
  await getDb().user.deleteMany({ where: { email: { in: EMAILS } } });
}

beforeAll(async () => {
  await nettoyer();
  const db = getDb();
  candidat = (await db.user.create({
    data: { email: EMAILS[0], normalizedEmail: EMAILS[0], displayName: 'Candidat factice', emailVerified: new Date(), profile: { create: {} } },
    select: { id: true },
  })).id;
  cible = (await db.user.create({
    data: { email: EMAILS[1], normalizedEmail: EMAILS[1], displayName: 'Cible factice', emailVerified: new Date(), accueilAt: new Date(), profile: { create: {} } },
    select: { id: true },
  })).id;
  session.id = candidat;
});
afterAll(nettoyer);

const appels = {
  'GET /api/discover': async () => (await import('@/app/api/discover/route')).GET(new NextRequest('http://localhost/api/discover')),
  'GET /api/matches': async () => (await import('@/app/api/matches/route')).GET(),
  'GET /api/users/[id]': async () =>
    (await import('@/app/api/users/[id]/route')).GET(new Request('http://localhost/api/users/x'), { params: Promise.resolve({ id: cible }) }),
};

/** Une écriture : le refus doit couper la route, pas seulement être calculé. */
const aimer = async () =>
  (await import('@/app/api/likes/route')).POST(new Request('http://localhost/api/likes', { method: 'POST', body: JSON.stringify({ likedId: cible }) }));

describe('candidat réel', () => {
  for (const [nom, appel] of Object.entries(appels)) {
    it(`${nom} répond 403 candidat`, async () => {
      const r = await appel();
      expect(r.status).toBe(403);
      await expect(r.json()).resolves.toEqual({ error: 'candidat' });
    });
  }

  it('POST /api/likes répond 403 candidat, et aucun like n’est écrit', async () => {
    const r = await aimer();
    expect(r.status).toBe(403);
    await expect(r.json()).resolves.toEqual({ error: 'candidat' });
    expect(await getDb().like.count({ where: { likerId: candidat } })).toBe(0);
  });
});

describe('base coupée pendant la garde', () => {
  it('GET /api/discover répond 403 candidat : la garde se ferme', async () => {
    const g = globalThis as unknown as { __libre_prisma?: PrismaClient };
    const vraie = g.__libre_prisma;
    const coupee = new PrismaClient({ adapter: new PrismaPg({ connectionString: URL_NEUTRALISEE }) });
    const erreurs = vi.spyOn(console, 'error').mockImplementation(() => {});
    g.__libre_prisma = coupee;
    try {
      const r = await appels['GET /api/discover']();
      expect(r.status).toBe(403);
      await expect(r.json()).resolves.toEqual({ error: 'candidat' });
    } finally {
      g.__libre_prisma = vraie;
      erreurs.mockRestore();
      await coupee.$disconnect().catch(() => {});
    }
  });
});

describe('le même compte, une fois accueilli', () => {
  beforeAll(async () => {
    await getDb().user.update({ where: { id: candidat }, data: { accueilAt: new Date() } });
  });

  for (const [nom, appel] of Object.entries(appels)) {
    it(`${nom} répond 200`, async () => {
      const r = await appel();
      expect(r.status).toBe(200);
    });
  }

  // La suite de la route a ses propres refus (vérification, spec 012) :
  // ici, seul compte que le sas ne réponde plus « candidat ».
  it('POST /api/likes ne répond plus « candidat »', async () => {
    const r = await aimer();
    const corps = await r.json().catch(() => null);
    expect(corps?.error).not.toBe('candidat');
  });
});
