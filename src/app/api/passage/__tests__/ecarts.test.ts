// @vitest-environment node
/**
 * POST /api/passage/ecarts — « Ne plus croiser » (spec 014, US6-3, FR-026).
 *
 * L'écart est réciproque, silencieux et durable. Les filtres de lecture
 * (entrée, `croiser`, messages) sont déjà éprouvés sur des écarts posés à la
 * main ; ce test-ci passe **par la route**, puis relit par les trois routes,
 * dans les deux sens : c'est l'écart réellement écrit qui doit tenir.
 *
 * Silencieux veut dire : aucune notification à la cible, aucune autre table
 * touchée, et une réponse identique quelle que soit la cible (existante ou
 * non, déjà écartée ou non, soi-même) — sinon la route devient un oracle
 * d'existence des comptes.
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
  limits: new Proxy({}, { get: () => ({ limit: 60, windowMs: 60_000 }) }),
}));

let base = creerBase();
vi.mock('@/lib/db', () => ({ __esModule: true, getDb: () => base }));

const mockTrigger = vi.fn();
vi.mock('@/lib/pusher', () => ({ __esModule: true, pusher: { trigger: mockTrigger }, getUserChannel: (u: string) => `private-user-${u}` }));
const mockPush = vi.fn();
const mockPushAdmins = vi.fn();
vi.mock('@/lib/push/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('@/lib/push/server')>()),
  sendPushToUser: mockPush,
  sendPushToAdmins: mockPushAdmins,
}));
vi.mock('@/lib/fraude/lexique', () => ({ __esModule: true, signalerLexique: async () => {} }));
let taches: Promise<unknown>[] = [];
vi.mock('next/server', async (importOriginal) => ({
  ...(await importOriginal<typeof import('next/server')>()),
  after: (t: () => unknown) => { taches.push(Promise.resolve().then(t)); },
}));

const { invaliderReglagesPassage } = await import('@/lib/passage/reglages');
const { emettreJeton } = await import('@/lib/passage/jeton');
const { POST: ecarter } = await import('@/app/api/passage/ecarts/route');
const { GET: entree } = await import('@/app/api/passage/route');
const { GET: croiserGET } = await import('@/app/api/passage/croiser/route');
const { POST: envoyerPOST } = await import('@/app/api/passage/messages/route');

const ME = id(900);
const AUTRE = id(2);
const TIERS = id(3);
const INCONNU = id(999);
const RENCONTRE = id(500);

let donnees: Record<string, Ligne[]>;

function monter() {
  donnees = {
    ...tablesDeMembres([membreFactice(900, 'Moi'), membreFactice(2, 'Autre'), membreFactice(3, 'Tiers')]),
    block: [],
    passageEcart: [],
    passageRencontre: [{
      id: RENCONTRE, ...pairePassage(ME, AUTRE), dernierMessageAt: new Date('2026-12-01T10:00:00Z'),
      luParA: null, luParB: null, nbMessages: 2, aEcritA: true, aEcritB: true,
    }],
    passageMessage: [{ id: id(601), rencontreId: RENCONTRE, auteurId: ME, texte: 'Bonjour', createdAt: new Date('2026-12-01T10:00:00Z') }],
    passagePouce: [],
    siteConfig: [{ id: 'singleton', passageSeuilPouce: 5, passageQuotaCooptation: 3 }],
    bannedWord: [],
    report: [],
  };
  base = creerBase(donnees);
  invaliderReglagesPassage();
}

const en = (qui: string) => mockGetServerSession.mockResolvedValue({ user: { id: qui } });

function ecart(corps: unknown) {
  return ecarter(new NextRequest('http://x/api/passage/ecarts', {
    method: 'POST',
    body: typeof corps === 'string' ? corps : JSON.stringify(corps),
    headers: { 'Content-Type': 'application/json' },
  }));
}

/** Les voisins que `qui` voit en entrant dans le Passage. */
async function voisinsDe(qui: string): Promise<string[]> {
  en(qui);
  const res = await entree();
  expect(res.status).toBe(200);
  const json = await res.json();
  return json.quartiers.flatMap((q: { voisins: Array<{ id: string }> }) => q.voisins.map((v) => v.id));
}

async function nonLuesDe(qui: string): Promise<string[]> {
  en(qui);
  return (await (await entree()).json()).rencontresNonLues;
}

async function croise(qui: string, cible: string): Promise<number> {
  en(qui);
  return (await croiserGET(new NextRequest(`http://x/api/passage/croiser?jeton=${encodeURIComponent(emettreJeton(cible)!)}`))).status;
}

async function ecrit(qui: string, cible: string): Promise<number> {
  en(qui);
  return (await envoyerPOST(new NextRequest('http://x/api/passage/messages', {
    method: 'POST',
    body: JSON.stringify({ voisinId: cible, texte: 'Encore moi' }),
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.7' },
  }))).status;
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('NEXTAUTH_SECRET', 'secret-factice-de-test-ecarts');
  taches = [];
  en(ME);
  mockGarde.mockResolvedValue(null);
  mockRateLimit.mockResolvedValue({ success: true, remaining: 59, resetAt: Date.now() + 60_000 });
  mockTrigger.mockResolvedValue(undefined);
  mockPush.mockResolvedValue(undefined);
  monter();
});

