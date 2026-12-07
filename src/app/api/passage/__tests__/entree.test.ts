// @vitest-environment node
/**
 * GET /api/passage — l'entrée dans le Passage (spec 014, US1, FR-001 à FR-005).
 *
 * La base est factice mais **évalue** ses `where` : une route qui oublie un
 * filtre (30 jours, visibilité, e-mail, blocage, écart) laisse passer un
 * voisin de trop, et ce test le nomme. Données fictives uniquement.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { creerBase, type Ligne } from '@/lib/passage/__tests__/fausse-base';
import { validerAvatar } from '@/lib/passage/avatar/valider';

const mockGetServerSession = vi.fn();
vi.mock('next-auth', () => ({ __esModule: true, default: vi.fn(), getServerSession: mockGetServerSession }));
vi.mock('@/lib/auth', () => ({ __esModule: true, authOptions: {} }));

const mockGarde = vi.fn();
vi.mock('@/lib/features-server', () => ({ __esModule: true, gardeFeature: mockGarde }));

const mockRateLimit = vi.fn();
vi.mock('@/lib/rate-limit', () => ({
  __esModule: true,
  rateLimit: mockRateLimit,
  limits: { api: { limit: 60, windowMs: 60_000 } },
}));

let base = creerBase();
vi.mock('@/lib/db', () => ({ __esModule: true, getDb: () => base }));

const { invaliderReglagesPassage } = await import('@/lib/passage/reglages');
const { GET } = await import('@/app/api/passage/route');
const { ONBOARDING_DONE } = await import('@/lib/onboarding');

const id = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
const ME = id(1);
const jours = (n: number) => new Date(Date.now() - n * 86_400_000);

type Reglages = { genderIdentity?: string | null; searchGenders?: string[]; lat?: number; lng?: number };

function membre(n: number, nom: string, surcharge: Ligne = {}, p: Reglages = {}): Ligne {
  const profile: Ligne = {
    userId: id(n),
    genderIdentity: p.genderIdentity ?? 'femme',
    searchGenders: p.searchGenders ?? [],
    lastKnownLat: p.lat ?? 48.86,
    lastKnownLng: p.lng ?? 2.35,
    invisibleMode: false,
    cityLabel: 'SENTINELLE-VILLE',
    positionSource: 'city',
    onboardingStep: 3,
  };
  return {
    id: id(n),
    displayName: nom,
    emailVerified: new Date(),
    isBanned: false,
    retraitAt: null,
    lastSeenAt: jours(1),
    accueilAt: new Date(),
    profile,
    avatar: { userId: id(n), config: { v: 2, mo: 1 }, phrase: `Phrase de ${nom}` },
    ...surcharge,
  };
}

const paire = (a: string, b: string) => (a < b ? { userA: a, userB: b, moiEstA: true } : { userA: b, userB: a, moiEstA: false });

let donnees: Record<string, Ligne[]>;

function monter(extra: Partial<Record<string, Ligne[]>> = {}) {
  const utilisateurs = [
    membre(1, 'Moi', { avatar: null }),
    membre(2, 'Voisin-Proche'),
    membre(3, 'Voisin-Lyon', {}, { lat: 45.76, lng: 4.83 }),
    membre(4, 'Voisin-Inactif', { lastSeenAt: jours(40) }),
    membre(5, 'Voisin-Banni', { isBanned: true }),
    membre(6, 'Voisin-Retrait', { retraitAt: new Date() }),
    membre(7, 'Voisin-SansEmail', { emailVerified: null }),
    membre(8, 'Voisin-Incompatible', {}, { searchGenders: ['homme'] }),
    membre(9, 'Voisin-Bloque'),
    membre(10, 'Voisin-Bloquant'),
    membre(11, 'Voisin-Ecarte'),
    membre(12, 'Voisin-Ecartant'),
    membre(13, 'Voisin-SansAvatar', { avatar: null }),
    membre(14, 'Voisin-29-jours', { lastSeenAt: jours(29) }),
    membre(15, 'Voisin-Candidat', { accueilAt: null }),
    membre(16, 'Voisin-JamaisVu', { lastSeenAt: null }),
  ];
  donnees = {
    user: utilisateurs,
    profile: utilisateurs.map((u) => u.profile as Ligne),
    avatar: utilisateurs.filter((u) => u.avatar).map((u) => u.avatar as Ligne),
    block: [
      { blockerId: ME, blockedId: id(9) },
      { blockerId: id(10), blockedId: ME },
    ],
    passageEcart: [
      { auteurId: ME, cibleId: id(11) },
      { auteurId: id(12), cibleId: ME },
    ],
    passageRencontre: [],
    siteConfig: [{ id: 'singleton', passageSeuilPouce: 7, passageQuotaCooptation: 3 }],
    ...extra,
  };
  base = creerBase(donnees);
}

const pseudos = (json: { quartiers: { voisins: { pseudo: string }[] }[] }) =>
  json.quartiers.flatMap((q) => q.voisins.map((v) => v.pseudo)).sort();

beforeEach(() => {
  vi.clearAllMocks();
  invaliderReglagesPassage();
  mockGetServerSession.mockResolvedValue({ user: { id: ME } });
  mockGarde.mockResolvedValue(null);
  mockRateLimit.mockResolvedValue({ success: true, remaining: 59, resetAt: Date.now() + 60_000 });
  monter();
});

describe('GET /api/passage', () => {
  it('gardeFeature passe en premier : coupé, 403 sans lire la session ni la base', async () => {
    const refus = Response.json({ error: 'feature_disabled', feature: 'passage' }, { status: 403 });
    mockGarde.mockResolvedValue(refus);
    const lire = vi.spyOn(base.user, 'findMany');
    const res = await GET();
    expect(mockGarde).toHaveBeenCalledWith('passage');
    expect(res.status).toBe(403);
    expect(mockGetServerSession).not.toHaveBeenCalled();
    expect(lire).not.toHaveBeenCalled();
  });

  it('401 sans session', async () => {
    mockGetServerSession.mockResolvedValue(null);
    expect((await GET()).status).toBe(401);
  });

  it('429 quand le plafond est atteint', async () => {
    mockRateLimit.mockResolvedValue({ success: false, remaining: 0, resetAt: Date.now() });
    expect((await GET()).status).toBe(429);
  });

  it('ne montre que les actifs sur 30 jours, visibles, confirmés, compatibles, non bloqués et non écartés', async () => {
    const json = await (await GET()).json();
    expect(pseudos(json)).toEqual(['Voisin-29-jours', 'Voisin-Candidat', 'Voisin-Lyon', 'Voisin-Proche', 'Voisin-SansAvatar']);
  });

  it('range les voisins par quartier, les cinq paliers toujours présents', async () => {
    const json = await (await GET()).json();
    expect(json.quartiers.map((q: { palier: string }) => q.palier)).toEqual(['tout_pres', 'ville', 'departement', 'region', 'plus_loin']);
    const de = (palier: string) => json.quartiers.find((q: { palier: string }) => q.palier === palier).voisins.map((v: { pseudo: string }) => v.pseudo);
    expect(de('tout_pres')).toContain('Voisin-Proche');
    expect(de('plus_loin')).toEqual(['Voisin-Lyon']);
  });

  it('(0,0), la valeur par défaut d’un profil sans position, n’est pas une position : jamais « Tout près »', async () => {
    for (const n of [1, 2]) {
      const p = (donnees.profile as Ligne[]).find((x) => x.userId === id(n))!;
      p.lastKnownLat = 0;
      p.lastKnownLng = 0;
    }
    const json = await (await GET()).json();
    const de = (palier: string) => json.quartiers.find((q: { palier: string }) => q.palier === palier).voisins.map((v: { pseudo: string }) => v.pseudo);
    expect(de('tout_pres')).not.toContain('Voisin-Proche');
    expect(de('plus_loin')).toContain('Voisin-Proche');
  });

  it('tire un avatar au hasard et l’enregistre pour un membre qui n’en a pas', async () => {
    expect(donnees.avatar.some((a) => a.userId === ME)).toBe(false);
    const json = await (await GET()).json();
    const rangee = donnees.avatar.find((a) => a.userId === ME);
    expect(rangee).toBeDefined();
    expect(validerAvatar(rangee!.config)).not.toBeNull();
    expect(json.moi.avatar).toEqual(rangee!.config);
  });

  it('ne retire pas l’avatar d’un membre qui en a déjà un', async () => {
    const existant = { userId: ME, config: { v: 2, mo: 2 }, phrase: 'Ma phrase' };
    monter({ avatar: [existant] });
    const json = await (await GET()).json();
    expect(json.moi.avatar).toEqual({ v: 2, mo: 2 });
    expect(json.moi.phrase).toBe('Ma phrase');
    expect(donnees.avatar.filter((a) => a.userId === ME)).toHaveLength(1);
  });

  it('un voisin sans avatar reçoit un avatar valide, sans écriture pour lui', async () => {
    const json = await (await GET()).json();
    const voisin = json.quartiers.flatMap((q: { voisins: Ligne[] }) => q.voisins).find((v: Ligne) => v.pseudo === 'Voisin-SansAvatar');
    expect(validerAvatar(voisin.avatar)).not.toBeNull();
    expect(donnees.avatar.some((a) => a.userId === id(13))).toBe(false);
  });

  it('`candidat` n’est présent que dans `moi`, y compris quand un voisin est candidat', async () => {
    monter();
    (donnees.user[0] as Ligne).accueilAt = null;
    const texte = await (await GET()).text();
    const json = JSON.parse(texte);
    expect(json.moi.candidat).toBe(true);
    expect(texte.match(/"candidat"/g)).toHaveLength(1);
    expect(texte).not.toContain('accueilAt');
    expect(pseudos(json)).toContain('Voisin-Candidat');
  });

  it('dit si le parcours d’accueil reste à faire, par un booléen et jamais par l’étape', async () => {
    const ligne = (donnees.profile as Ligne[]).find((p) => p.userId === ME)!;
    ligne.onboardingStep = 1;
    let json = await (await GET()).json();
    expect(json.moi.parcours).toBe(true);
    expect(JSON.stringify(json.moi)).not.toMatch(/etape|onboarding|step/i);
    ligne.onboardingStep = ONBOARDING_DONE;
    json = await (await GET()).json();
    expect(json.moi.parcours).toBe(false);
  });

  it('un membre accueilli n’est pas candidat', async () => {
    const json = await (await GET()).json();
    expect(json.moi.candidat).toBe(false);
  });

  it('signale le mot en attente sur la porte et sur le voisin, sans aucun nombre', async () => {
    const { userA, userB, moiEstA } = paire(ME, id(2));
    const dernier = new Date();
    monter({
      passageRencontre: [
        // Un mot du voisin, pas encore lu par moi.
        { id: id(100), userA, userB, dernierMessageAt: dernier, luParA: moiEstA ? null : dernier, luParB: moiEstA ? dernier : null, nbMessages: 1 },
        // Une rencontre lue.
        { id: id(101), ...paire(ME, id(3)), dernierMessageAt: dernier, luParA: dernier, luParB: dernier, nbMessages: 2 },
      ],
    });
    const json = await (await GET()).json();
    const tous = json.quartiers.flatMap((q: { voisins: Ligne[] }) => q.voisins) as Ligne[];
    expect(tous.find((v) => v.pseudo === 'Voisin-Proche')).toMatchObject({ motEnAttente: true, rencontreId: id(100) });
    expect(tous.find((v) => v.pseudo === 'Voisin-Lyon')).toMatchObject({ motEnAttente: false, rencontreId: id(101) });
    expect(tous.find((v) => v.pseudo === 'Voisin-SansAvatar')).toMatchObject({ motEnAttente: false, rencontreId: null });
    expect(json.rencontresNonLues).toEqual([id(100)]);
    expect(json.moi.boiteLevee).toBe(true);
  });

  it('un mot d’un membre devenu incompatible ne laisse pas la boîte levée (pastille impossible à baisser)', async () => {
    const { userA, userB, moiEstA } = paire(ME, id(8));
    monter({
      passageRencontre: [{
        id: id(700), userA, userB, dernierMessageAt: jours(1), nbMessages: 1,
        luParA: null, luParB: null, aEcritA: !moiEstA, aEcritB: moiEstA,
      }],
    });
    const json = await (await GET()).json();
    expect(json.rencontresNonLues).toEqual([]);
    expect(json.moi.boiteLevee).toBe(false);
  });

  it('un mot de plus de 30 jours est effacé par la rétention : ni boîte levée, ni mot en attente (revue V5)', async () => {
    const { userA, userB, moiEstA } = paire(ME, id(2));
    const vieux = jours(31);
    monter({
      passageRencontre: [{
        id: id(710), userA, userB, dernierMessageAt: vieux, nbMessages: 1,
        luParA: moiEstA ? null : vieux, luParB: moiEstA ? vieux : null, aEcritA: !moiEstA, aEcritB: moiEstA,
      }],
    });
    const json = await (await GET()).json();
    const tous = json.quartiers.flatMap((q: { voisins: Ligne[] }) => q.voisins) as Ligne[];
    expect(tous.find((v) => v.pseudo === 'Voisin-Proche')).toMatchObject({ motEnAttente: false, rencontreId: id(710) });
    expect(json.rencontresNonLues).toEqual([]);
    expect(json.moi.boiteLevee).toBe(false);
  });

  it('sans mot en attente, la boîte reste baissée', async () => {
    const json = await (await GET()).json();
    expect(json.moi.boiteLevee).toBe(false);
    expect(json.rencontresNonLues).toEqual([]);
  });

  it('publie le seuil du pouce, réglage public', async () => {
    const json = await (await GET()).json();
    expect(json.reglages).toEqual({ seuilPouce: 7 });
  });

  describe('exclusion du Passage (`squareBannedUntil`, libellé « Exclu du Passage »)', () => {
    const exclure = (n: number, jusqua: Date) => {
      const u = donnees.user.find((x) => x.id === id(n))!;
      u.squareBannedUntil = jusqua;
    };

    it('un membre exclu reçoit 403 « exclu », sans aucun voisin', async () => {
      exclure(1, new Date(Date.now() + 86_400_000));
      const res = await GET();
      expect(res.status).toBe(403);
      expect(await res.json()).toEqual({ error: 'exclu' });
    });

    it('une exclusion échue n’empêche plus d’entrer', async () => {
      exclure(1, jours(1));
      expect((await GET()).status).toBe(200);
    });

    it('un voisin exclu n’apparaît pas ; son exclusion échue, il réapparaît', async () => {
      exclure(2, new Date(Date.now() + 86_400_000));
      expect(pseudos(await (await GET()).json())).not.toContain('Voisin-Proche');
      exclure(2, jours(1));
      expect(pseudos(await (await GET()).json())).toContain('Voisin-Proche');
    });
  });

  it('un voisin en mode invisible n’apparaît pas : les Paramètres le lui promettent', async () => {
    expect(pseudos(await (await GET()).json())).toContain('Voisin-Proche');
    const profil = (donnees.profile as Ligne[]).find((p) => p.userId === id(2))!;
    profil.invisibleMode = true;
    expect(pseudos(await (await GET()).json())).not.toContain('Voisin-Proche');
  });

  it('au plus 60 voisins par visite', async () => {
    const nombreux = Array.from({ length: 80 }, (_, i) => membre(200 + i, `Foule-${i}`));
    monter();
    donnees.user.push(...nombreux);
    donnees.profile.push(...nombreux.map((u) => u.profile as Ligne));
    donnees.avatar.push(...nombreux.map((u) => u.avatar as Ligne));
    const json = await (await GET()).json();
    expect(pseudos(json).length).toBe(60);
  });
});
