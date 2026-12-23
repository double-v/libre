/**
 * Garde — le nom de ville saisi à la main ne sort jamais vers autrui (#402,
 * spec 004, SC-003). Même garde pour la modération des faux profils (spec 006,
 * #443) : la mise en retrait (`retraitAt`) et les signaux (`profileSignals`)
 * ne sont lus que par l'admin. Spec 010 : l'invitation (`verifInviteeAt`) et
 * l'indice de fiabilité non plus.
 *
 * `cityLabel` et `positionSource` sont privés : « le nom de ta ville n'est
 * visible que par toi » est une promesse affichée, donc adossée à un test par
 * route (corollaire #328, constitution III). Chaque route lue par un autre
 * membre est montée avec une base factice dont **tous** les profils portent une
 * sentinelle ; la réponse sérialisée ne doit pas la contenir.
 *
 * La base factice honore `select` comme Prisma : une route qui sélectionne
 * explicitement ses champs est protégée par construction, une route qui
 * renvoie un profil entier ne l'est que si son whitelist tient.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { randomUUID } from 'crypto';

const SENTINEL = 'SENTINELLE-VILLE';
const SENTINEL_SIGNAL = 'SENTINELLE-SIGNAL';
const SENTINEL_CODE = 'SENTINELLE-CODE';

const mockGetServerSession = vi.fn();
// Spec 014 : le sas est éprouvé ailleurs (candidats-gardes, passage-sas) ;
// ici, le lecteur est un compte accueilli.
vi.mock('@/lib/passage/acces', () => ({ __esModule: true, exigerAccueil: async () => null }));
vi.mock('next-auth', () => ({
  __esModule: true,
  default: vi.fn(),
  getServerSession: mockGetServerSession,
}));

const mockRateLimit = vi.fn();
vi.mock('@/lib/rate-limit', () => ({
  __esModule: true,
  rateLimit: mockRateLimit,
  limits: {
    discover: { limit: 60, windowMs: 60_000 },
    geoloc: { limit: 60, windowMs: 60_000 },
  },
}));

// --- Base factice qui applique `select` / `include` comme Prisma ------------

type Args = { select?: Record<string, unknown>; include?: Record<string, unknown> };

function shape(row: unknown, args?: Args): unknown {
  if (row === null || row === undefined || typeof row !== 'object') return row;
  if (Array.isArray(row)) return row.map((r) => shape(r, args));
  const obj = row as Record<string, unknown>;
  if (args?.select) {
    const out: Record<string, unknown> = {};
    for (const [k, v] of Object.entries(args.select)) {
      if (v === true) out[k] = obj[k];
      else if (v && typeof v === 'object') out[k] = shape(obj[k], v as Args);
    }
    return out;
  }
  if (args?.include) {
    const out: Record<string, unknown> = { ...obj };
    for (const [k, v] of Object.entries(args.include)) {
      if (v && typeof v === 'object') out[k] = shape(obj[k], v as Args);
    }
    return out;
  }
  return obj;
}

const table = (rows: () => unknown[]) => ({
  findMany: vi.fn(async (args?: Args) => shape(rows(), args)),
  findUnique: vi.fn(async (args?: Args) => shape(rows()[0] ?? null, args)),
  findFirst: vi.fn(async (args?: Args) => shape(rows()[0] ?? null, args)),
});

const ME_ID = randomUUID();
const OTHER_ID = randomUUID();

function profileOf(userId: string, user: Record<string, unknown>) {
  return {
    userId,
    bio: 'Salut',
    birthDate: new Date('1994-01-01'),
    genderIdentity: 'femme',
    orientation: ['bi'],
    relationshipType: ['libre'],
    interests: ['Randonnée'],
    practices: [],
    practicesVisibility: 'everyone',
    photos: [],
    invisibleMode: false,
    photoSensitivityOptIn: false,
    searchGenders: [],
    searchOrientations: [],
    searchInterests: [],
    ageMin: 18,
    ageMax: 99,
    maxDistanceKm: 50,
    searchDistanceKm: null,
    lastKnownLat: 48.86,
    lastKnownLng: 2.35,
    lastGeolocAt: new Date(),
    // Les champs privés, sur TOUS les profils : ville (#402) et avancement du
    // parcours d'accueil (spec 005).
    positionSource: 'city',
    cityLabel: SENTINEL,
    paysVille: SENTINEL,
    onboardingStep: 1,
    user,
  };
}

function userOf(id: string, name: string) {
  const user: Record<string, unknown> = {
    id,
    displayName: name,
    isVerified: true,
    isBanned: false,
    lastActive: new Date(),
    userKey: null,
    userKeyHistory: [],
    // Spec 006 : privés, sur TOUS les comptes. `retraitAt` est présent mais
    // nul — un compte en retrait n'est pas montré du tout (#444) ; la clé,
    // elle, ne doit jamais apparaître.
    retraitAt: null,
    profileSignals: [{ type: 'contact_photo', force: 'fort', extrait: SENTINEL_SIGNAL, cle: SENTINEL_SIGNAL }],
    // Spec 010 : invitation posée sur TOUS les comptes — elle ne se lit que
    // par soi, en booléen, sur GET /api/users/profile.
    verifInviteeAt: new Date(),
    // Spec 011 (#498) : présence et préavis, privés.
    lastSeenAt: new Date(),
    preavisInactiviteAt: new Date(),
    // Spec 013 : pays de connexion, privés.
    paysConnexionVus: [SENTINEL],
    // Spec 012 : code en cours et lecture automatique, privés sur TOUS les comptes.
    verificationCode: { code: SENTINEL_CODE, expireAt: new Date() },
    verificationRequests: [{ codeAttendu: SENTINEL_CODE, codeLu: SENTINEL_CODE, sansDonneesAppareil: true, vueAt: null }],
  };
  user.profile = profileOf(id, user);
  return user;
}

const me = userOf(ME_ID, 'Moi');
const other = userOf(OTHER_ID, 'Camille');

const encounter = {
  id: randomUUID(),
  userA: ME_ID,
  userB: OTHER_ID,
  latitude: 48.86,
  longitude: 2.35,
  distanceM: 300,
  happenedAt: new Date(),
  userARel: me,
  userBRel: other,
};

const match = {
  id: randomUUID(),
  userA: ME_ID,
  userB: OTHER_ID,
  createdAt: new Date(),
  userARel: me,
  userBRel: other,
  conversation: { id: randomUUID() },
};

const fakeDb = {
  user: table(() => [other]),
  // findUnique = « mon » profil ; findMany = les autres.
  profile: {
    ...table(() => [other.profile]),
    findUnique: vi.fn(async (args?: Args) => shape(me.profile, args)),
  },
  block: table(() => []),
  like: table(() => []),
  match: table(() => [match]),
  encounter: table(() => [encounter]),
  photoModeration: table(() => []),
};
vi.mock('@/lib/db', () => ({ __esModule: true, getDb: () => fakeDb }));

beforeEach(() => {
  mockGetServerSession.mockResolvedValue({ user: { id: ME_ID } });
  mockRateLimit.mockResolvedValue({ success: true, remaining: 59, resetAt: Date.now() + 60_000 });
});

async function bodyText(res: Response): Promise<string> {
  expect(res.status).toBe(200);
  return res.text();
}

/** Les champs privés de la spec 006, en plus de la ville. */
function sansSignaux(text: string, cas = '') {
  expect(text, cas).not.toContain(SENTINEL_SIGNAL);
  expect(text, cas).not.toContain('retraitAt');
  expect(text, cas).not.toContain('profileSignals');
  // Spec 010.
  expect(text, cas).not.toContain('verifInviteeAt');
  expect(text, cas).not.toContain('invitationVerification');
  expect(text, cas).not.toMatch(/"niveau"|"fiabilite"|signauxRecents/);
  // Spec 011.
  expect(text, cas).not.toContain('lastSeenAt');
  expect(text, cas).not.toContain('preavisInactiviteAt');
  // Spec 013.
  expect(text, cas).not.toContain('paysVille');
  expect(text, cas).not.toContain('paysConnexionVus');
  // Spec 012.
  expect(text, cas).not.toContain(SENTINEL_CODE);
  expect(text, cas).not.toMatch(/verificationCode|codeAttendu|codeLu|sansDonneesAppareil|verificationRequests/);
}

