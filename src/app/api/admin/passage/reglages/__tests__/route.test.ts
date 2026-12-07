// @vitest-environment node
/**
 * Réglages du Passage côté admin (spec 014, US5, R9, contrat
 * `PUT /api/admin/passage/reglages`, T060) : seuil du pouce et quota de
 * cooptation, bornés, journalisés `SET_PASSAGE_REGLAGES`, et pris en compte
 * dès la requête suivante (cache invalidé).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockGetServerSession = vi.fn();
vi.mock('next-auth', () => ({ __esModule: true, default: vi.fn(), getServerSession: mockGetServerSession }));

const fakeDb = {
  user: { findUnique: vi.fn() },
  siteConfig: { findUnique: vi.fn(), upsert: vi.fn() },
  moderationLog: { create: vi.fn() },
};
vi.mock('@/lib/db', () => ({ __esModule: true, getDb: () => fakeDb }));

const { GET, PUT } = await import('@/app/api/admin/passage/reglages/route');
const { lireReglagesPassage, invaliderReglagesPassage } = await import('@/lib/passage/reglages');

const ADMIN = '11111111-1111-4111-8111-111111111111';
const URL_ROUTE = 'http://x/api/admin/passage/reglages';
const put = (body: unknown, entetes: Record<string, string> = { 'Content-Type': 'application/json', origin: 'http://x' }) =>
  PUT(new NextRequest(URL_ROUTE, { method: 'PUT', body: typeof body === 'string' ? body : JSON.stringify(body), headers: entetes }));

let stocke: { passageSeuilPouce: number; passageQuotaCooptation: number } | null;

beforeEach(() => {
  vi.clearAllMocks();
  invaliderReglagesPassage();
  stocke = null;
  mockGetServerSession.mockResolvedValue({ user: { id: ADMIN, email: 'a@x.fr' } });
  fakeDb.user.findUnique.mockResolvedValue({ role: 'ADMIN', isBanned: false });
  fakeDb.siteConfig.findUnique.mockImplementation(async () => stocke);
  fakeDb.siteConfig.upsert.mockImplementation(async ({ update }: { update: typeof stocke }) => { stocke = update; return update; });
  fakeDb.moderationLog.create.mockResolvedValue({});
});

describe('GET /api/admin/passage/reglages', () => {
  it('rend les réglages et leurs bornes, défauts compris', async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({
      reglages: { seuilPouce: 5, quotaCooptation: 3 },
      bornes: { seuilPouce: [1, 50], quotaCooptation: [0, 20] },
    });
  });

  it('un non-admin ne voit rien', async () => {
    fakeDb.user.findUnique.mockResolvedValue({ role: 'USER', isBanned: false });
    expect((await GET()).status).not.toBe(200);
  });
});

describe('PUT /api/admin/passage/reglages', () => {
  it('écrit, journalise SET_PASSAGE_REGLAGES, et la lecture suivante voit la valeur', async () => {
    await lireReglagesPassage(); // amorce le cache avec les défauts
    const res = await put({ seuilPouce: 8, quotaCooptation: 1 });
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ reglages: { seuilPouce: 8, quotaCooptation: 1 } });
    expect(fakeDb.siteConfig.upsert.mock.calls[0][0].update).toMatchObject({ passageSeuilPouce: 8, passageQuotaCooptation: 1, updatedBy: ADMIN });
    expect(fakeDb.moderationLog.create).toHaveBeenCalledWith({
      data: { adminId: ADMIN, targetUserId: ADMIN, action: 'SET_PASSAGE_REGLAGES', reason: 'seuil 8 ; quota 1' },
    });
    await expect(lireReglagesPassage()).resolves.toEqual({ seuilPouce: 8, quotaCooptation: 1 });
  });

  it('les bornes sont incluses', async () => {
    expect((await put({ seuilPouce: 1, quotaCooptation: 0 })).status).toBe(200);
    expect((await put({ seuilPouce: 50, quotaCooptation: 20 })).status).toBe(200);
  });

  it.each([
    ['seuil sous la borne', { seuilPouce: 0, quotaCooptation: 3 }],
    ['seuil au-dessus', { seuilPouce: 51, quotaCooptation: 3 }],
    ['quota négatif', { seuilPouce: 5, quotaCooptation: -1 }],
    ['quota au-dessus', { seuilPouce: 5, quotaCooptation: 21 }],
    ['décimal', { seuilPouce: 5.5, quotaCooptation: 3 }],
    ['chaîne', { seuilPouce: '5', quotaCooptation: 3 }],
    ['champ manquant', { seuilPouce: 5 }],
    ['champ en trop', { seuilPouce: 5, quotaCooptation: 3, featuresDisabled: [] }],
  ])('%s : 400, rien d’écrit ni de journalisé', async (_nom, corps) => {
    const res = await put(corps);
    expect(res.status).toBe(400);
    expect(fakeDb.siteConfig.upsert).not.toHaveBeenCalled();
    expect(fakeDb.moderationLog.create).not.toHaveBeenCalled();
  });

  it('JSON illisible : 400', async () => {
    expect((await put('{')).status).toBe(400);
  });

  it('origine étrangère ou contenu non JSON : 403, rien d’écrit', async () => {
    expect((await put({ seuilPouce: 8, quotaCooptation: 1 }, { 'Content-Type': 'application/json', origin: 'https://ailleurs.example' })).status).toBe(403);
    expect((await put({ seuilPouce: 8, quotaCooptation: 1 }, { 'Content-Type': 'text/plain', origin: 'http://x' })).status).toBe(403);
    expect(fakeDb.siteConfig.upsert).not.toHaveBeenCalled();
  });

  it('un non-admin : refusé avant tout contrôle, rien d’écrit', async () => {
    fakeDb.user.findUnique.mockResolvedValue({ role: 'USER', isBanned: false });
    expect((await put({ seuilPouce: 8, quotaCooptation: 1 })).status).not.toBe(200);
    expect(fakeDb.siteConfig.upsert).not.toHaveBeenCalled();
  });
});
