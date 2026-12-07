// @vitest-environment node
/**
 * Garde — rien de privé ne sort du Passage (spec 014, US1, securite.md P3/P4,
 * contrat « règle commune n° 5 »).
 *
 * Sur le modèle de `city-label-never-leaks` : chaque membre de la base factice
 * porte des **sentinelles** dans ses champs privés (date d'accueil, ville,
 * source de position, coordonnées, avancement du parcours, retrait). La
 * réponse sérialisée de chaque route du Passage ne doit contenir ni la
 * sentinelle, ni le nom de la clé, ni `distanceKm`, `lat`, `lng`. La base
 * honore `select` : une route qui lit large n'est protégée que par sa liste
 * blanche de sortie, et c'est elle que ce test éprouve.
 *
 * Un détecteur qui ne détecte rien est pire que pas de détecteur : le dernier
 * bloc l'éprouve sur des réponses volontairement fautives, et le test
 * « positif » exige que la réponse contienne bien les voisins (sinon une
 * route vide passerait la garde).
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { readdirSync, readFileSync, statSync } from 'node:fs';
import { join } from 'node:path';
import { creerBase, idFactice as id, membreFactice, pairePassage, tablesDeMembres, type Ligne } from '@/lib/passage/__tests__/fausse-base';

const VILLE = 'SENTINELLE-VILLE';
const SOURCE = 'SENTINELLE-SOURCE';
const LAT = 48.123456;
const LNG = 2.654321;
const ETAPE = 4242;
const ACCUEIL = new Date('2003-04-05T06:07:08.000Z');
const RETRAIT_PSEUDO = 'SENTINELLE-RETRAIT';
const TEXTE = 'Un mot sans histoire';

const mockGetServerSession = vi.fn();
vi.mock('next-auth', () => ({ __esModule: true, default: vi.fn(), getServerSession: mockGetServerSession }));
vi.mock('@/lib/auth', () => ({ __esModule: true, authOptions: {} }));
vi.mock('@/lib/features-server', () => ({ __esModule: true, gardeFeature: async () => null }));
vi.mock('@/lib/rate-limit', () => ({
  __esModule: true,
  rateLimit: async () => ({ success: true, remaining: 9, resetAt: Date.now() + 1000 }),
  limits: new Proxy({}, { get: () => ({ limit: 100, windowMs: 60_000 }) }),
}));
let base = creerBase();
vi.mock('@/lib/db', () => ({ __esModule: true, getDb: () => base }));
const mockTrigger = vi.fn();
vi.mock('@/lib/pusher', () => ({ __esModule: true, pusher: { trigger: mockTrigger }, getUserChannel: (u: string) => `private-user-${u}` }));
const mockPush = vi.fn();
vi.mock('@/lib/push/server', async (importOriginal) => ({ ...(await importOriginal<typeof import('@/lib/push/server')>()), sendPushToUser: mockPush }));
vi.mock('@/lib/fraude/lexique', () => ({ __esModule: true, signalerLexique: async () => {} }));
let taches: Promise<unknown>[] = [];
vi.mock('next/server', async (importOriginal) => ({ ...(await importOriginal<typeof import('next/server')>()), after: (t: () => unknown) => { taches.push(Promise.resolve().then(t)); } }));

const { invaliderReglagesPassage } = await import('@/lib/passage/reglages');

const ME = id(900);
const AUTRE = id(2);
const RENCONTRE = id(500);

/** Les clés que le Passage ne sérialise jamais, quelle que soit leur valeur. */
const CLES_INTERDITES = [
  'distanceKm', 'distance', 'lat', 'lng', 'latitude', 'longitude', 'lastKnownLat', 'lastKnownLng', 'lastGeolocAt',
  'cityLabel', 'positionSource', 'onboardingStep', 'retraitAt', 'accueilAt', 'accueilPar', 'isBanned', 'lastSeenAt',
  'profileSignals', 'nbMessages', 'userA', 'userB', 'auteurId',
];

