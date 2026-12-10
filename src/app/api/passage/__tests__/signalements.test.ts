// @vitest-environment node
/**
 * POST /api/passage/signalements — signaler l'autre membre d'une rencontre
 * (spec 014, US6, FR-026, securite.md P23).
 *
 * Le signalement rejoint la file de modération existante (`Report`), avec une
 * copie des 20 derniers messages : les messages du Passage sont purgés à
 * 30 jours, la copie suit la rétention des signalements. Elle ne porte aucun
 * identifiant — seulement qui a écrit, vu de la personne qui signale.
 *
 * Seule l'appartenance à la rencontre est exigée : on doit pouvoir signaler
 * quelqu'un qu'on vient de bloquer ou d'écarter, c'est souvent dans cet
 * ordre-là qu'on le fait.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { creerBase, idFactice as id, membreFactice, pairePassage, tablesDeMembres, type Ligne } from '@/lib/passage/__tests__/fausse-base';

const mockGetServerSession = vi.fn();
vi.mock('next-auth', () => ({ __esModule: true, default: vi.fn(), getServerSession: mockGetServerSession }));
vi.mock('@/lib/auth', () => ({ __esModule: true, authOptions: {} }));

const mockGarde = vi.fn();
vi.mock('@/lib/features-server', () => ({ __esModule: true, gardeFeature: mockGarde }));

const mockRateLimit = vi.fn();
vi.mock('@/lib/rate-limit', () => ({
  __esModule: true,
  rateLimit: mockRateLimit,
  limits: { api: { limit: 60, windowMs: 60_000 }, report: { limit: 5, windowMs: 3_600_000 } },
}));

const mockSignal = vi.fn();
vi.mock('@/lib/fraude/signaux', () => ({ __esModule: true, enregistrerSignal: mockSignal }));

const mockPushAdmins = vi.fn();
vi.mock('@/lib/push/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/push/server')>()),
  sendPushToAdmins: mockPushAdmins,
}));

let taches: Promise<unknown>[] = [];
vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/server')>()),
  after: (t: () => unknown) => { taches.push(Promise.resolve().then(t)); },
}));

let base = creerBase();
vi.mock('@/lib/db', () => ({ __esModule: true, getDb: () => base }));

const { POST } = await import('@/app/api/passage/signalements/route');

const ME = id(900);
const AUTRE = id(2);
const TIERS = id(3);
const RENCONTRE = id(500);
const AUTRE_RENCONTRE = id(501);
const { userA, userB } = pairePassage(ME, AUTRE);

let donnees: Record<string, Ligne[]>;

function message(n: number, auteurId: string, rencontreId = RENCONTRE): Ligne {
  return { id: id(1000 + n), rencontreId, auteurId, texte: `m${n}`, createdAt: new Date(Date.UTC(2026, 10, 1, 0, n)) };
}

function monter(extra: Partial<Record<string, Ligne[]>> = {}) {
  donnees = {
    ...tablesDeMembres([membreFactice(900, 'Moi'), membreFactice(2, 'Autre'), membreFactice(3, 'Tiers')]),
    passageRencontre: [
      { id: RENCONTRE, userA, userB, dernierMessageAt: new Date('2026-11-01T01:00:00Z'), luParA: null, luParB: null, nbMessages: 3, aEcritA: true, aEcritB: true },
      { id: AUTRE_RENCONTRE, ...pairePassage(AUTRE, TIERS), dernierMessageAt: new Date('2026-11-01T01:00:00Z'), luParA: null, luParB: null, nbMessages: 1, aEcritA: true, aEcritB: false },
    ],
    passageMessage: [message(1, AUTRE), message(2, ME), message(3, AUTRE), message(4, AUTRE, AUTRE_RENCONTRE)],
    report: [],
    ...extra,
  };
  base = creerBase(donnees);
}

const signaler = (corps: unknown) =>
  POST(new NextRequest('http://x/api/passage/signalements', {
    method: 'POST',
    body: typeof corps === 'string' ? corps : JSON.stringify(corps),
    headers: { 'content-type': 'application/json' },
  }));

const valide = { rencontreId: RENCONTRE, motif: 'harassment', description: 'Il insiste.' };

beforeEach(() => {
  vi.clearAllMocks();
  taches = [];
  mockGetServerSession.mockResolvedValue({ user: { id: ME } });
  mockGarde.mockResolvedValue(null);
  mockRateLimit.mockResolvedValue({ success: true, remaining: 4, resetAt: Date.now() + 60_000 });
  mockSignal.mockResolvedValue(undefined);
  mockPushAdmins.mockResolvedValue(undefined);
  monter();
});

describe('accès', () => {
  it('gardeFeature passe en premier : coupé, 403 sans lire la session ni écrire', async () => {
    mockGarde.mockResolvedValue(Response.json({ error: 'feature_disabled', feature: 'passage' }, { status: 403 }));
    const res = await signaler(valide);
    expect(mockGarde).toHaveBeenCalledWith('passage');
    expect(res.status).toBe(403);
    expect(mockGetServerSession).not.toHaveBeenCalled();
    expect(donnees.report).toHaveLength(0);
  });

  it('401 sans session', async () => {
    mockGetServerSession.mockResolvedValue(null);
    expect((await signaler(valide)).status).toBe(401);
    expect(donnees.report).toHaveLength(0);
  });

  it('le limiteur « report » existant s’applique, par compte : 429 et rien d’écrit', async () => {
    mockRateLimit.mockResolvedValue({ success: false, remaining: 0, resetAt: Date.now() });
    const res = await signaler(valide);
    expect(res.status).toBe(429);
    expect(mockRateLimit).toHaveBeenCalledWith(`report:${ME}`, 5, 3_600_000);
    expect(donnees.report).toHaveLength(0);
  });

  it.each([
    ['JSON illisible', '{pas du json'],
    ['motif inconnu', { ...valide, motif: 'ennui' }],
    ['rencontre qui n’est pas un UUID', { ...valide, rencontreId: 'abc' }],
    ['description trop longue', { ...valide, description: 'x'.repeat(1001) }],
    ['champ en trop pour désigner la cible', { ...valide, reportedId: TIERS }],
  ])('400 : %s, rien d’écrit', async (_nom, corps) => {
    const res = await signaler(corps);
    expect(res.status).toBe(400);
    expect(donnees.report).toHaveLength(0);
  });

  it('un non-membre reçoit une 404, identique à celle d’une rencontre inexistante, et rien n’est écrit', async () => {
    mockGetServerSession.mockResolvedValue({ user: { id: TIERS } });
    const reelle = await signaler(valide);
    const absente = await signaler({ ...valide, rencontreId: id(777) });
    expect(reelle.status).toBe(404);
    expect(absente.status).toBe(404);
    expect(await reelle.text()).toBe(await absente.text());
    expect(donnees.report).toHaveLength(0);
    expect(mockPushAdmins).not.toHaveBeenCalled();
  });
});

describe('le signalement', () => {
  it('vise l’autre membre de la rencontre, en attente, avec motif et description', async () => {
    const res = await signaler(valide);
    expect(res.status).toBe(201);
    expect(donnees.report).toHaveLength(1);
    const r = donnees.report[0];
    expect(r.reporterId).toBe(ME);
    expect(r.reportedId).toBe(AUTRE);
    expect(r.reason).toBe('harassment');
    expect(r.description).toBe('Il insiste.');
    expect(r.status).toBe('pending');
  });

  it('marche dans les deux sens de la paire', async () => {
    mockGetServerSession.mockResolvedValue({ user: { id: AUTRE } });
    expect((await signaler(valide)).status).toBe(201);
    expect(donnees.report[0].reporterId).toBe(AUTRE);
    expect(donnees.report[0].reportedId).toBe(ME);
  });

  it('la réponse ne dit rien de la personne signalée', async () => {
    const texte = await (await signaler(valide)).text();
    expect(JSON.parse(texte)).toEqual({ ok: true });
    expect(texte).not.toContain(AUTRE);
  });

  it('description absente : chaîne vide, comme la file existante', async () => {
    expect((await signaler({ rencontreId: RENCONTRE, motif: 'spam' })).status).toBe(201);
    expect(donnees.report[0].description).toBe('');
  });

  it.each([
    ['je l’ai bloqué', { block: [{ blockerId: ME, blockedId: AUTRE }] }],
    ['il m’a bloqué', { block: [{ blockerId: AUTRE, blockedId: ME }] }],
    ['j’ai choisi de ne plus le croiser', { passageEcart: [{ auteurId: ME, cibleId: AUTRE }] }],
  ])('reste possible quand %s : l’appartenance suffit', async (_nom, extra) => {
    monter(extra);
    expect((await signaler(valide)).status).toBe(201);
    expect(donnees.report).toHaveLength(1);
  });
});

describe('la copie des échanges (passageSnapshot)', () => {
  it('porte les messages de cette rencontre seulement, du plus ancien au plus récent, vus de qui signale', async () => {
    await signaler(valide);
    expect(donnees.report[0].passageSnapshot).toEqual([
      { deMoi: false, texte: 'm1', createdAt: '2026-11-01T00:01:00.000Z' },
      { deMoi: true, texte: 'm2', createdAt: '2026-11-01T00:02:00.000Z' },
      { deMoi: false, texte: 'm3', createdAt: '2026-11-01T00:03:00.000Z' },
    ]);
  });

  it('garde les 20 derniers, dans l’ordre', async () => {
    monter({ passageMessage: Array.from({ length: 25 }, (_, i) => message(i, i % 2 ? ME : AUTRE)) });
    await signaler(valide);
    const copie = donnees.report[0].passageSnapshot as Ligne[];
    expect(copie.map((m) => m.texte)).toEqual(Array.from({ length: 20 }, (_, i) => `m${i + 5}`));
  });

  it('ne contient aucun identifiant : ni de membre, ni de message, ni de rencontre', async () => {
    await signaler(valide);
    const copie = donnees.report[0].passageSnapshot as Ligne[];
    for (const m of copie) expect(Object.keys(m).sort()).toEqual(['createdAt', 'deMoi', 'texte']);
    expect(JSON.stringify(copie)).not.toMatch(/[0-9a-f]{8}-[0-9a-f]{4}-/);
  });

  it('une rencontre sans message donne une copie vide, pas une absence', async () => {
    monter({ passageMessage: [] });
    await signaler(valide);
    expect(donnees.report[0].passageSnapshot).toEqual([]);
  });
});

describe('effets', () => {
  it('le push « admin-report » existant part après la réponse, sans motif ni identité', async () => {
    await signaler(valide);
    await Promise.all(taches);
    expect(mockPushAdmins).toHaveBeenCalledTimes(1);
    const charge = JSON.stringify(mockPushAdmins.mock.calls[0][0]);
    expect(charge).not.toContain(AUTRE);
    expect(charge).not.toContain('harassment');
  });

  it('un échec du push ne change pas la réponse', async () => {
    mockPushAdmins.mockRejectedValue(new Error('push hors service'));
    const res = await signaler(valide);
    await Promise.allSettled(taches);
    expect(res.status).toBe(201);
  });

  it.each([
    ['fake', 'signalement_faux'],
    ['minor', 'signalement_mineur'],
  ])('motif « %s » : même signal de fiabilité que la file existante, une fois par paire', async (motif, type) => {
    await signaler({ ...valide, motif });
    expect(mockSignal).toHaveBeenCalledWith({ userId: AUTRE, type, force: 'fort', cle: expect.stringMatching(new RegExp(`^par:${ME}:\\d{4}-\\d{2}-\\d{2}$`)) });
  });

  it('un compte neuf, candidat, dont la rencontre n’a que ses propres mots : signalement gardé, aucun signal', async () => {
    monter({
      ...tablesDeMembres([membreFactice(900, 'Moi', { accueilAt: null, createdAt: new Date() }), membreFactice(2, 'Autre'), membreFactice(3, 'Tiers')]),
      passageRencontre: [{ id: RENCONTRE, userA, userB, dernierMessageAt: new Date('2026-11-01T01:00:00Z'), luParA: null, luParB: null, nbMessages: 1, ...(userA === ME ? { aEcritA: true, aEcritB: false } : { aEcritA: false, aEcritB: true }) }],
      passageMessage: [message(1, ME)],
    });
    expect((await signaler({ ...valide, motif: 'fake' })).status).toBe(201);
    expect(donnees.report).toHaveLength(1);
    expect(mockSignal).not.toHaveBeenCalled();
  });

  it('un autre motif ne verse aucun signal', async () => {
    await signaler(valide);
    expect(mockSignal).not.toHaveBeenCalled();
  });
});
