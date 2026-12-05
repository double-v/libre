/**
 * Tests — GET /api/chat/unread (#389, contrat specs/003 contracts/api.md).
 *
 * Renvoie les conversations avec au moins un message non lu, sous forme
 * d'identifiants — jamais un compte (charte : aucun chiffre côté membre).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const mockGetServerSession = vi.fn();
vi.mock('next-auth', () => ({ __esModule: true, default: vi.fn(), getServerSession: mockGetServerSession }));
vi.mock('@/lib/auth', () => ({ __esModule: true, authOptions: {} }));

const mockUnread = vi.fn();
vi.mock('@/lib/chat-unread', () => ({ __esModule: true, unreadConversationIds: mockUnread }));

const mockPassage = vi.fn();
vi.mock('@/lib/passage/rencontres', () => ({ __esModule: true, nonLues: mockPassage }));

const mockFindUnique = vi.fn();
vi.mock('@/lib/db', () => ({ __esModule: true, getDb: () => ({ user: { findUnique: mockFindUnique } }) }));

const { GET } = await import('../route');

describe('GET /api/chat/unread', () => {
  beforeEach(() => {
    vi.clearAllMocks();
    mockGetServerSession.mockResolvedValue({ user: { id: 'me' } });
    mockUnread.mockResolvedValue(['c1', 'c2']);
    mockPassage.mockResolvedValue([]);
    mockFindUnique.mockResolvedValue({ accueilAt: new Date('2026-01-01') });
  });

  it('401 sans session, sans toucher la base', async () => {
    mockGetServerSession.mockResolvedValue(null);
    const res = await GET();
    expect(res.status).toBe(401);
    expect(mockUnread).not.toHaveBeenCalled();
  });

  it('200 avec les identifiants de conversation de la personne connectée', async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    expect(mockUnread).toHaveBeenCalledWith('me');
    await expect(res.json()).resolves.toEqual({ conversationIds: ['c1', 'c2'], passage: false, candidat: false });
  });

  it('passage : vrai quand au moins une rencontre du Passage est non lue, sans en dire le nombre (spec 014)', async () => {
    mockPassage.mockResolvedValue(['r1', 'r2', 'r3']);
    const json = await (await GET()).json();
    expect(mockPassage).toHaveBeenCalledWith('me');
    expect(json.passage).toBe(true);
    expect(JSON.stringify(json)).not.toContain('r1');
  });

  it('passage : faux sans rencontre non lue', async () => {
    expect((await (await GET()).json()).passage).toBe(false);
  });

  it('une panne de lecture du Passage ne fait pas perdre les conversations', async () => {
    mockPassage.mockRejectedValue(new Error('db down'));
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await GET();
    expect(res.status).toBe(200);
    await expect(res.json()).resolves.toEqual({ conversationIds: ['c1', 'c2'], passage: false, candidat: false });
    err.mockRestore();
  });

  it("n'expose aucun compte", async () => {
    const json = await (await GET()).json();
    expect(Object.keys(json)).toEqual(['conversationIds', 'passage', 'candidat']);
    expect(typeof json.passage).toBe('boolean');
  });

  describe('candidat (spec 014, US3-3) : son propre statut, pour la barre de navigation', () => {
    it('vrai pour un compte à accueilAt nul, lu en base sur la personne connectée', async () => {
      mockFindUnique.mockResolvedValue({ accueilAt: null });
      const json = await (await GET()).json();
      expect(mockFindUnique).toHaveBeenCalledWith({ where: { id: 'me' }, select: { accueilAt: true } });
      expect(json.candidat).toBe(true);
    });

    it('faux pour un compte accueilli, sans jamais exposer la date', async () => {
      const json = await (await GET()).json();
      expect(json.candidat).toBe(false);
      expect(JSON.stringify(json)).not.toContain('2026');
    });

    it('une panne de lecture laisse la barre complète et garde les non-lus', async () => {
      mockFindUnique.mockRejectedValue(new Error('db down'));
      const err = vi.spyOn(console, 'error').mockImplementation(() => {});
      const res = await GET();
      expect(res.status).toBe(200);
      await expect(res.json()).resolves.toEqual({ conversationIds: ['c1', 'c2'], passage: false, candidat: false });
      expect(String(err.mock.calls[0]?.[0])).toBe('chat.unread.accueil_failed');
      err.mockRestore();
    });

    it('compte introuvable : pas candidat (la session sera refusée ailleurs)', async () => {
      mockFindUnique.mockResolvedValue(null);
      expect((await (await GET()).json()).candidat).toBe(false);
    });
  });

  it('500 propre si la base échoue', async () => {
    mockUnread.mockRejectedValue(new Error('db down'));
    const res = await GET();
    expect(res.status).toBe(500);
  });
});