/** Toutes les clés d'un JSON, à n'importe quelle profondeur. */
function cles(valeur: unknown, sortie = new Set<string>()): Set<string> {
  if (Array.isArray(valeur)) valeur.forEach((v) => cles(v, sortie));
  else if (valeur && typeof valeur === 'object') {
    for (const [k, v] of Object.entries(valeur)) { sortie.add(k); cles(v, sortie); }
  }
  return sortie;
}

/** Les fuites trouvées dans un texte JSON : liste vide = rien ne fuit. */
export function fuites(texte: string): string[] {
  const trouvees: string[] = [];
  const present = cles(JSON.parse(texte));
  for (const c of CLES_INTERDITES) if (present.has(c)) trouvees.push(`clé ${c}`);
  for (const [nom, motif] of [
    ['ville', VILLE], ['source de position', SOURCE], ['latitude', String(LAT)], ['longitude', String(LNG)],
    ['date d’accueil', '2003-04-05'], ['membre en retrait', RETRAIT_PSEUDO],
  ] as const) if (texte.includes(motif)) trouvees.push(`valeur ${nom}`);
  if (new RegExp(`[:\\[,]${ETAPE}[,}\\]]`).test(texte)) trouvees.push('valeur onboardingStep');
  return trouvees;
}

function monter() {
  const prives = { accueilAt: ACCUEIL };
  const membres = [
    membreFactice(900, 'Moi', prives),
    membreFactice(2, 'Camille', prives),
    membreFactice(3, 'Dominique', prives),
    membreFactice(4, RETRAIT_PSEUDO, { ...prives, retraitAt: new Date() }),
  ];
  // Les champs privés du profil, sur TOUS les membres.
  for (const m of membres) Object.assign(m.profile as Ligne, { cityLabel: VILLE, positionSource: SOURCE, lastKnownLat: LAT, lastKnownLng: LNG, onboardingStep: ETAPE });
  const { userA, userB } = pairePassage(ME, AUTRE);
  const dernier = new Date();
  base = creerBase({
    ...tablesDeMembres(membres),
    block: [],
    passageEcart: [],
    passageRencontre: [{ id: RENCONTRE, userA, userB, dernierMessageAt: dernier, luParA: null, luParB: null, nbMessages: 3, aEcritA: true, aEcritB: true }],
    passageMessage: [{ id: id(601), rencontreId: RENCONTRE, auteurId: AUTRE, texte: 'Bonjour', createdAt: dernier }],
    passagePouce: [],
    siteConfig: [{ id: 'singleton', passageSeuilPouce: 5, passageQuotaCooptation: 3 }],
    bannedWord: [],
    report: [],
  });
  invaliderReglagesPassage();
}

beforeEach(() => {
  vi.clearAllMocks();
  taches = [];
  mockGetServerSession.mockResolvedValue({ user: { id: ME } });
  mockTrigger.mockResolvedValue(undefined);
  mockPush.mockResolvedValue(undefined);
  monter();
});