describe('accès', () => {
  it('gardeFeature passe en premier : coupé, 403 sans lire la session ni écrire', async () => {
    mockGarde.mockResolvedValue(Response.json({ error: 'feature_disabled', feature: 'passage' }, { status: 403 }));
    const res = await ecart({ voisinId: AUTRE });
    expect(mockGarde).toHaveBeenCalledWith('passage');
    expect(res.status).toBe(403);
    expect(mockGetServerSession).not.toHaveBeenCalled();
    expect(donnees.passageEcart).toHaveLength(0);
  });

  it('401 sans session', async () => {
    mockGetServerSession.mockResolvedValue(null);
    expect((await ecart({ voisinId: AUTRE })).status).toBe(401);
    expect(donnees.passageEcart).toHaveLength(0);
  });

  it('429 au plafond, par compte, et rien d’écrit', async () => {
    mockRateLimit.mockResolvedValue({ success: false, remaining: 0, resetAt: Date.now() });
    expect((await ecart({ voisinId: AUTRE })).status).toBe(429);
    expect(mockRateLimit.mock.calls[0][0]).toContain(ME);
    expect(donnees.passageEcart).toHaveLength(0);
  });

  it.each([
    ['JSON illisible', '{pas du json'],
    ['voisin qui n’est pas un UUID', { voisinId: 'abc' }],
    ['voisin absent', {}],
    ['auteur forgé dans le corps', { voisinId: AUTRE, auteurId: TIERS }],
  ])('400 : %s, rien d’écrit', async (_nom, corps) => {
    expect((await ecart(corps)).status).toBe(400);
    expect(donnees.passageEcart).toHaveLength(0);
  });
});

describe('écriture', () => {
  it('204 sans corps, et l’écart est écrit de moi vers l’autre', async () => {
    const res = await ecart({ voisinId: AUTRE });
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
    expect(donnees.passageEcart).toEqual([expect.objectContaining({ auteurId: ME, cibleId: AUTRE })]);
  });

  it('idempotent : deux fois, deux 204, une seule ligne', async () => {
    expect((await ecart({ voisinId: AUTRE })).status).toBe(204);
    expect((await ecart({ voisinId: AUTRE })).status).toBe(204);
    expect(donnees.passageEcart).toHaveLength(1);
  });

  it('l’autre m’a déjà écarté : mon écart s’ajoute, le sien reste', async () => {
    donnees.passageEcart.push({ auteurId: AUTRE, cibleId: ME });
    expect((await ecart({ voisinId: AUTRE })).status).toBe(204);
    expect(donnees.passageEcart).toHaveLength(2);
  });

  it.each([
    ['soi-même', ME],
    ['un compte qui n’existe pas', INCONNU],
  ])('%s : la même réponse, et rien d’écrit', async (_nom, cible) => {
    const reference = await ecart({ voisinId: AUTRE });
    donnees.passageEcart.splice(0);
    const res = await ecart({ voisinId: cible });
    expect(res.status).toBe(reference.status);
    expect(await res.text()).toBe('');
    expect([...res.headers.keys()].sort()).toEqual([...reference.headers.keys()].sort());
    expect(donnees.passageEcart).toHaveLength(0);
  });

  it('n’efface rien : la rencontre et ses mots restent, pour un signalement', async () => {
    await ecart({ voisinId: AUTRE });
    expect(donnees.passageRencontre).toHaveLength(1);
    expect(donnees.passageMessage).toHaveLength(1);
  });
});

describe('silencieux : la cible n’en sait rien', () => {
  it('aucune notification, aucun événement, aucune autre table touchée', async () => {
    const avant = JSON.stringify({ ...donnees, passageEcart: [] });
    await ecart({ voisinId: AUTRE });
    await Promise.all(taches);
    expect(mockTrigger).not.toHaveBeenCalled();
    expect(mockPush).not.toHaveBeenCalled();
    expect(mockPushAdmins).not.toHaveBeenCalled();
    expect(JSON.stringify({ ...donnees, passageEcart: [] })).toBe(avant);
  });

  it('l’entrée de la cible ne nomme pas l’écart', async () => {
    await ecart({ voisinId: AUTRE });
    en(AUTRE);
    const texte = await (await entree()).text();
    expect(texte).not.toMatch(/[ée]cart/i);
  });
});

describe('réciproque à la lecture, dans les deux sens', () => {
  it('avant l’écart, les deux se voient, se croisent et peuvent s’écrire (témoin)', async () => {
    expect(await voisinsDe(ME)).toContain(AUTRE);
    expect(await voisinsDe(AUTRE)).toContain(ME);
    expect(await croise(ME, AUTRE)).toBe(200);
    expect(await croise(AUTRE, ME)).toBe(200);
    expect(await nonLuesDe(AUTRE)).toEqual([RENCONTRE]);
  });

  it('après l’écart : invisibles l’un à l’autre à l’entrée, le tiers reste visible', async () => {
    await ecart({ voisinId: AUTRE });
    const deMoi = await voisinsDe(ME);
    const deLui = await voisinsDe(AUTRE);
    expect(deMoi).not.toContain(AUTRE);
    expect(deLui).not.toContain(ME);
    expect(deMoi).toContain(TIERS);
    expect(deLui).toContain(TIERS);
  });

  it('après l’écart : le mot en attente ne reste pas en pastille chez la cible', async () => {
    await ecart({ voisinId: AUTRE });
    expect(await nonLuesDe(AUTRE)).toEqual([]);
  });

  it('après l’écart : croiser donne 404 dans les deux sens', async () => {
    await ecart({ voisinId: AUTRE });
    expect(await croise(ME, AUTRE)).toBe(404);
    expect(await croise(AUTRE, ME)).toBe(404);
  });

  it('après l’écart : aucun mot ne part, dans un sens ni dans l’autre', async () => {
    await ecart({ voisinId: AUTRE });
    expect(await ecrit(ME, AUTRE)).toBe(404);
    expect(await ecrit(AUTRE, ME)).toBe(404);
    expect(donnees.passageMessage).toHaveLength(1);
  });
});
