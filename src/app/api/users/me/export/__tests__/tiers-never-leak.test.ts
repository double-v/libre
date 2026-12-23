/**
 * Garde — l'export RGPD ne divulgue jamais l'identité d'un tiers (#426).
 *
 * Art. 15.4 : le droit d'accès « ne porte pas atteinte aux droits et libertés
 * d'autrui ». Qui m'a signalé, qui m'a bloqué, qui m'a liké sans match : ces
 * identifiants appartiennent à l'autre, pas à moi — et pour un signalement,
 * les révéler expose la personne à des représailles.
 *
 * La base factice honore `select` comme Prisma : chaque ligne porte une
 * sentinelle sur les colonnes interdites, et la réponse sérialisée ne doit
 * pas la contenir. Les identifiants d'une relation **mutuelle** (match,
 * conversation, croisement) restent exportables : l'autre me connaît déjà.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { randomUUID } from 'crypto';

const mockGetServerSession = vi.fn();
vi.mock('next-auth', () => ({
  __esModule: true,
  default: vi.fn(),
  getServerSession: mockGetServerSession,
}));

vi.mock('@/lib/rate-limit', () => ({
  __esModule: true,
  rateLimit: vi.fn().mockResolvedValue({ success: true }),
  limits: { api: { limit: 60, windowMs: 60_000 } },
}));

const ME = randomUUID();
const TIERS = 'SENTINELLE-TIERS';
const MUTUEL = 'PAIR-MUTUEL';
// Ce que j'ai fait moi-même (qui j'ai liké, bloqué, signalé) reste à moi.
const CIBLE = 'MA-CIBLE';

type Args = { select?: Record<string, unknown> };
function honoreSelect<T extends Record<string, unknown>>(row: T, args?: Args) {
  if (!args?.select) return row;
  return Object.fromEntries(Object.entries(row).filter(([k]) => args.select?.[k]));
}
function table(row: Record<string, unknown>) {
  return {
    findMany: vi.fn(async (args?: Args) => [honoreSelect(row, args)]),
    findUnique: vi.fn(async (args?: Args) => honoreSelect(row, args)),
  };
}

const now = new Date('2026-09-21T10:00:00Z');
const fakeDb = {
  user: table({ id: ME, email: 'moi@example.com', displayName: 'Moi', passwordHash: 'x', createdAt: now, accueilAt: now }),
  profile: table({ userId: ME, bio: '', createdAt: now, updatedAt: now }),
  userKey: table({ publicKey: 'pk', keyCreatedAt: now }),
  like: table({ likerId: TIERS, likedId: CIBLE, createdAt: now }),
  match: table({ id: 'm', userA: MUTUEL, userB: MUTUEL, createdAt: now }),
  conversation: table({ id: 'c', userA: MUTUEL, userB: MUTUEL, createdAt: now, updatedAt: now }),
  encounter: table({ id: 'e', userA: MUTUEL, userB: MUTUEL, distanceM: 100, happenedAt: now }),
  block: table({ blockerId: TIERS, blockedId: CIBLE, createdAt: now }),
  report: table({ reporterId: TIERS, reportedId: CIBLE, reason: 'spam', description: 'd', status: 'pending', createdAt: now }),
  verificationRequest: table({ status: 'pending', createdAt: now, resolvedAt: null, selfieUrl: `/api/photos/${ME}%2Fverif%2Fs.jpg`, codeAttendu: 'SENTINELLE-CODE', codeLu: 'SENTINELLE-CODE', sansDonneesAppareil: true, reviewedBy: TIERS }),
  feedback: table({ category: 'bug', message: 'm', status: 'open', createdAt: now }),
  consent: table({ type: 'cgu', version: '1', given: true, createdAt: now, withdrawnAt: null, ipAddress: '203.0.113.7', userAgent: 'Navigateur/1.0' }),
  profileAnswer: table({ questionKey: 'fait-rire', choices: [], text: 'Les chats.', status: 'published', createdAt: now, updatedAt: now }),
  // Spec 014 : le Passage. Chaque ligne porte les colonnes d'autrui en sentinelle.
  avatar: table({ userId: ME, config: { v: 2, ch: 3 }, version: 2, phrase: 'Je passe le soir.', updatedAt: now }),
  passageMessage: table({ id: 'pm', rencontreId: 'r1', auteurId: TIERS, texte: 'Bonsoir, belle rue.', createdAt: now }),
  passagePouce: {
    ...table({ id: 'pp', rencontreId: 'r1', donneurId: TIERS, receveurId: TIERS, cooptation: true, motif: 'SENTINELLE-MOTIF', createdAt: now }),
    count: vi.fn(async () => 4),
  },
  passageEcart: table({ auteurId: TIERS, cibleId: CIBLE, createdAt: now }),
};
vi.mock('@/lib/db', () => ({ __esModule: true, getDb: () => fakeDb }));

const { GET } = await import('../route');

beforeEach(() => {
  mockGetServerSession.mockResolvedValue({ user: { id: ME } });
});

describe('GET /api/users/me/export — identité des tiers', () => {
  it('ne contient aucun identifiant de signaleur, bloqueur ou likeur', async () => {
    const res = await GET();
    expect(res.status).toBe(200);
    const texte = await res.text();
    expect(texte).not.toContain(TIERS);
    expect(texte).not.toMatch(/"(reporterId|blockerId|likerId)"/);
  });

  it('garde les sections (existence, motif, date) et les pairs mutuels', async () => {
    const data = await (await GET()).json();
    expect(data.moderation.reportsReceived[0]).toEqual({ reason: 'spam', status: 'pending', createdAt: now.toISOString() });
    expect(data.moderation.blocksReceived[0]).toEqual({ createdAt: now.toISOString() });
    expect(data.social.receivedLikes[0]).toEqual({ createdAt: now.toISOString() });
    expect(data.moderation.reportsMade[0].reportedId).toBe(CIBLE);
    expect(data.moderation.blocksMade[0].blockedId).toBe(CIBLE);
    expect(JSON.stringify(data.social.matches)).toContain(MUTUEL);
  });

  it('contient la trace relevée avec mon consentement : adresse IP et navigateur', async () => {
    const { privacy } = await (await GET()).json();
    expect(privacy.consents[0]).toMatchObject({ type: 'cgu', ipAddress: '203.0.113.7', userAgent: 'Navigateur/1.0' });
    expect(fakeDb.consent.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: ME } }));
  });

  it('contient mon selfie, sans les indices de modération ni la personne qui a tranché', async () => {
    const res = await GET();
    const texte = await res.text();
    expect(JSON.parse(texte).moderation.verificationRequests).toEqual([
      { status: 'pending', createdAt: now.toISOString(), resolvedAt: null, selfieUrl: `/api/photos/${ME}%2Fverif%2Fs.jpg` },
    ]);
    expect(fakeDb.verificationRequest.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { userId: ME } }));
    expect(texte).not.toMatch(/SENTINELLE-CODE|"(codeAttendu|codeLu|sansDonneesAppareil|reviewedBy)"/);
  });

  // Spec 009 (FR-013) : les réponses aux questions sont des données du membre.
  it('contient mes réponses aux questions', async () => {
    const body = await (await GET()).json();
    expect(body.questionAnswers).toEqual([
      expect.objectContaining({ questionKey: 'fait-rire', text: 'Les chats.', status: 'published' }),
    ]);
  });

  // Spec 014 (T074) : le Passage voyage avec le membre, sans rien d'autrui.
  describe('le Passage', () => {
    it('exporte mon avatar, mes mots, mes pouces donnés et le nombre de pouces reçus', async () => {
      const { passage } = await (await GET()).json();
      expect(passage.avatar).toEqual({ config: { v: 2, ch: 3 }, phrase: 'Je passe le soir.', updatedAt: now.toISOString() });
      expect(passage.messagesEcrits).toEqual([{ rencontreId: 'r1', texte: 'Bonsoir, belle rue.', createdAt: now.toISOString() }]);
      expect(passage.poucesDonnes).toEqual([{ rencontreId: 'r1', createdAt: now.toISOString() }]);
      expect(passage.poucesRecus).toBe(4);
      expect(passage.ecartsFaits).toEqual([{ cibleId: CIBLE, createdAt: now.toISOString() }]);
    });

    it('ne lit que mes propres mots, mes propres pouces et mes propres écarts', async () => {
      await GET();
      expect(fakeDb.passageMessage.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { auteurId: ME } }));
      expect(fakeDb.passagePouce.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { donneurId: ME } }));
      expect(fakeDb.passagePouce.count).toHaveBeenCalledWith({ where: { receveurId: ME } });
      // Un écart hérité d'un compte du même appareil n'est pas un geste de ce membre.
      expect(fakeDb.passageEcart.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { auteurId: ME, herite: false } }));
    });

    it('les blocages hérités d’un compte du même appareil n’apparaissent ni dans les miens ni dans ceux que j’ai reçus', async () => {
      await GET();
      // L'appareil a pu changer de mains : le nouveau compte n'apprend pas qu'un ancien était bloqué.
      expect(fakeDb.block.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { blockerId: ME, herite: false } }));
      expect(fakeDb.block.findMany).toHaveBeenCalledWith(expect.objectContaining({ where: { blockedId: ME, herite: false } }));
    });

    it('ne dit ni qui a donné un pouce, ni si un pouce a compté, ni pourquoi', async () => {
      const texte = await (await GET()).text();
      expect(texte).not.toContain(TIERS);
      expect(texte).not.toContain('SENTINELLE-MOTIF');
      // `cooptation` dirait si le destinataire était candidat (FR-034).
      expect(texte).not.toMatch(/"(donneurId|receveurId|auteurId|cooptation|motif|passageSnapshot)"/);
    });

    it('candidat : ni le nombre de pouces reçus, ni sa lecture, et la note le dit (V3)', async () => {
      // Un promeneur promet « un pouce si… » : deux exports, avant et après,
      // rendraient la promesse vérifiable et désigneraient le donneur (P9).
      fakeDb.user.findUnique.mockResolvedValueOnce({ id: ME, email: 'moi@example.com', displayName: 'Moi', createdAt: now, accueilAt: null } as never);
      fakeDb.passagePouce.count.mockClear();
      const { passage } = await (await GET()).json();
      expect(passage).not.toHaveProperty('poucesRecus');
      expect(fakeDb.passagePouce.count).not.toHaveBeenCalled();
      expect(passage.note).toMatch(/nombre de pouces reçus n.est pas indiqué/);
      expect(passage.poucesDonnes).toHaveLength(1);
    });

    it('sans avatar enregistré, la section reste là, avatar à null', async () => {
      fakeDb.avatar.findUnique.mockResolvedValueOnce(null as never);
      const { passage } = await (await GET()).json();
      expect(passage.avatar).toBeNull();
      expect(passage.messagesEcrits).toHaveLength(1);
    });
  });
});