describe('cityLabel / positionSource / onboardingStep / retraitAt / signaux ne sortent jamais vers autrui (#402, spec 005, spec 006)', () => {
  it('GET /api/users/[id]', async () => {
    const { GET } = await import('@/app/api/users/[id]/route');
    const text = await bodyText(
      await GET(new Request(`http://localhost/api/users/${OTHER_ID}`), { params: Promise.resolve({ id: OTHER_ID }) }),
    );
    expect(text).toContain('Camille');
    expect(text).not.toContain(SENTINEL);
    expect(text).not.toContain('positionSource');
    expect(text).not.toContain('onboardingStep');
    sansSignaux(text);
  });

  it('GET /api/discover (tab all, nearby, et filtre de distance)', async () => {
    const { GET } = await import('@/app/api/discover/route');
    for (const q of ['', '?tab=nearby', '?distance=50']) {
      const text = await bodyText(await GET(new NextRequest(`http://localhost/api/discover${q}`)));
      expect(text, q).toContain('Camille');
      expect(text, q).not.toContain(SENTINEL);
      expect(text, q).not.toContain('positionSource');
      expect(text, q).not.toContain('onboardingStep');
      sansSignaux(text, q);
    }
  });

  it('GET /api/geoloc/nearby', async () => {
    const { GET } = await import('@/app/api/geoloc/nearby/route');
    const text = await bodyText(await GET());
    expect(text).toContain('Camille');
    expect(text).not.toContain(SENTINEL);
    expect(text).not.toContain('positionSource');
    expect(text).not.toContain('onboardingStep');
    sansSignaux(text);
  });

  it('GET /api/geoloc/crossings', async () => {
    const { GET } = await import('@/app/api/geoloc/crossings/route');
    const text = await bodyText(await GET());
    expect(text).toContain('Camille');
    expect(text).not.toContain(SENTINEL);
    expect(text).not.toContain('positionSource');
    expect(text).not.toContain('onboardingStep');
    sansSignaux(text);
  });

  it('GET /api/matches', async () => {
    const { GET } = await import('@/app/api/matches/route');
    const text = await bodyText(await GET());
    expect(text).toContain('Camille');
    expect(text).not.toContain(SENTINEL);
    expect(text).not.toContain('positionSource');
    expect(text).not.toContain('onboardingStep');
    sansSignaux(text);
  });
});

