// @vitest-environment node
/**
 * Présence du Passage dans `/api/pusher/auth` (spec 014, R6, contrat api.md,
 * securite.md P13/P14, T050).
 *
 * Le canal `presence-passage` publie à chaque abonné le `user_id` et le
 * `user_info` de tous les autres. On vérifie donc ce que la route **signe**
 * (pas seulement qu'elle répond 200) : un jeton qui se relit en l'identifiant
 * de la session, aucune autre donnée, et l'uuid absent de toute la réponse.
 * Le jeton est le vrai (`@/lib/passage/jeton`), sous un secret factice.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextResponse } from 'next/server';
import { lireJeton } from '@/lib/passage/jeton';

const MOI = '0f8e7d6c-5b4a-4392-8170-6f5e4d3c2b1a';

const mockSession = vi.fn();
const mockAuthorize = vi.fn();
const mockGarde = vi.fn();
const mockAccueil = vi.fn();
const mockRateLimit = vi.fn();
const mockConversation = vi.fn();

vi.mock('next-auth', () => ({ __esModule: true, getServerSession: () => mockSession() }));
vi.mock('@/lib/auth', () => ({ __esModule: true, authOptions: {} }));
vi.mock('@/lib/pusher', () => ({
  __esModule: true,
  pusher: { authorizeChannel: (...a: unknown[]) => mockAuthorize(...a) },
}));
vi.mock('@/lib/features-server', () => ({ __esModule: true, gardeFeature: (f: string) => mockGarde(f) }));
vi.mock('@/lib/passage/acces', () => ({ __esModule: true, exigerAccueil: (id: string) => mockAccueil(id) }));
vi.mock('@/lib/rate-limit', () => ({
  __esModule: true,
  rateLimit: () => mockRateLimit(),
  limits: { api: { limit: 60, windowMs: 60_000 } },
}));
vi.mock('@/lib/db', () => ({
  __esModule: true,
  getDb: () => ({ conversation: { findUnique: (...a: unknown[]) => mockConversation(...a) } }),
}));

import { POST } from '../route';

function requete(canal: string, socket = '1234.5678'): Request {
  const f = new FormData();
  f.append('socket_id', socket);
  f.append('channel_name', canal);
  return new Request('https://test.local/api/pusher/auth', { method: 'POST', body: f });
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('NEXTAUTH_SECRET', 'secret-factice-de-test-presence');
  mockSession.mockResolvedValue({ user: { id: MOI } });
  mockRateLimit.mockResolvedValue({ success: true, remaining: 59, resetAt: Date.now() + 60_000 });
  mockGarde.mockResolvedValue(null);
  mockAccueil.mockResolvedValue(null);
  // Comme le vrai SDK : la donnée de présence est sérialisée dans la réponse.
  mockAuthorize.mockImplementation((_s: string, _c: string, data?: unknown) =>
    data ? { auth: 'cle:signature', channel_data: JSON.stringify(data) } : { auth: 'cle:signature' },
  );
});
afterEach(() => vi.unstubAllEnvs());

describe('presence-passage', () => {
  it('signe avec un jeton pour seul user_id, qui se relit en l’identifiant de la session', async () => {
    const res = await POST(requete('presence-passage'));
    expect(res.status).toBe(200);
    expect(mockAuthorize).toHaveBeenCalledTimes(1);
    const [socket, canal, data] = mockAuthorize.mock.calls[0];
    expect(socket).toBe('1234.5678');
    expect(canal).toBe('presence-passage');
    expect(Object.keys(data as object)).toEqual(['user_id']);
    const { user_id } = data as { user_id: string };
    expect(user_id).not.toBe(MOI);
    expect(lireJeton(user_id)).toBe(MOI);
  });

  it('l’identifiant n’apparaît nulle part dans la réponse', async () => {
    const res = await POST(requete('presence-passage'));
    const corps = await res.text();
    expect(corps).toContain('channel_data');
    expect(corps).not.toContain(MOI);
    expect(corps).not.toContain(MOI.replace(/-/g, ''));
  });

  it('deux autorisations du même membre donnent deux jetons différents', async () => {
    await POST(requete('presence-passage'));
    await POST(requete('presence-passage'));
    const [a, b] = mockAuthorize.mock.calls.map((c) => (c[2] as { user_id: string }).user_id);
    expect(a).not.toBe(b);
  });

  it('est ouvert aux candidats : le Passage est leur espace', async () => {
    mockAccueil.mockResolvedValue(NextResponse.json({ error: 'accueil' }, { status: 403 }));
    const res = await POST(requete('presence-passage'));
    expect(res.status).toBe(200);
  });

  it('est refusé quand le Passage est coupé, sans rien signer', async () => {
    mockGarde.mockResolvedValue(NextResponse.json({ error: 'feature_disabled', feature: 'passage' }, { status: 403 }));
    const res = await POST(requete('presence-passage'));
    expect(res.status).toBe(403);
    expect(mockGarde).toHaveBeenCalledWith('passage');
    expect(mockAuthorize).not.toHaveBeenCalled();
  });

  it('sans secret, aucun jeton : refusé, sans rien signer', async () => {
    vi.stubEnv('NEXTAUTH_SECRET', '');
    const res = await POST(requete('presence-passage'));
    expect(res.status).not.toBe(200);
    expect(mockAuthorize).not.toHaveBeenCalled();
  });

  it('sans session : 401', async () => {
    mockSession.mockResolvedValue(null);
    const res = await POST(requete('presence-passage'));
    expect(res.status).toBe(401);
    expect(mockAuthorize).not.toHaveBeenCalled();
  });
});

describe('les autres canaux', () => {
  it.each(['presence-autre', 'presence-passage-2', 'presence-passagex', 'presence-', 'Presence-passage', 'presence-passage '])(
    'un canal de présence inconnu (%s) est refusé',
    async (canal) => {
      const res = await POST(requete(canal));
      expect(res.status).toBe(403);
      expect(mockAuthorize).not.toHaveBeenCalled();
    },
  );

  it('son propre canal privé reste signé sans donnée de présence, même Passage coupé', async () => {
    mockGarde.mockResolvedValue(NextResponse.json({ error: 'feature_disabled' }, { status: 403 }));
    const res = await POST(requete(`private-user-${MOI}`));
    expect(res.status).toBe(200);
    expect(mockAuthorize).toHaveBeenCalledWith('1234.5678', `private-user-${MOI}`);
  });

  it('le canal privé d’un autre reste refusé', async () => {
    const res = await POST(requete('private-user-11111111-2222-4333-8444-555555555555'));
    expect(res.status).toBe(403);
    expect(mockAuthorize).not.toHaveBeenCalled();
  });

  it('une conversation reste signée sans donnée de présence', async () => {
    mockConversation.mockResolvedValue({ id: 'c1', userA: MOI, userB: 'autre' });
    const res = await POST(requete('private-chat-c1'));
    expect(res.status).toBe(200);
    expect(mockAuthorize).toHaveBeenCalledWith('1234.5678', 'private-chat-c1');
  });
});
