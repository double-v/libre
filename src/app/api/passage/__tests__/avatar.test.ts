// @vitest-environment node
/**
 * PUT /api/passage/avatar — composer son avatar (spec 014, US2, FR-010,
 * FR-015, contrat « PUT /api/passage/avatar »).
 *
 * Liste blanche stricte : une config forgée est refusée (`avatar_invalide`) et
 * l'avatar enregistré ne bouge pas. La phrase de rue (80 caractères au plus)
 * passe la détection de contact et les mots bannis (`phrase_refusee`). La
 * version du catalogue est écrite avec la config. Données fictives, base
 * factice qui évalue `where`.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { creerBase, idFactice as id, membreFactice, tablesDeMembres, type Ligne } from '@/lib/passage/__tests__/fausse-base';
import { VERSION_CATALOGUE } from '@/lib/passage/avatar/catalogue';

const mockGetServerSession = vi.fn();
vi.mock('next-auth', () => ({ __esModule: true, default: vi.fn(), getServerSession: mockGetServerSession }));
vi.mock('@/lib/auth', () => ({ __esModule: true, authOptions: {} }));

const mockGarde = vi.fn();
vi.mock('@/lib/features-server', () => ({ __esModule: true, gardeFeature: mockGarde }));

const mockRateLimit = vi.fn();
vi.mock('@/lib/rate-limit', () => ({
  __esModule: true,
  rateLimit: mockRateLimit,
  limits: { api: { limit: 60, windowMs: 60_000 }, passageAvatar: { limit: 30, windowMs: 3_600_000 } },
}));

let base = creerBase();
vi.mock('@/lib/db', () => ({ __esModule: true, getDb: () => base }));

const { invalidateBannedWordsCache } = await import('@/lib/moderation/mots-bannis');
const { PUT } = await import('@/app/api/passage/avatar/route');

const ME = id(900);
const SANS_AVATAR = id(901);
const V = VERSION_CATALOGUE;
const AVATAR_INITIAL = { v: V, mo: 1, ch: 3 };
const CONFIG = { v: V, mo: 2, pe: 7, ch: 6, cc: 3, ha: 8, al: 1, ob: 2, mq: [0, 3], pn: [1] };

let donnees: Record<string, Ligne[]>;

function monter() {
  const membres = [
    // Version volontairement ancienne : l'écriture doit poser celle du catalogue.
    membreFactice(900, 'Moi', { avatar: { userId: ME, config: { ...AVATAR_INITIAL }, version: 1, phrase: 'Ma phrase de départ' } }),
    membreFactice(901, 'Sans-avatar', { avatar: undefined }),
  ];
  donnees = { ...tablesDeMembres(membres), bannedWord: [{ word: 'interdit', severity: 'block' }] };
  base = creerBase(donnees);
}

function envoyer(corps: unknown) {
  return PUT(new NextRequest('http://x/api/passage/avatar', {
    method: 'PUT',
    body: typeof corps === 'string' ? corps : JSON.stringify(corps),
    headers: { 'Content-Type': 'application/json' },
  }));
}

const ligne = (userId = ME) => donnees.avatar.find((a) => a.userId === userId);
const instantane = () => JSON.stringify(donnees.avatar);

beforeEach(() => {
  vi.clearAllMocks();
  invalidateBannedWordsCache();
  mockGetServerSession.mockResolvedValue({ user: { id: ME } });
  mockGarde.mockResolvedValue(null);
  mockRateLimit.mockResolvedValue({ success: true, remaining: 29, resetAt: Date.now() + 3_600_000 });
  monter();
});

describe('garde, session, plafond', () => {
  it('gardeFeature passe en premier : coupé, 403 sans lire la session ni écrire', async () => {
    mockGarde.mockResolvedValue(Response.json({ error: 'feature_disabled', feature: 'passage' }, { status: 403 }));
    const avant = instantane();
    const res = await envoyer({ config: CONFIG });
    expect(mockGarde).toHaveBeenCalledWith('passage');
    expect(res.status).toBe(403);
    expect(mockGetServerSession).not.toHaveBeenCalled();
    expect(instantane()).toBe(avant);
  });

  it('sans session : 401, rien n’est écrit', async () => {
    mockGetServerSession.mockResolvedValue(null);
    const avant = instantane();
    const res = await envoyer({ config: CONFIG });
    expect(res.status).toBe(401);
    expect(instantane()).toBe(avant);
  });

  it('le limiteur passageAvatar (30 par heure, par compte) s’applique avant toute lecture du corps', async () => {
    await envoyer({ config: CONFIG });
    expect(mockRateLimit).toHaveBeenCalledWith(`passageAvatar:${ME}`, 30, 3_600_000);

    mockRateLimit.mockResolvedValue({ success: false, remaining: 0, resetAt: Date.now() + 1000 });
    const avant = instantane();
    const res = await envoyer({ config: { v: V, mo: 3 } });
    expect(res.status).toBe(429);
    expect(await res.json()).toEqual({ error: 'rate_limited' });
    expect(instantane()).toBe(avant);
  });
});

describe('une config valide est enregistrée, avec sa version', () => {
  it('remplace la config et la phrase, écrit la version, renvoie ce qui est enregistré', async () => {
    const res = await envoyer({ config: CONFIG, phrase: '  Je marche le soir, quand tout est calme.  ' });
    expect(res.status).toBe(200);
    expect(await res.json()).toEqual({ avatar: CONFIG, phrase: 'Je marche le soir, quand tout est calme.' });
    expect(ligne()).toMatchObject({ config: CONFIG, version: V, phrase: 'Je marche le soir, quand tout est calme.' });
  });

  it('sans phrase dans le corps, la phrase enregistrée ne change pas', async () => {
    const res = await envoyer({ config: CONFIG });
    expect(res.status).toBe(200);
    expect(ligne()).toMatchObject({ config: CONFIG, version: V, phrase: 'Ma phrase de départ' });
  });

  it('une phrase vide ou nulle efface la phrase', async () => {
    expect((await envoyer({ config: CONFIG, phrase: '   ' })).status).toBe(200);
    expect(ligne()?.phrase).toBeNull();
    monter();
    expect((await envoyer({ config: CONFIG, phrase: null })).status).toBe(200);
    expect(ligne()?.phrase).toBeNull();
  });

  it('un membre sans avatar en reçoit un, à sa version', async () => {
    mockGetServerSession.mockResolvedValue({ user: { id: SANS_AVATAR } });
    expect(ligne(SANS_AVATAR)).toBeUndefined();
    const res = await envoyer({ config: { v: V, ag: 2 } });
    expect(res.status).toBe(200);
    expect(ligne(SANS_AVATAR)).toMatchObject({ config: { v: V, ag: 2 }, version: V, phrase: null });
  });

  it('la config écrite est celle du validateur, pas l’objet reçu', async () => {
    await envoyer({ config: CONFIG });
    expect(ligne()?.config).not.toBe(CONFIG);
    expect(Object.keys(ligne()?.config as object).sort()).toEqual(Object.keys(CONFIG).sort());
  });
});

describe('une config forgée donne avatar_invalide, et l’avatar ne change pas', () => {
  const forgees: [string, unknown][] = [
    ['champ en trop', { ...CONFIG, couleur: '#ff0000' }],
    ['index hors borne', { v: V, ye: 4 }],
    ['chaîne à la place d’un entier', { v: V, mo: '1' }],
    ['version 1 (jamais publiée)', { v: 1, mo: 1 }],
    ['version absente', { mo: 1 }],
    ['plus de 256 octets', { v: V, mq: Array.from({ length: 200 }, (_, i) => i % 4) }],
    ['pin’s en trop', { v: V, pn: [0, 1, 2, 3] }],
    ['prototype pollué', JSON.parse('{"v":2,"__proto__":{"mo":1}}')],
    ['config absente', undefined],
    ['config nulle', null],
    ['tableau', [CONFIG]],
  ];

  it.each(forgees)('%s', async (_nom, config) => {
    const avant = instantane();
    const res = await envoyer(config === undefined ? { phrase: 'Bonjour' } : { config, phrase: 'Bonjour' });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'avatar_invalide' });
    expect(instantane()).toBe(avant);
  });

  it('un champ en trop dans le corps lui-même est refusé', async () => {
    const avant = instantane();
    const res = await envoyer({ config: CONFIG, phrase: 'Bonjour', userId: id(2) });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'avatar_invalide' });
    expect(instantane()).toBe(avant);
  });

  it('un corps qui n’est pas du JSON est refusé sans écrire', async () => {
    const avant = instantane();
    const res = await envoyer('{pas du json');
    expect(res.status).toBe(400);
    expect(instantane()).toBe(avant);
  });
});

describe('la phrase de rue : 80 caractères, sans contact ni mot banni', () => {
  const refusees: [string, unknown][] = [
    ['un e-mail', 'Écris-moi : moi@exemple.fr'],
    ['un lien', 'Tout est sur https://exemple.fr/moi'],
    ['une messagerie', 'Retrouve-moi sur t.me/moi'],
    ['un numéro', 'Appelle le 06 12 34 56 78'],
    ['un mot banni', 'Un mot interdit ici'],
    ['81 caractères', 'a'.repeat(81)],
    ['un nombre', 42],
    ['un objet', { texte: 'Bonjour' }],
  ];

  it.each(refusees)('%s donne phrase_refusee, et rien ne change', async (_nom, phrase) => {
    const avant = instantane();
    const res = await envoyer({ config: CONFIG, phrase });
    expect(res.status).toBe(400);
    expect(await res.json()).toEqual({ error: 'phrase_refusee' });
    expect(instantane()).toBe(avant);
  });

  it('80 caractères passent', async () => {
    const res = await envoyer({ config: CONFIG, phrase: 'b'.repeat(80) });
    expect(res.status).toBe(200);
    expect(ligne()?.phrase).toBe('b'.repeat(80));
  });
});