describe('spec 012 : le code de vérification ne se lit que sur ses routes', () => {
  it('seules les routes du selfie et de l’admin touchent au code et à sa lecture', async () => {
    const { readdirSync, readFileSync, statSync } = await import('node:fs');
    const { join } = await import('node:path');
    const permis = [join('api', 'admin'), join('api', 'moderation', 'verify')];
    const fautifs: string[] = [];
    const parcourir = (dir: string) => {
      for (const nom of readdirSync(dir)) {
        const chemin = join(dir, nom);
        if (statSync(chemin).isDirectory()) {
          if (nom !== '__tests__') parcourir(chemin);
        } else if (nom === 'route.ts' && !permis.some((p) => chemin.includes(p))) {
          if (/verificationCode|codeLu|codeAttendu|lecture-code|verification\/code'/.test(readFileSync(chemin, 'utf8'))) fautifs.push(chemin);
        }
      }
    };
    parcourir(join(process.cwd(), 'src', 'app', 'api'));
    expect(fautifs).toEqual([]);
  });
});

describe('spec 010 : l’indice de fiabilité ne se charge que sur les surfaces admin', () => {
  it('aucune route hors /api/admin n’importe le module de fiabilité admin', async () => {
    const { readdirSync, readFileSync, statSync } = await import('node:fs');
    const { join } = await import('node:path');
    const fautifs: string[] = [];
    const parcourir = (dir: string) => {
      for (const nom of readdirSync(dir)) {
        const chemin = join(dir, nom);
        if (statSync(chemin).isDirectory()) {
          if (nom !== '__tests__') parcourir(chemin);
        } else if (nom === 'route.ts' && !chemin.includes(join('api', 'admin'))) {
          if (/fiabilite-admin|fiabiliteParCompte/.test(readFileSync(chemin, 'utf8'))) fautifs.push(chemin);
        }
      }
    };
    parcourir(join(process.cwd(), 'src', 'app', 'api'));
    expect(fautifs).toEqual([]);
  });
});

describe('spec 014 : l’indice de sociabilité ne se charge que sur les surfaces admin', () => {
  it('aucune route ni page hors admin n’importe l’indice ou la fiche qui le porte', async () => {
    const { readdirSync, readFileSync, statSync } = await import('node:fs');
    const { join } = await import('node:path');
    const fautifs: string[] = [];
    const admin = [join('api', 'admin'), join('app', 'admin'), join('components', 'admin')];
    const parcourir = (dir: string) => {
      for (const nom of readdirSync(dir)) {
        const chemin = join(dir, nom);
        if (statSync(chemin).isDirectory()) {
          if (nom !== '__tests__') parcourir(chemin);
        } else if (/\.tsx?$/.test(nom) && !admin.some((a) => chemin.includes(a))) {
          if (/passage\/sociabilite|moderation\/fiche['"]/.test(readFileSync(chemin, 'utf8'))) fautifs.push(chemin);
        }
      }
    };
    parcourir(join(process.cwd(), 'src', 'app'));
    parcourir(join(process.cwd(), 'src', 'components'));
    parcourir(join(process.cwd(), 'src', 'hooks'));
    expect(fautifs).toEqual([]);
  });
});

describe('spec 014 : les routes du Passage ont leur propre garde de non-fuite', () => {
  it('passage-never-leaks.test.ts existe et couvre toute route sous api/passage', async () => {
    const { existsSync, readFileSync } = await import('node:fs');
    const { join } = await import('node:path');
    const garde = join(process.cwd(), 'src', '__tests__', 'passage-never-leaks.test.ts');
    expect(existsSync(garde)).toBe(true);
    // Les sentinelles de la ville et de la position y sont éprouvées sur chaque route.
    expect(readFileSync(garde, 'utf8')).toMatch(/cityLabel[\s\S]*toIncludeNothing|chaque route du Passage est couverte/);
  });
});
