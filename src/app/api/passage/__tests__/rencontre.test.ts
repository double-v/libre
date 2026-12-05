// @vitest-environment node
/**
 * GET /api/passage/rencontres/[id] — relire une rencontre (spec 014, US1).
 *
 * Un non-membre reçoit une 404, jamais une 403 qui révélerait que la
 * rencontre existe. La lecture marque la rencontre comme lue pour le lecteur,
 * et `peutDonnerPouce` se calcule ici, jamais côté client.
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
vi.mock('@/lib/rate-limit', () => ({ __esModule: true, rateLimit: mockRateLimit, limits: { api: { limit: 60, windowMs: 60_000 } } }));

let base = creerBase();
vi.mock('@/lib/db', () => ({ __esModule: true, getDb: () => base }));

const { invaliderReglagesPassage } = await import('@/lib/passage/reglages');
const { GET } = await import('@/app/api/passage/rencontres/[id]/route');

const ME = id(900);
const AUTRE = id(2);
const TIERS = id(3);
const RENCONTRE = id(500);
const { userA, userB } = pairePassage(ME, AUTRE);
const MOI_EST_A = userA === ME;

let donnees: Record<string, Ligne[]>;

function monter(rencontre: Ligne = {}, extra: Partial<Record<string, Ligne[]>> = {}, seuil = 5) {
  donnees = {
    ...tablesDeMembres([membreFactice(900, 'Moi'), membreFactice(2, 'Autre'), membreFactice(3, 'Tiers')]),
    passageRencontre: [{ id: RENCONTRE, userA, userB, dernierMessageAt: new Date('2026-12-01T10:00:00Z'), luParA: null, luParB: null, nbMessages: 5, aEcritA: true, aEcritB: true, ...rencontre }],
    passageMessage: [
      { id: id(601), rencontreId: RENCONTRE, auteurId: AUTRE, texte: 'Bonjour', createdAt: new Date('2026-12-01T09:00:00Z') },
      { id: id(602), rencontreId: RENCONTRE, auteurId: ME, texte: 'Bonjour à toi', createdAt: new Date('2026-12-01T10:00:00Z') },
    ],
    passagePouce: [],
    siteConfig: [{ id: 'singleton', passageSeuilPouce: seuil, passageQuotaCooptation: 3 }],
    ...extra,
  };
  base = creerBase(donnees);
  invaliderReglagesPassage();
}

const lire = (rencontreId = RENCONTRE) =>
  GET(new NextRequest(`http://x/api/passage/rencontres/${rencontreId}`), { params: Promise.resolve({ id: rencontreId }) });

beforeEach(() => {
  vi.clearAllMocks();
  mockGetServerSession.mockResolvedValue({ user: { id: ME } });
  mockGarde.mockResolvedValue(null);
  mockRateLimit.mockResolvedValue({ success: true, remaining: 59, resetAt: Date.now() + 60_000 });
  monter();
});

describe('accès', () => {
  it('gardeFeature passe en premier : coupé, 403 sans lire la session', async () => {
    mockGarde.mockResolvedValue(Response.json({ error: 'feature_disabled', feature: 'passage' }, { status: 403 }));
    const res = await lire();
    expect(mockGarde).toHaveBeenCalledWith('passage');
    expect(res.status).toBe(403);
    expect(mockGetServerSession).not.toHaveBeenCalled();
  });

  it('401 sans session', async () => {
    mockGetServerSession.mockResolvedValue(null);
    expect((await lire()).status).toBe(401);
  });

  it('429 au plafond', async () => {
    mockRateLimit.mockResolvedValue({ success: false, remaining: 0, resetAt: Date.now() });
    expect((await lire()).status).toBe(429);
  });

  it('un non-membre reçoit une 404, identique à celle d’une rencontre inexistante, et rien n’est marqué lu', async () => {
    mockGetServerSession.mockResolvedValue({ user: { id: TIERS } });
    const reelle = await lire();
    const absente = await lire(id(777));
    expect(reelle.status).toBe(404);
    expect(absente.status).toBe(404);
    const [a, b] = [await reelle.json(), await absente.json()];
    expect(a).toEqual(b);
    expect(a).toEqual({ error: 'introuvable' });
    expect(donnees.passageRencontre[0].luParA).toBeNull();
    expect(donnees.passageRencontre[0].luParB).toBeNull();
  });

  it('un identifiant qui n’est pas un UUID : 404, pas une erreur serveur', async () => {
    expect((await lire('pas-un-uuid')).status).toBe(404);
  });
});

describe('un lien rompu ferme la rencontre (US1-5)', () => {
  const cas: Array<[string, Partial<Record<string, Ligne[]>>]> = [
    ['je l’ai bloqué', { block: [{ blockerId: ME, blockedId: AUTRE }] }],
    ['il m’a bloqué', { block: [{ blockerId: AUTRE, blockedId: ME }] }],
    ['j’ai choisi de ne plus le croiser', { passageEcart: [{ auteurId: ME, cibleId: AUTRE }] }],
    ['il a choisi de ne plus me croiser', { passageEcart: [{ auteurId: AUTRE, cibleId: ME }] }],
  ];
  it.each(cas)('%s : 404 « introuvable », mots illisibles, rien de marqué lu', async (_nom, extra) => {
    monter({}, extra);
    const r = await lire();
    expect(r.status).toBe(404);
    expect(await r.json()).toEqual({ error: 'introuvable' });
    expect(donnees.passageRencontre[0].luParA).toBeNull();
    expect(donnees.passageRencontre[0].luParB).toBeNull();
  });

  it.each([
    ['l’autre ne cherche plus mon genre', membreFactice(2, 'Autre', {}, { searchGenders: ['homme'] }), membreFactice(900, 'Moi')],
    ['je ne cherche plus le sien', membreFactice(2, 'Autre'), membreFactice(900, 'Moi', {}, { searchGenders: ['homme'] })],
  ])('%s (réciprocité, spec 008) : 404, la rencontre se ferme comme la scène', async (_nom, autre, moi) => {
    monter({}, tablesDeMembres([moi, autre, membreFactice(3, 'Tiers')]));
    const r = await lire();
    expect(r.status).toBe(404);
    expect(await r.json()).toEqual({ error: 'introuvable' });
  });

  it.each([
    ['banni', { isBanned: true }],
    ['en retrait', { retraitAt: new Date() }],
  ])('l’autre est %s : 404, ses mots ne restent pas lisibles', async (_nom, surcharge) => {
    monter({}, tablesDeMembres([membreFactice(900, 'Moi'), membreFactice(2, 'Autre', surcharge), membreFactice(3, 'Tiers')]));
    const r = await lire();
    expect(r.status).toBe(404);
  });
});

describe('lecture', () => {
  it('renvoie les messages du plus ancien au plus récent, avec deMoi et sans identifiant d’auteur', async () => {
    const json = await (await lire()).json();
    expect(json.messages.map((m: Ligne) => m.texte)).toEqual(['Bonjour', 'Bonjour à toi']);
    expect(json.messages.map((m: Ligne) => m.deMoi)).toEqual([false, true]);
    for (const m of json.messages) expect(Object.keys(m).sort()).toEqual(['createdAt', 'deMoi', 'id', 'texte']);
  });

  it('ne renvoie que les 100 derniers messages, toujours dans l’ordre', async () => {
    const beaucoup = Array.from({ length: 120 }, (_, i) => ({
      id: id(1000 + i), rencontreId: RENCONTRE, auteurId: i % 2 ? ME : AUTRE, texte: `m${i}`, createdAt: new Date(Date.UTC(2026, 10, 1, 0, i)),
    }));
    monter({}, { passageMessage: beaucoup });
    const json = await (await lire()).json();
    expect(json.messages).toHaveLength(100);
    expect(json.messages[0].texte).toBe('m20');
    expect(json.messages[99].texte).toBe('m119');
  });

  it('marque la rencontre comme lue pour le lecteur seulement', async () => {
    await lire();
    const r = donnees.passageRencontre[0];
    const dernier = (r.dernierMessageAt as Date).getTime();
    const [miens, autres] = MOI_EST_A ? [r.luParA, r.luParB] : [r.luParB, r.luParA];
    expect((miens as Date).getTime()).toBe(dernier);
    expect(autres).toBeNull();
  });

  it('un lecteur de l’autre côté marque son côté', async () => {
    mockGetServerSession.mockResolvedValue({ user: { id: AUTRE } });
    await lire();
    const r = donnees.passageRencontre[0];
    const dernier = (r.dernierMessageAt as Date).getTime();
    const [siens, autres] = MOI_EST_A ? [r.luParB, r.luParA] : [r.luParA, r.luParB];
    expect((siens as Date).getTime()).toBe(dernier);
    expect(autres).toBeNull();
  });

  it('ne renvoie ni le compteur de messages ni les drapeaux d’écriture', async () => {
    const texte = await (await lire()).text();
    expect(Object.keys(JSON.parse(texte)).sort()).toEqual(['messages', 'peutDonnerPouce', 'pouceDonne']);
    expect(texte).not.toMatch(/nbMessages|aEcrit|luPar|userA|userB/);
  });
});

describe('peutDonnerPouce, calculé par le serveur', () => {
  it('vrai quand le seuil est atteint, que chacun a écrit et que je n’ai pas donné de pouce', async () => {
    expect(await (await lire()).json()).toMatchObject({ peutDonnerPouce: true, pouceDonne: false });
  });

  it('faux sous le seuil', async () => {
    monter({ nbMessages: 4 });
    expect((await (await lire()).json()).peutDonnerPouce).toBe(false);
  });

  it('le seuil est le réglage, pas une constante', async () => {
    monter({ nbMessages: 4 }, {}, 4);
    expect((await (await lire()).json()).peutDonnerPouce).toBe(true);
    monter({ nbMessages: 8 }, {}, 9);
    expect((await (await lire()).json()).peutDonnerPouce).toBe(false);
  });

  it('faux quand un seul côté a écrit, même au-dessus du seuil', async () => {
    monter({ nbMessages: 12, aEcritA: true, aEcritB: false });
    expect((await (await lire()).json()).peutDonnerPouce).toBe(false);
    monter({ nbMessages: 12, aEcritA: false, aEcritB: true });
    expect((await (await lire()).json()).peutDonnerPouce).toBe(false);
  });

  it('faux une fois le pouce donné, et pouceDonne le dit', async () => {
    monter({}, { passagePouce: [{ id: id(700), rencontreId: RENCONTRE, donneurId: ME, receveurId: AUTRE, cooptation: true, motif: null }] });
    expect(await (await lire()).json()).toMatchObject({ peutDonnerPouce: false, pouceDonne: true });
  });

  it('le pouce de l’autre ne compte pas comme le mien', async () => {
    monter({}, { passagePouce: [{ id: id(701), rencontreId: RENCONTRE, donneurId: AUTRE, receveurId: ME, cooptation: false, motif: 'quota' }] });
    expect(await (await lire()).json()).toMatchObject({ peutDonnerPouce: true, pouceDonne: false });
  });

  it('ne trahit pas si le pouce de l’autre était une cooptation', async () => {
    monter({}, { passagePouce: [{ id: id(702), rencontreId: RENCONTRE, donneurId: AUTRE, receveurId: ME, cooptation: true, motif: 'receveur_accueilli' }] });
    const res = await lire();
    expect(res.status).toBe(200);
    const texte = await res.text();
    expect(JSON.parse(texte)).toMatchObject({ pouceDonne: false });
    expect(texte).not.toMatch(/cooptation|motif|receveur_accueilli/);
  });
});