describe('aucune route du Passage ne laisse fuir un champ privé', () => {
  it('GET /api/passage', async () => {
    const { GET } = await import('@/app/api/passage/route');
    const res = await GET();
    expect(res.status).toBe(200);
    const texte = await res.text();
    expect(texte).toContain('Camille'); // positif : la réponse n'est pas vide
    expect(texte).toContain('Dominique');
    expect(texte).not.toContain(RETRAIT_PSEUDO);
    expect(fuites(texte)).toEqual([]);
  });

  it('GET /api/passage, quand le lecteur est candidat', async () => {
    (base.user.lignes[0] as Ligne).accueilAt = null;
    const { GET } = await import('@/app/api/passage/route');
    const texte = await (await GET()).text();
    expect(JSON.parse(texte).moi.candidat).toBe(true);
    expect(fuites(texte)).toEqual([]);
  });

  it('POST /api/passage/messages, réponse et effets après réponse', async () => {
    const { POST } = await import('@/app/api/passage/messages/route');
    const res = await POST(new NextRequest('http://x/api/passage/messages', {
      method: 'POST', body: JSON.stringify({ voisinId: AUTRE, texte: TEXTE }), headers: { 'Content-Type': 'application/json' },
    }));
    expect(res.status).toBe(201);
    const texte = await res.text();
    expect(texte).toContain(TEXTE);
    expect(fuites(texte)).toEqual([]);
    await Promise.all(taches);
    expect(mockTrigger).toHaveBeenCalled(); // positif : les effets ont eu lieu
    const effets = JSON.stringify([mockTrigger.mock.calls, mockPush.mock.calls]);
    expect(effets).not.toContain(TEXTE);
    expect(fuites(JSON.stringify({ effets }))).toEqual([]);
  });

  it('PUT /api/passage/avatar', async () => {
    const { PUT } = await import('@/app/api/passage/avatar/route');
    const res = await PUT(new NextRequest('http://x/api/passage/avatar', {
      method: 'PUT', body: JSON.stringify({ config: { v: 2, mo: 2, al: 1 }, phrase: TEXTE }), headers: { 'Content-Type': 'application/json' },
    }));
    expect(res.status).toBe(200);
    const texte = await res.text();
    expect(texte).toContain(TEXTE); // positif : la réponse n'est pas vide
    expect(fuites(texte)).toEqual([]);
  });

  it('GET /api/passage/croiser', async () => {
    vi.stubEnv('NEXTAUTH_SECRET', 'secret-factice-de-garde');
    try {
      const jeton = (await import('@/lib/passage/jeton')).emettreJeton(AUTRE);
      const { GET } = await import('@/app/api/passage/croiser/route');
      const res = await GET(new NextRequest(`http://x/api/passage/croiser?jeton=${jeton}`));
      expect(res.status).toBe(200);
      const texte = await res.text();
      expect(texte).toContain(AUTRE); // positif : le voisin est résolu
      expect(texte).toContain('palier');
      expect(fuites(texte)).toEqual([]);
    } finally {
      vi.unstubAllEnvs();
    }
  });

  it('POST /api/passage/pouces : la réponse ne dit rien du pouce', async () => {
    const { POST } = await import('@/app/api/passage/pouces/route');
    const res = await POST(new NextRequest('http://x/api/passage/pouces', {
      method: 'POST', body: JSON.stringify({ rencontreId: RENCONTRE }), headers: { 'Content-Type': 'application/json' },
    }));
    // Le seuil de la base factice (5) n'est pas atteint (3 messages) : refus, lui aussi muet.
    expect(res.status).toBe(400);
    expect(JSON.parse(await res.text())).toEqual({ error: 'trop_tot' });

    (base.passageRencontre.lignes[0] as Ligne).nbMessages = 6;
    const ok = await POST(new NextRequest('http://x/api/passage/pouces', {
      method: 'POST', body: JSON.stringify({ rencontreId: RENCONTRE }), headers: { 'Content-Type': 'application/json' },
    }));
    expect(ok.status).toBe(201);
    const texte = await ok.text();
    expect(JSON.parse(texte)).toEqual({ ok: true });
    expect(base.passagePouce.lignes).toHaveLength(1); // positif : le pouce est écrit
    expect(fuites(texte)).toEqual([]);
    expect(texte).not.toMatch(/cooptation|motif|quota/);
  });

  it('POST /api/passage/signalements : la réponse ne nomme pas la personne signalée', async () => {
    const { POST } = await import('@/app/api/passage/signalements/route');
    const res = await POST(new NextRequest('http://x/api/passage/signalements', {
      method: 'POST', body: JSON.stringify({ rencontreId: RENCONTRE, motif: 'spam' }), headers: { 'Content-Type': 'application/json' },
    }));
    expect(res.status).toBe(201);
    const texte = await res.text();
    expect(JSON.parse(texte)).toEqual({ ok: true });
    expect(base.report.lignes).toHaveLength(1); // positif : le signalement est écrit
    expect(fuites(texte)).toEqual([]);
    expect(texte).not.toContain(AUTRE);
  });

  it('POST /api/passage/ecarts : 204 sans corps', async () => {
    const { POST } = await import('@/app/api/passage/ecarts/route');
    const res = await POST(new NextRequest('http://x/api/passage/ecarts', {
      method: 'POST', body: JSON.stringify({ voisinId: AUTRE }), headers: { 'Content-Type': 'application/json' },
    }));
    expect(res.status).toBe(204);
    expect(await res.text()).toBe('');
    expect(base.passageEcart.lignes).toHaveLength(1); // positif : l'écart est écrit
  });

  it('GET /api/passage/rencontres/[id]', async () => {
    const { GET } = await import('@/app/api/passage/rencontres/[id]/route');
    const res = await GET(new NextRequest(`http://x/api/passage/rencontres/${RENCONTRE}`), { params: Promise.resolve({ id: RENCONTRE }) });
    expect(res.status).toBe(200);
    const texte = await res.text();
    expect(texte).toContain('Bonjour');
    expect(fuites(texte)).toEqual([]);
  });
});

