// @vitest-environment node
/**
 * GET /api/passage/croiser — résoudre un jeton de présence (spec 014, US4,
 * FR-006, contrat api.md, securite.md P13/P14/P17, T052).
 *
 * Tests hostiles : la route est un oracle potentiel. Si un incompatible, un
 * bloqué ou un écarté obtenait une réponse différente de celle d'un jeton
 * forgé (statut, corps, en-têtes), il saurait qu'une personne précise est en
 * ligne. Tous ces cas sont donc comparés **octet à octet** à une même 404 de
 * référence. Données fictives, base factice qui évalue `where`, vrai jeton
 * sous un secret factice.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { NextRequest, NextResponse } from 'next/server';
import { creerBase, idFactice as id, ilYaJours, membreFactice, tablesDeMembres, type Ligne } from '@/lib/passage/__tests__/fausse-base';
import { emettreJeton, DUREE_JETON_MS } from '@/lib/passage/jeton';
import { palierEntre } from '@/lib/passage/quartiers';

const mockGetServerSession = vi.fn();
vi.mock('next-auth', () => ({ __esModule: true, default: vi.fn(), getServerSession: mockGetServerSession }));
vi.mock('@/lib/auth', () => ({ __esModule: true, authOptions: {} }));

const mockGarde = vi.fn();
vi.mock('@/lib/features-server', () => ({ __esModule: true, gardeFeature: mockGarde }));

const mockRateLimit = vi.fn();
vi.mock('@/lib/rate-limit', () => ({
  __esModule: true,
  rateLimit: mockRateLimit,
  limits: { api: { limit: 60, windowMs: 60_000 }, passageCroiser: { limit: 60, windowMs: 60_000 } },
}));

let base = creerBase();
vi.mock('@/lib/db', () => ({ __esModule: true, getDb: () => base }));

const { GET } = await import('@/app/api/passage/croiser/route');

const SECRET = 'secret-factice-de-test-croiser';
const ME = id(900);
const VOISIN = id(2);
const LOINTAIN = id(20);
const INCOMPATIBLE = id(3);
const BLOQUE = id(4);
const ECARTE = id(5);
const INACTIF = id(6);
const BANNI = id(7);
const BLOQUANT = id(8);
const ECARTANT = id(9);
const RETIRE = id(10);
const CANDIDAT = id(11);
const ME_CHERCHE_PAS = id(12);
const INVISIBLE = id(13);
const INCONNU = id(999);

function monter(moi: Ligne = {}) {
  const membres = [
    membreFactice(900, 'Moi', moi),
    membreFactice(2, 'Voisin'),
    membreFactice(20, 'Lointain', {}, { lat: 43.3, lng: 5.37 }),
    membreFactice(3, 'Incompatible', {}, { searchGenders: ['homme'] }),
    membreFactice(4, 'Bloque'),
    membreFactice(5, 'Ecarte'),
    membreFactice(6, 'Inactif', { lastSeenAt: ilYaJours(45) }),
    membreFactice(7, 'Banni', { isBanned: true }),
    membreFactice(8, 'Bloquant'),
    membreFactice(9, 'Ecartant'),
    membreFactice(10, 'Retire', { retraitAt: new Date() }),
    membreFactice(11, 'Candidat', { accueilAt: null }),
    membreFactice(12, 'Homme', {}, { genderIdentity: 'homme' }),
    membreFactice(13, 'Invisible', {}, { invisibleMode: true }),
  ];
  base = creerBase({
    ...tablesDeMembres(membres),
    block: [{ blockerId: ME, blockedId: BLOQUE }, { blockerId: BLOQUANT, blockedId: ME }],
    passageEcart: [{ auteurId: ME, cibleId: ECARTE }, { auteurId: ECARTANT, cibleId: ME }],
  });
}

function croiser(jeton: string | null): Promise<Response> {
  const url = jeton === null ? 'http://x/api/passage/croiser' : `http://x/api/passage/croiser?jeton=${encodeURIComponent(jeton)}`;
  return GET(new NextRequest(url));
}

function jetonDe(userId: string, t = Date.now()): string {
  const j = emettreJeton(userId, t);
  if (!j) throw new Error('jeton non émis');
  return j;
}

type Empreinte = { status: number; corps: string; type: string | null; cache: string | null };
async function empreinte(res: Response): Promise<Empreinte> {
  return { status: res.status, corps: await res.text(), type: res.headers.get('content-type'), cache: res.headers.get('cache-control') };
}

beforeEach(() => {
  vi.clearAllMocks();
  vi.stubEnv('NEXTAUTH_SECRET', SECRET);
  mockGetServerSession.mockResolvedValue({ user: { id: ME } });
  mockGarde.mockResolvedValue(null);
  mockRateLimit.mockResolvedValue({ success: true, remaining: 59, resetAt: Date.now() + 60_000 });
  monter();
});
afterEach(() => vi.unstubAllEnvs());

describe('un voisin compatible', () => {
  it('donne { voisinId, palier }, et rien d’autre', async () => {
    const res = await croiser(jetonDe(VOISIN));
    expect(res.status).toBe(200);
    const corps = await res.json();
    expect(corps).toEqual({ voisinId: VOISIN, palier: 'tout_pres' });
  });

  it('le palier est celui de la scène du lecteur, sans coordonnée ni distance', async () => {
    const res = await croiser(jetonDe(LOINTAIN));
    expect(res.status).toBe(200);
    const corps = await res.json();
    expect(Object.keys(corps).sort()).toEqual(['palier', 'voisinId']);
    expect(corps.palier).toBe(palierEntre({ lat: 48.86, lng: 2.35 }, { lat: 43.3, lng: 5.37 }));
    expect(corps.palier).not.toBe('tout_pres');
  });

  it('un candidat se croise aussi : le Passage est son espace', async () => {
    expect((await croiser(jetonDe(CANDIDAT))).status).toBe(200);
  });

  it('un lecteur candidat croise aussi', async () => {
    monter({ accueilAt: null });
    expect((await croiser(jetonDe(VOISIN))).status).toBe(200);
  });

  it('n’est pas mis en cache', async () => {
    const res = await croiser(jetonDe(VOISIN));
    expect(res.headers.get('cache-control')).toContain('no-store');
  });
});

describe('une 404 identique dans tous les autres cas (P13)', () => {
  const cas: [string, () => string | null][] = [
    ['jeton absent', () => null],
    ['jeton vide', () => ''],
    ['jeton forgé (aléatoire, bonne longueur)', () => Buffer.from(crypto.getRandomValues(new Uint8Array(52))).toString('base64url')],
    ['jeton altéré', () => { const j = jetonDe(VOISIN); return (j[5] === 'A' ? 'B' : 'A') + j.slice(1); }],
    ['jeton expiré', () => jetonDe(VOISIN, Date.now() - DUREE_JETON_MS - 1)],
    ['identifiant en clair', () => VOISIN],
    ['soi-même', () => jetonDe(ME)],
    ['membre inconnu', () => jetonDe(INCONNU)],
    ['incompatible (il ne me cherche pas)', () => jetonDe(INCOMPATIBLE)],
    ['bloqué par moi', () => jetonDe(BLOQUE)],
    ['qui m’a bloqué', () => jetonDe(BLOQUANT)],
    ['écarté par moi', () => jetonDe(ECARTE)],
    ['qui m’a écarté', () => jetonDe(ECARTANT)],
    ['inactif depuis plus de 30 jours', () => jetonDe(INACTIF)],
    ['banni', () => jetonDe(BANNI)],
    ['retiré', () => jetonDe(RETIRE)],
    // « Vous n'apparaîtrez plus … ni dans les passages proches » (Paramètres).
    ['en mode invisible', () => jetonDe(INVISIBLE)],
  ];

  let reference: Empreinte;
  beforeEach(async () => {
    reference = await empreinte(await croiser(Buffer.from(crypto.getRandomValues(new Uint8Array(52))).toString('base64url')));
  });

  it('la référence est une 404 « introuvable », non mise en cache', () => {
    expect(reference.status).toBe(404);
    expect(JSON.parse(reference.corps)).toEqual({ error: 'introuvable' });
    expect(reference.cache).toContain('no-store');
  });

  it.each(cas)('%s', async (_nom, fabriquer) => {
    const e = await empreinte(await croiser(fabriquer()));
    expect(e).toEqual(reference);
  });

  it('un jeton signé par une autre clé', async () => {
    const j = jetonDe(VOISIN);
    vi.stubEnv('NEXTAUTH_SECRET', 'une-autre-cle-factice');
    expect(await empreinte(await croiser(j))).toEqual(reference);
  });

  it('« je ne le cherche pas » : le lecteur qui ne cherche que des femmes ne croise pas un homme', async () => {
    monter({});
    base.profile.lignes.find((p) => p.userId === ME)!.searchGenders = ['femme'];
    expect(await empreinte(await croiser(jetonDe(ME_CHERCHE_PAS)))).toEqual(reference);
    // Contrôle : le même lecteur croise une femme.
    expect((await croiser(jetonDe(VOISIN))).status).toBe(200);
  });
});

describe('gardes', () => {
  it('Passage coupé : le refus de la garde, sans lire la base', async () => {
    mockGarde.mockResolvedValue(NextResponse.json({ error: 'feature_disabled', feature: 'passage' }, { status: 403 }));
    const lu = vi.spyOn(base.user, 'findUnique');
    const res = await croiser(jetonDe(VOISIN));
    expect(res.status).toBe(403);
    expect(mockGarde).toHaveBeenCalledWith('passage');
    expect(lu).not.toHaveBeenCalled();
  });

  it('sans session : 401', async () => {
    mockGetServerSession.mockResolvedValue(null);
    expect((await croiser(jetonDe(VOISIN))).status).toBe(401);
  });

  it('limiteur passageCroiser, par compte, avant de lire le jeton', async () => {
    mockRateLimit.mockResolvedValue({ success: false, remaining: 0, resetAt: Date.now() + 60_000 });
    const res = await croiser(jetonDe(VOISIN));
    expect(res.status).toBe(429);
    expect(mockRateLimit).toHaveBeenCalledWith(`passageCroiser:${ME}`, 60, 60_000);
  });

  it('un jeton très long est refusé en 404 sans lever', async () => {
    expect((await croiser('A'.repeat(5_000))).status).toBe(404);
  });
});
