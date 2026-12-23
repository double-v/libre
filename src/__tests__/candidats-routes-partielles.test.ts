// @vitest-environment node
/**
 * Le sas du Passage (spec 014) sur les routes qui ne se ferment qu'en partie.
 *
 * La garde de fichiers voit l'appel à `exigerAccueil`, pas la branche où il
 * se trouve. Ici, avec la vraie garde et une base factice, on vérifie que la
 * bonne moitié se ferme : le profil et les photos d'autrui, le croisement,
 * le canal d'une conversation. Et que l'autre moitié, la sienne, reste
 * ouverte au candidat.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const MOI = '11111111-1111-4111-8111-111111111111';
const AUTRE = '22222222-2222-4222-8222-222222222222';

let accueilAt: Date | null = null;
const userFindUnique = vi.fn(async (args: { select?: Record<string, unknown> }) =>
  args?.select && 'accueilAt' in args.select ? { accueilAt } : null,
);
const conversationFindUnique = vi.fn(async () => ({ userA: MOI, userB: AUTRE }));
const profileFindUnique = vi.fn(async () => null);
const profileUpsert = vi.fn(async () => ({}));
const profileFindMany = vi.fn(async () => []);
const profileFindFirst = vi.fn(async () => null);

vi.mock('next/server', async (orig) => ({ ...(await orig<typeof import('next/server')>()), after: vi.fn() }));
vi.mock('next-auth', () => ({ __esModule: true, default: vi.fn(), getServerSession: vi.fn(async () => ({ user: { id: MOI } })) }));
vi.mock('@/lib/auth', () => ({ __esModule: true, authOptions: {} }));
vi.mock('@/lib/db', () => ({
  __esModule: true,
  getDb: () => ({
    user: { findUnique: userFindUnique },
    conversation: { findUnique: conversationFindUnique },
    profile: { findUnique: profileFindUnique, upsert: profileUpsert, findMany: profileFindMany, findFirst: profileFindFirst },
    block: { findMany: vi.fn(async () => []) },
    encounter: { findMany: vi.fn(async () => []), createMany: vi.fn(async () => ({ count: 0 })) },
  }),
}));
vi.mock('@/lib/rate-limit', () => ({
  __esModule: true,
  rateLimit: vi.fn(async () => ({ success: true, remaining: 10, resetAt: Date.now() + 60_000 })),
  rateLimitHeaders: () => ({}),
  limits: { api: { limit: 60, windowMs: 60_000 }, geoloc: { limit: 12, windowMs: 60_000 } },
}));
vi.mock('@/lib/pusher', () => ({ __esModule: true, pusher: { authorizeChannel: vi.fn(() => ({ auth: 'signe' })) } }));
vi.mock('@/lib/r2', () => ({ __esModule: true, isR2Configured: () => true, getPhotoSignedUrl: vi.fn(async () => 'https://r2.exemple.test/x') }));
const verifyAdmin = vi.fn(async () => false);
vi.mock('@/lib/admin', () => ({ __esModule: true, verifyAdmin: () => verifyAdmin() }));

beforeEach(() => {
  vi.clearAllMocks();
  accueilAt = null;
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

async function corps(r: Response): Promise<unknown> {
  return r.headers.get('content-type')?.includes('json') ? r.json() : r.text();
}

describe('users/[id]', () => {
  const appel = async (id: string) =>
    (await import('@/app/api/users/[id]/route')).GET(new Request('http://x'), { params: Promise.resolve({ id }) });

  it('le profil d’autrui est fermé au candidat', async () => {
    const r = await appel(AUTRE);
    expect(r.status).toBe(403);
    expect(await corps(r)).toEqual({ error: 'candidat' });
  });

  it('son propre profil ne passe pas par le sas', async () => {
    const r = await appel(MOI);
    expect(await corps(r)).not.toEqual({ error: 'candidat' });
  });
});

describe('photos/[key]', () => {
  const appel = async (cle: string) =>
    (await import('@/app/api/photos/[key]/route')).GET(new (await import('next/server')).NextRequest('http://x'), {
      params: Promise.resolve({ key: encodeURIComponent(cle) }),
    });

  it('la photo d’autrui est fermée au candidat', async () => {
    const r = await appel(`${AUTRE}/photo.jpg`);
    expect(r.status).toBe(403);
    expect(await corps(r)).toEqual({ error: 'candidat' });
  });

  it('l’équipe garde l’accès aux photos, quel que soit son propre statut', async () => {
    verifyAdmin.mockResolvedValue(true);
    const r = await appel(`${AUTRE}/photo.jpg`);
    expect(await corps(r)).not.toEqual({ error: 'candidat' });
  });

  it('ses propres photos ne passent pas par le sas', async () => {
    const r = await appel(`${MOI}/photo.jpg`);
    expect(await corps(r)).not.toEqual({ error: 'candidat' });
  });
});

describe('geoloc/update', () => {
  const appel = async () =>
    (await import('@/app/api/geoloc/update/route')).POST(
      new Request('http://x', { method: 'POST', body: JSON.stringify({ latitude: 48.85, longitude: 2.35 }) }),
    );

  it('le candidat enregistre sa position, mais ne croise personne', async () => {
    const r = await appel();
    expect(r.status).toBe(200);
    expect(await r.json()).toEqual({ crossings: [] });
    expect(profileUpsert).toHaveBeenCalledTimes(1);
    expect(profileFindMany).not.toHaveBeenCalled();
  });

  it('un compte accueilli cherche ses croisements', async () => {
    accueilAt = new Date();
    await appel();
    expect(profileFindMany).toHaveBeenCalled();
  });

  it('base injoignable pendant la garde : pas de croisement', async () => {
    userFindUnique.mockRejectedValueOnce(new Error('panne'));
    const r = await appel();
    expect(await r.json()).toEqual({ crossings: [] });
    expect(profileFindMany).not.toHaveBeenCalled();
  });
});

describe('pusher/auth', () => {
  const appel = async (canal: string) => {
    const f = new FormData();
    f.append('socket_id', '123.456');
    f.append('channel_name', canal);
    return (await import('@/app/api/pusher/auth/route')).POST(new Request('http://x', { method: 'POST', body: f }));
  };

  it('le canal d’une conversation est fermé au candidat, sans lire la conversation', async () => {
    const r = await appel('private-chat-conv-1');
    expect(r.status).toBe(403);
    expect(conversationFindUnique).not.toHaveBeenCalled();
  });

  it('son propre canal reste ouvert au candidat (les mots du Passage y arrivent)', async () => {
    const r = await appel(`private-user-${MOI}`);
    expect(r.status).toBe(200);
  });

  it('un compte accueilli ouvre le canal de sa conversation', async () => {
    accueilAt = new Date();
    const r = await appel('private-chat-conv-1');
    expect(r.status).toBe(200);
  });
});