describe('le détecteur mord : une réponse fautive est attrapée', () => {
  it.each([
    ['cityLabel', JSON.stringify({ quartiers: [{ voisins: [{ pseudo: 'x', cityLabel: VILLE }] }] }), 'clé cityLabel'],
    ['cityLabel sous un autre nom', JSON.stringify({ ou: VILLE }), 'valeur ville'],
    ['distanceKm', JSON.stringify({ voisins: [{ distanceKm: 3 }] }), 'clé distanceKm'],
    ['lat / lng', JSON.stringify({ v: { lat: 1, lng: 2 } }), 'clé lat'],
    ['coordonnée sous un autre nom', JSON.stringify({ v: { position: [LAT, 1] }, x: String(LAT) }), 'valeur latitude'],
    ['accueilAt', JSON.stringify({ moi: { accueilAt: '2003-04-05T06:07:08.000Z' } }), 'clé accueilAt'],
    ['onboardingStep', JSON.stringify({ moi: { etape: ETAPE } }), 'valeur onboardingStep'],
    ['positionSource', JSON.stringify({ a: { positionSource: 'city' } }), 'clé positionSource'],
    ['retraitAt', JSON.stringify({ a: { retraitAt: null } }), 'clé retraitAt'],
  ])('%s', (_nom, json, attendu) => {
    expect(fuites(json)).toContain(attendu);
  });

  it('laisse passer une réponse propre', () => {
    expect(fuites(JSON.stringify({ moi: { candidat: true }, quartiers: [{ palier: 'tout_pres', voisins: [] }] }))).toEqual([]);
  });
});

describe('chaque route du Passage est couverte par cette garde', () => {
  it('toute route sous src/app/api/passage figure ci-dessus', () => {
    const source = readFileSync(__filename, 'utf8');
    const racine = join(process.cwd(), 'src', 'app', 'api', 'passage');
    const manquantes: string[] = [];
    const parcourir = (dir: string) => {
      for (const nom of readdirSync(dir)) {
        const chemin = join(dir, nom);
        if (statSync(chemin).isDirectory()) { if (nom !== '__tests__') parcourir(chemin); continue; }
        if (nom !== 'route.ts') continue;
        const rel = chemin.slice(racine.length - 'passage'.length).replace(/\\/g, '/').replace(/\/route\.ts$/, '');
        if (!source.includes(`'@/app/api/${rel}/route'`)) manquantes.push(rel);
      }
    };
    parcourir(racine);
    expect(manquantes).toEqual([]);
  });
});
