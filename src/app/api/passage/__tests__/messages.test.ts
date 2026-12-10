// @vitest-environment node
/**
 * POST /api/passage/messages — laisser un mot, parler en direct (spec 014, US1,
 * FR-020 à FR-024, contrat « POST /api/passage/messages »).
 *
 * Le non-lu se calcule par `dernierMessageAt > luParX`, sans colonne « dernier
 * auteur » : envoyer doit donc marquer la rencontre comme lue pour son auteur,
 * dans la même écriture. Données fictives, base factice qui évalue `where`.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { NextRequest } from 'next/server';
import { creerBase, idFactice as id, ilYaJours, membreFactice, pairePassage, tablesDeMembres, type Ligne } from '@/lib/passage/__tests__/fausse-base';

const mockGetServerSession = vi.fn();
vi.mock('next-auth', () => ({ __esModule: true, default: vi.fn(), getServerSession: mockGetServerSession }));
vi.mock('@/lib/auth', () => ({ __esModule: true, authOptions: {} }));

const mockGarde = vi.fn();
vi.mock('@/lib/features-server', () => ({ __esModule: true, gardeFeature: mockGarde }));

const mockRateLimit = vi.fn();
vi.mock('@/lib/rate-limit', () => ({
  __esModule: true,
  rateLimit: mockRateLimit,
  limits: {
    api: { limit: 60, windowMs: 60_000 },
    passageMessage: { limit: 10, windowMs: 60_000 },
    passageMessageIp: { limit: 30, windowMs: 60_000 },
    passageNouvelleRencontre: { limit: 10, windowMs: 86_400_000 },
    passageNouvelleRencontreAccueilli: { limit: 20, windowMs: 86_400_000 },
  },
}));

let base = creerBase();
vi.mock('@/lib/db', () => ({ __esModule: true, getDb: () => base }));

const mockTrigger = vi.fn();
vi.mock('@/lib/pusher', () => ({ __esModule: true, pusher: { trigger: mockTrigger }, getUserChannel: (u: string) => `private-user-${u}` }));

const mockPush = vi.fn();
vi.mock('@/lib/push/server', async (importOriginal) => {
  const orig = await importOriginal<typeof import('@/lib/push/server')>();
  return { ...orig, sendPushToUser: mockPush };
});

const mockLexique = vi.fn();
vi.mock('@/lib/fraude/lexique', () => ({ __esModule: true, signalerLexique: mockLexique }));

let taches: Promise<unknown>[] = [];
vi.mock('next/server', async (importOriginal) => {
  const orig = await importOriginal<typeof import('next/server')>();
  return { ...orig, after: (t: () => unknown) => { taches.push(Promise.resolve().then(t)); } };
});

const { invaliderBannedWordsCache } = await import('@/lib/moderation/mots-bannis').then((m) => ({ invaliderBannedWordsCache: m.invalidateBannedWordsCache }));
const { POST } = await import('@/app/api/passage/messages/route');

// ME est le plus grand identifiant : la paire ordonnée met le voisin en A.
const ME = id(900);
const VOISIN = id(2);
const VOISIN_GRAND = id(950); // plus grand que ME : ME sera en A.
const TEXTE = 'SENTINELLE-TEXTE bonjour, belle journée';
const PSEUDO_MOI = 'SENTINELLE-PSEUDO-MOI';

let donnees: Record<string, Ligne[]>;

function monter(extra: Partial<Record<string, Ligne[]>> = {}, moi: Ligne = {}) {
  const membres = [
    membreFactice(900, PSEUDO_MOI, moi),
    membreFactice(2, 'Voisin'),
    membreFactice(950, 'Voisin-Grand'),
    membreFactice(3, 'Voisin-Incompatible', {}, { searchGenders: ['homme'] }),
    membreFactice(4, 'Voisin-Bloque'),
    membreFactice(5, 'Voisin-Ecarte'),
    membreFactice(6, 'Voisin-Inactif', { lastSeenAt: ilYaJours(45) }),
    membreFactice(7, 'Voisin-Banni', { isBanned: true }),
    membreFactice(8, 'Voisin-Bloquant'),
  ];
  donnees = {
    ...tablesDeMembres(membres),
    block: [{ blockerId: ME, blockedId: id(4) }, { blockerId: id(8), blockedId: ME }],
    passageEcart: [{ auteurId: ME, cibleId: id(5) }],
    passageRencontre: [],
    passageMessage: [],
    bannedWord: [{ word: 'interdit', severity: 'block' }],
    ...extra,
  };
  base = creerBase(donnees);
}

function envoyer(corps: unknown, entetes: Record<string, string> = {}) {
  return POST(new NextRequest('http://x/api/passage/messages', {
    method: 'POST',
    body: typeof corps === 'string' ? corps : JSON.stringify(corps),
    headers: { 'Content-Type': 'application/json', 'x-forwarded-for': '203.0.113.7', ...entetes },
  }));
}

const attendreAfter = async () => { await Promise.all(taches); taches = []; };

beforeEach(() => {
  vi.clearAllMocks();
  taches = [];
  invaliderBannedWordsCache();
  mockGetServerSession.mockResolvedValue({ user: { id: ME } });
  mockGarde.mockResolvedValue(null);
  mockRateLimit.mockResolvedValue({ success: true, remaining: 9, resetAt: Date.now() + 60_000 });
  mockTrigger.mockResolvedValue(undefined);
  mockPush.mockResolvedValue(undefined);
  mockLexique.mockResolvedValue(undefined);
  monter();
});

describe('garde, session, plafonds', () => {
  it('gardeFeature passe en premier : coupé, 403 sans lire la session ni écrire', async () => {
    mockGarde.mockResolvedValue(Response.json({ error: 'feature_disabled', feature: 'passage' }, { status: 403 }));
    const res = await envoyer({ voisinId: VOISIN, texte: TEXTE });
    expect(mockGarde).toHaveBeenCalledWith('passage');
    expect(res.status).toBe(403);
    expect(mockGetServerSession).not.toHaveBeenCalled();
    expect(donnees.passageMessage).toHaveLength(0);
  });

  it('401 sans session', async () => {
    mockGetServerSession.mockResolvedValue(null);
    expect((await envoyer({ voisinId: VOISIN, texte: TEXTE })).status).toBe(401);
  });

  it('429 au plafond par compte, clé fondée sur la session', async () => {
    mockRateLimit.mockImplementation(async (cle: string) => ({ success: !cle.startsWith('passageMessage:'), remaining: 0, resetAt: Date.now() }));
    const res = await envoyer({ voisinId: VOISIN, texte: TEXTE });
    expect(res.status).toBe(429);
    expect(mockRateLimit.mock.calls.some(([c]) => c === `passageMessage:${ME}`)).toBe(true);
    expect(donnees.passageMessage).toHaveLength(0);
  });

  it('429 au plafond par IP', async () => {
    mockRateLimit.mockImplementation(async (cle: string) => ({ success: !cle.startsWith('passageMessageIp:'), remaining: 0, resetAt: Date.now() }));
    const res = await envoyer({ voisinId: VOISIN, texte: TEXTE });
    expect(res.status).toBe(429);
    expect(mockRateLimit.mock.calls.some(([c]) => c === 'passageMessageIp:203.0.113.7')).toBe(true);
  });

  it('400 si le corps n’est pas du JSON ou si le voisin n’est pas un identifiant', async () => {
    expect((await envoyer('pas du json')).status).toBe(400);
    expect((await envoyer({ voisinId: 'pas-un-uuid', texte: TEXTE })).status).toBe(400);
    expect((await envoyer({ texte: TEXTE })).status).toBe(400);
  });

  it('refuse un compte en retrait (même garde que la messagerie)', async () => {
    monter({}, { retraitAt: new Date() });
    const res = await envoyer({ voisinId: VOISIN, texte: TEXTE });
    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({ error: 'verification_requise' });
    expect(donnees.passageMessage).toHaveLength(0);
  });
});

describe('le premier message crée la rencontre', () => {
  it('ordonne la paire quand l’auteur est le plus grand identifiant', async () => {
    const res = await envoyer({ voisinId: VOISIN, texte: TEXTE });
    expect(res.status).toBe(201);
    const json = await res.json();
    expect(donnees.passageRencontre).toHaveLength(1);
    const r = donnees.passageRencontre[0];
    expect(r.userA).toBe(VOISIN);
    expect(r.userB).toBe(ME);
    expect((r.userA as string) < (r.userB as string)).toBe(true);
    expect(json.rencontreId).toBe(r.id);
    expect(json.message).toMatchObject({ deMoi: true, texte: TEXTE });
    expect(Object.keys(json.message).sort()).toEqual(['createdAt', 'deMoi', 'id', 'texte']);
  });

  it('ordonne la paire quand l’auteur est le plus petit identifiant', async () => {
    await envoyer({ voisinId: VOISIN_GRAND, texte: TEXTE });
    const r = donnees.passageRencontre[0];
    expect(r.userA).toBe(ME);
    expect(r.userB).toBe(VOISIN_GRAND);
  });

  it('compte le message et marque que l’auteur a écrit, de son côté seulement', async () => {
    await envoyer({ voisinId: VOISIN, texte: TEXTE }); // ME est B
    const r = donnees.passageRencontre[0];
    expect(r).toMatchObject({ nbMessages: 1, aEcritA: false, aEcritB: true });
    expect(donnees.passageMessage).toHaveLength(1);
    expect(donnees.passageMessage[0]).toMatchObject({ rencontreId: r.id, auteurId: ME, texte: TEXTE });
  });

  it('le voisin qui répond complète les deux côtés et n’ouvre pas une seconde rencontre', async () => {
    await envoyer({ voisinId: VOISIN, texte: TEXTE });
    mockGetServerSession.mockResolvedValue({ user: { id: VOISIN } });
    const res = await envoyer({ voisinId: ME, texte: 'Bonjour à toi aussi' });
    expect(res.status).toBe(201);
    expect(donnees.passageRencontre).toHaveLength(1);
    expect(donnees.passageRencontre[0]).toMatchObject({ nbMessages: 2, aEcritA: true, aEcritB: true });
  });

  it('exactement 280 caractères passent', async () => {
    expect((await envoyer({ voisinId: VOISIN, texte: 'a'.repeat(280) })).status).toBe(201);
  });
});

describe('le non-lu se dérive de dernierMessageAt > luParX', () => {
  it('l’envoi marque la rencontre lue pour son auteur, et non lue pour l’autre', async () => {
    await envoyer({ voisinId: VOISIN, texte: TEXTE }); // ME = B, VOISIN = A
    const r = donnees.passageRencontre[0];
    const dernier = r.dernierMessageAt as Date;
    expect(dernier).toBeInstanceOf(Date);
    expect((r.luParB as Date).getTime()).toBe(dernier.getTime());
    expect(r.luParA == null || (r.luParA as Date) < dernier).toBe(true);
  });

  it('même chose quand l’auteur est A', async () => {
    await envoyer({ voisinId: VOISIN_GRAND, texte: TEXTE }); // ME = A
    const r = donnees.passageRencontre[0];
    expect((r.luParA as Date).getTime()).toBe((r.dernierMessageAt as Date).getTime());
    expect(r.luParB == null || (r.luParB as Date) < (r.dernierMessageAt as Date)).toBe(true);
  });

  it('une réponse rend la rencontre non lue pour le premier auteur et lue pour le second', async () => {
    await envoyer({ voisinId: VOISIN, texte: TEXTE });
    await new Promise((r) => setTimeout(r, 5));
    mockGetServerSession.mockResolvedValue({ user: { id: VOISIN } });
    await envoyer({ voisinId: ME, texte: 'Réponse' });
    const r = donnees.passageRencontre[0];
    const dernier = (r.dernierMessageAt as Date).getTime();
    expect((r.luParA as Date).getTime()).toBe(dernier); // VOISIN = A, il vient d'écrire
    expect((r.luParB as Date).getTime()).toBeLessThan(dernier); // ME n'a rien lu depuis
  });
});

describe('qui peut recevoir un mot', () => {
  it.each([
    ['incompatible', 3],
    ['bloqué par moi', 4],
    ['qui m’a bloqué', 8],
    ['écarté', 5],
    ['inactif depuis plus de 30 jours', 6],
    ['banni', 7],
    ['inexistant', 999],
  ])('un voisin %s donne introuvable, sans rien écrire', async (_nom, n) => {
    const res = await envoyer({ voisinId: id(n), texte: TEXTE });
    expect(res.status).toBe(404);
    await expect(res.json()).resolves.toEqual({ error: 'introuvable' });
    expect(donnees.passageRencontre).toHaveLength(0);
    expect(donnees.passageMessage).toHaveLength(0);
  });

  it('moi-même : introuvable', async () => {
    expect((await envoyer({ voisinId: ME, texte: TEXTE })).status).toBe(404);
  });
});

describe('message refusé', () => {
  it('un mot banni donne message_refuse, motif mot', async () => {
    const res = await envoyer({ voisinId: VOISIN, texte: 'ceci est INTERDIT ici' });
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'message_refuse', motif: 'mot' });
    expect(donnees.passageMessage).toHaveLength(0);
  });

  it.each(['écris-moi à moi@exemple.fr', 'mon site www.exemple.fr', 'appelle le 06 12 34 56 78 9'])('un contact (%s) donne motif contact', async (texte) => {
    const res = await envoyer({ voisinId: VOISIN, texte });
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'message_refuse', motif: 'contact' });
    expect(donnees.passageMessage).toHaveLength(0);
  });

  it('281 caractères donnent motif longueur', async () => {
    const res = await envoyer({ voisinId: VOISIN, texte: 'a'.repeat(281) });
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'message_refuse', motif: 'longueur' });
  });

  it('un message vide ou fait d’espaces est refusé', async () => {
    expect((await envoyer({ voisinId: VOISIN, texte: '   ' })).status).toBe(400);
    expect(donnees.passageMessage).toHaveLength(0);
  });

  it('un membre exclu du Passage reçoit exclu, une exclusion passée ne compte plus', async () => {
    monter({}, { squareBannedUntil: new Date(Date.now() + 86_400_000) });
    const res = await envoyer({ voisinId: VOISIN, texte: TEXTE });
    expect(res.status).toBe(403);
    await expect(res.json()).resolves.toEqual({ error: 'exclu' });
    expect(donnees.passageMessage).toHaveLength(0);

    monter({}, { squareBannedUntil: new Date(Date.now() - 1000) });
    expect((await envoyer({ voisinId: VOISIN, texte: TEXTE })).status).toBe(201);
  });
});

describe('plafond de nouvelles rencontres pour un candidat', () => {
  const refuserNouvelleRencontre = () =>
    mockRateLimit.mockImplementation(async (cle: string) => ({ success: !cle.startsWith('passageNouvelleRencontre:'), remaining: 0, resetAt: Date.now() }));

  it('un candidat au plafond ne peut plus ouvrir de rencontre', async () => {
    monter({}, { accueilAt: null });
    refuserNouvelleRencontre();
    const res = await envoyer({ voisinId: VOISIN, texte: TEXTE });
    expect(res.status).toBe(429);
    expect(mockRateLimit.mock.calls.some(([c]) => c === `passageNouvelleRencontre:${ME}`)).toBe(true);
    expect(donnees.passageRencontre).toHaveLength(0);
  });

  it('il peut continuer une rencontre déjà ouverte', async () => {
    monter({ passageRencontre: [{ id: id(300), ...pairePassage(ME, VOISIN), nbMessages: 1 }] }, { accueilAt: null });
    refuserNouvelleRencontre();
    expect((await envoyer({ voisinId: VOISIN, texte: TEXTE })).status).toBe(201);
  });

  it('un membre accueilli a son propre plafond, plus large, sous une autre clé', async () => {
    refuserNouvelleRencontre();
    expect((await envoyer({ voisinId: VOISIN, texte: TEXTE })).status).toBe(201);
    expect(mockRateLimit.mock.calls.some(([c]) => String(c).startsWith('passageNouvelleRencontre:'))).toBe(false);
    expect(mockRateLimit).toHaveBeenCalledWith(`passageNouvelleRencontreAccueilli:${ME}`, 20, 86_400_000);
  });

  it('un membre accueilli à son plafond ne peut plus ouvrir de rencontre, mais continue les siennes', async () => {
    mockRateLimit.mockImplementation(async (cle: string) => ({ success: !cle.startsWith('passageNouvelleRencontreAccueilli:'), remaining: 0, resetAt: Date.now() }));
    expect((await envoyer({ voisinId: VOISIN, texte: TEXTE })).status).toBe(429);
    expect(donnees.passageRencontre).toHaveLength(0);
    monter({ passageRencontre: [{ id: id(300), ...pairePassage(ME, VOISIN), nbMessages: 1 }] });
    expect((await envoyer({ voisinId: VOISIN, texte: TEXTE })).status).toBe(201);
  });
});

describe('garde-fous contre l’insistance et les contacts', () => {
  const RID = id(310);
  const mot = (auteurId: string, texte: string, minutes: number) => ({
    id: `m-${minutes}-${auteurId.slice(-3)}`, rencontreId: RID, auteurId, texte, createdAt: new Date(Date.now() - minutes * 60_000),
  });
  const rencontre = (extra: Ligne = {}) => ({ id: RID, ...pairePassage(ME, VOISIN), nbMessages: 3, aEcritA: false, aEcritB: false, ...extra });

  it('trois mots sans aucune réponse : le quatrième est refusé (409, motif attente), rien n’est écrit, le refus est journalisé sans texte', async () => {
    monter({ passageRencontre: [rencontre()], passageMessage: [mot(ME, 'un', 30), mot(ME, 'deux', 20), mot(ME, 'trois', 10)] });
    const journal = vi.spyOn(console, 'warn').mockImplementation(() => {});
    const res = await envoyer({ voisinId: VOISIN, texte: TEXTE });
    expect(res.status).toBe(409);
    await expect(res.json()).resolves.toEqual({ error: 'message_refuse', motif: 'attente' });
    expect(donnees.passageMessage).toHaveLength(3);
    expect(journal).toHaveBeenCalledWith('passage.message.refus', { motif: 'attente' });
    expect(JSON.stringify(journal.mock.calls)).not.toContain('SENTINELLE');
    journal.mockRestore();
  });

  it('après une réponse de l’autre, l’échange reprend', async () => {
    monter({ passageRencontre: [rencontre({ aEcritA: true, aEcritB: true })], passageMessage: [mot(ME, 'un', 30), mot(VOISIN, 'réponse', 25), mot(ME, 'deux', 20), mot(ME, 'trois', 10), mot(ME, 'quatre', 5)] });
    expect((await envoyer({ voisinId: VOISIN, texte: TEXTE })).status).toBe(201);
  });

  it('un numéro coupé sur trois messages d’affilée est refusé comme un contact', async () => {
    monter({ passageRencontre: [rencontre({ aEcritA: true, aEcritB: true })], passageMessage: [mot(VOISIN, 'ton numéro ?', 4), mot(ME, '06 12', 3), mot(ME, '34 56', 2)] });
    const res = await envoyer({ voisinId: VOISIN, texte: '78' });
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'message_refuse', motif: 'contact' });
    expect(donnees.passageMessage).toHaveLength(3);
  });

  it('cinq morceaux de deux chiffres d’affilée : le cinquième est refusé', async () => {
    monter({ passageRencontre: [rencontre({ aEcritA: true, aEcritB: true })], passageMessage: [mot(VOISIN, 'ok', 6), mot(ME, '06', 5), mot(ME, '12', 4), mot(ME, '34', 3), mot(ME, '56', 2)] });
    const res = await envoyer({ voisinId: VOISIN, texte: '78' });
    expect(res.status).toBe(400);
    await expect(res.json()).resolves.toEqual({ error: 'message_refuse', motif: 'contact' });
  });

  it('des réponses chiffrées à des questions ne forment pas un numéro', async () => {
    monter({
      passageRencontre: [rencontre({ aEcritA: true, aEcritB: true })],
      passageMessage: [mot(VOISIN, 'Tu as quel âge ?', 6), mot(ME, '42', 5), mot(VOISIN, 'Tu mesures ?', 4), mot(ME, '180', 3), mot(VOISIN, 'Ton code postal ?', 2)],
    });
    expect((await envoyer({ voisinId: VOISIN, texte: '75011' })).status).toBe(201);
  });

  it('des morceaux de plus de dix minutes ne sont plus recollés', async () => {
    monter({ passageRencontre: [rencontre({ aEcritA: true, aEcritB: true })], passageMessage: [mot(VOISIN, 'ok', 40), mot(ME, '06 12', 30), mot(ME, '34 56', 20)] });
    expect((await envoyer({ voisinId: VOISIN, texte: '78' })).status).toBe(201);
  });

  it('des nombres honnêtes dans deux messages ne forment pas un numéro', async () => {
    monter({ passageRencontre: [rencontre({ aEcritA: true, aEcritB: true })], passageMessage: [mot(VOISIN, 'tu as roulé ?', 4), mot(ME, 'déjà 100 000 km', 3)] });
    expect((await envoyer({ voisinId: VOISIN, texte: 'en 2019 surtout' })).status).toBe(201);
  });

  it('un mot banni de sévérité censor est publié masqué, et la réponse renvoie la version masquée', async () => {
    monter({ bannedWord: [{ word: 'grossier', severity: 'censor' }] });
    const res = await envoyer({ voisinId: VOISIN, texte: 'un mot GROSSIER dans la phrase' });
    expect(res.status).toBe(201);
    const corps = await res.json();
    expect(corps.message.texte).toBe('un mot ******** dans la phrase');
    expect(donnees.passageMessage[0].texte).toBe('un mot ******** dans la phrase');
  });

  it('le masque garde la longueur : un mot de 280 caractères avec un mot court masqué tient dans la colonne', async () => {
    monter({ bannedWord: [{ word: 'zu', severity: 'censor' }] });
    const texte = `zu ${'a'.repeat(277)}`;
    const res = await envoyer({ voisinId: VOISIN, texte });
    expect(res.status).toBe(201);
    expect(String(donnees.passageMessage[0].texte)).toHaveLength(280);
    expect(String(donnees.passageMessage[0].texte).startsWith('** ')).toBe(true);
  });
});

describe('after() : prévenir sans rien dire', () => {
  it('le trigger Pusher va sur le canal du destinataire avec le seul identifiant de rencontre', async () => {
    const json = await (await envoyer({ voisinId: VOISIN, texte: TEXTE })).json();
    await attendreAfter();
    expect(mockTrigger).toHaveBeenCalledTimes(1);
    expect(mockTrigger).toHaveBeenCalledWith(`private-user-${VOISIN}`, 'passage', { rencontreId: json.rencontreId });
  });

  it('ni le texte ni le pseudo ne sortent dans le trigger ni dans le push', async () => {
    await envoyer({ voisinId: VOISIN, texte: TEXTE });
    await attendreAfter();
    const sorties = JSON.stringify([mockTrigger.mock.calls, mockPush.mock.calls]);
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(sorties).not.toContain('SENTINELLE');
    expect(sorties).not.toContain(PSEUDO_MOI);
    expect(sorties).not.toContain(ME);
  });

  it('le push passage-mot part vers le destinataire pour le premier non-lu seulement', async () => {
    await envoyer({ voisinId: VOISIN, texte: TEXTE });
    await attendreAfter();
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(mockPush.mock.calls[0][0]).toBe(VOISIN);
    expect(mockPush.mock.calls[0][1]).toMatchObject({ kind: 'passage-mot', url: '/passage' });

    vi.clearAllMocks();
    await envoyer({ voisinId: VOISIN, texte: 'Un second mot, sans réponse' });
    await attendreAfter();
    expect(mockTrigger).toHaveBeenCalledTimes(1); // la pastille se rafraîchit toujours
    expect(mockPush).not.toHaveBeenCalled(); // mais on ne le réveille pas deux fois
  });

  it('un message passe le lexique de l’arnaque, au nom de son auteur', async () => {
    await envoyer({ voisinId: VOISIN, texte: TEXTE });
    await attendreAfter();
    // Sans extrait (V9) : le mot ne doit pas survivre à ses 30 jours dans la fiche admin.
    expect(mockLexique).toHaveBeenCalledWith(ME, TEXTE, { sansExtrait: true });
  });

  it('une panne Pusher ne change pas la réponse, et le push part quand même', async () => {
    mockTrigger.mockRejectedValue(new Error('pusher down'));
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await envoyer({ voisinId: VOISIN, texte: TEXTE });
    await attendreAfter();
    expect(res.status).toBe(201);
    expect(mockPush).toHaveBeenCalledTimes(1);
    expect(JSON.stringify(err.mock.calls)).not.toContain('SENTINELLE');
    err.mockRestore();
  });

  it('une panne du push ne fait pas échouer le lexique ni la réponse', async () => {
    mockPush.mockRejectedValue(new Error('push down'));
    const err = vi.spyOn(console, 'error').mockImplementation(() => {});
    const res = await envoyer({ voisinId: VOISIN, texte: TEXTE });
    await attendreAfter();
    expect(res.status).toBe(201);
    expect(mockLexique).toHaveBeenCalled();
    err.mockRestore();
  });
});
