/**
 * Le sas du Passage côté pages (spec 014, R3) : le proxy renvoie un candidat
 * vers le Passage depuis toute page protégée hors de la liste ouverte, avec
 * la section demandée pour une phrase douce. Il lit `accueilAt` en base, dans
 * le même `select` et le même cache de 30 s que le reste du contrôle.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';

const mockGetToken = vi.fn();
vi.mock('next-auth/jwt', () => ({ __esModule: true, getToken: mockGetToken }));

const findUnique = vi.fn();
const updateMany = vi.fn();
vi.mock('@/lib/db', () => ({ __esModule: true, getDb: () => ({ user: { findUnique, updateMany } }) }));
vi.mock('@/lib/features-server', () => ({
  __esModule: true,
  getFeatures: async () => ({ checkin: true, crossings: true, passage: true, journal_comments: false }),
}));
vi.mock('@/lib/site-theme-preview', () => ({
  __esModule: true,
  PREVIEW_COOKIE_NAME: 'preview_theme',
  buildPreviewCookieHeader: () => 'preview_theme=x',
  buildPreviewClearCookieHeader: () => 'preview_theme=; Max-Age=0',
  resolvePreviewTheme: () => null,
}));

const { proxy, _resetProxyUserCache } = await import('@/proxy');

const USER = 'user-1';
const req = (path: string) => new NextRequest(`http://localhost${path}`);
const cible = (r: Response) => {
  const l = r.headers.get('location');
  if (!l) return null;
  const u = new URL(l);
  return u.pathname + u.search;
};

function compte(accueilAt: Date | null, role = 'USER') {
  findUnique.mockResolvedValue({ id: USER, isBanned: false, role, lastSeenAt: new Date(), accueilAt });
}

beforeEach(() => {
  vi.clearAllMocks();
  _resetProxyUserCache();
  mockGetToken.mockResolvedValue({ id: USER });
  updateMany.mockResolvedValue({ count: 1 });
});

describe('candidat', () => {
  beforeEach(() => compte(null));

  it.each([
    ['/discover', '/passage?ferme=discover'],
    ['/messages', '/passage?ferme=messages'],
    ['/chat/x', '/passage?ferme=chat'],
    ['/matches', '/passage?ferme=matches'],
    ['/nearby', '/passage?ferme=nearby'],
    ['/crossings', '/passage?ferme=crossings'],
  ])('%s le renvoie vers %s', async (page, attendu) => {
    const r = await proxy(req(page));
    expect(r.status).toBe(307);
    expect(cible(r)).toBe(attendu);
  });

  it.each(['/passage', '/profile', '/profile/edit', '/settings', '/verify'])('%s passe', async (page) => {
    const r = await proxy(req(page));
    expect(r.status).toBe(200);
    expect(r.headers.get('location')).toBeNull();
  });

  it('la zone admin suit le rôle, pas le sas : un admin candidat y entre', async () => {
    compte(null, 'ADMIN');
    const r = await proxy(req('/admin'));
    expect(r.status).toBe(200);
  });

  it('le statut est lu en base, dans le select du contrôle', async () => {
    await proxy(req('/discover'));
    expect(findUnique).toHaveBeenCalledWith(
      expect.objectContaining({ select: expect.objectContaining({ accueilAt: true }) }),
    );
  });
});

describe('accueilli', () => {
  beforeEach(() => compte(new Date('2026-01-01T00:00:00Z')));

  it.each(['/discover', '/messages', '/chat/x', '/matches', '/passage', '/profile'])('%s passe', async (page) => {
    const r = await proxy(req(page));
    expect(r.status).toBe(200);
  });
});

describe('cache de 30 s', () => {
  it('un accueil se voit tout de suite : un candidat en cache est relu (revue V14)', async () => {
    // Le push d'accueil mène à /discover : le cache ne doit pas renvoyer le
    // compte, accueilli entre-temps, vers le Passage pendant 30 s.
    vi.useFakeTimers();
    try {
      compte(null);
      expect((await proxy(req('/discover'))).status).toBe(307);
      compte(new Date());
      expect((await proxy(req('/discover'))).status).toBe(200);
    } finally {
      vi.useRealTimers();
    }
  });
});

describe('La Place devient le Passage', () => {
  it.each(['/square', '/square/x'])('%s mène à /passage', async (page) => {
    compte(new Date());
    const r = await proxy(req(page));
    expect([307, 308]).toContain(r.status);
    expect(cible(r)).toBe('/passage');
  });
});
