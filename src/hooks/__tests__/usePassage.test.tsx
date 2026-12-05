/**
 * Tests — usePassage (spec 014, US1, T036).
 *
 * Ce qui compte ici ne se voit pas à l'écran :
 * - une seule requête d'entrée, et plus rien tant que personne ne fait de geste
 *   (FR-005, Q13) : aucun sondage, même minuteries avancées ;
 * - l'ordre de la rue ne bouge pas quand un mot arrive (un réordonnancement
 *   dirait qui vient d'arriver) ;
 * - la boîte se lève et se baisse sans jamais compter ;
 * - chaque refus du serveur devient une phrase, jamais un code brut.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

const lies: Record<string, (data: unknown) => void> = {};
const canal = {
  bind: vi.fn((evt: string, cb: (data: unknown) => void) => { lies[evt] = cb; }),
  unbind: vi.fn(),
};
const release = vi.fn();
const mockSubscribeUser = vi.fn((id: string): { channel: typeof canal; release: typeof release } | null => (id ? { channel: canal, release } : null));
vi.mock('@/lib/pusher-client', () => ({ __esModule: true, subscribeUserChannel: (id: string) => mockSubscribeUser(id) }));

const { usePassage, aplatir, pouceOuvert } = await import('../usePassage');

type Rep = { status: number; corps?: unknown };
const routes: Record<string, Rep | ((init?: RequestInit) => Rep)> = {};
const fetchMock = vi.fn((url: string, init?: RequestInit) => {
  const cle = `${init?.method ?? 'GET'} ${url}`;
  const r = routes[cle];
  const rep = typeof r === 'function' ? r(init) : r ?? { status: 500, corps: { error: 'x' } };
  return Promise.resolve({
    ok: rep.status >= 200 && rep.status < 300,
    status: rep.status,
    json: () => (rep.corps === undefined ? Promise.reject(new Error('vide')) : Promise.resolve(rep.corps)),
  });
});

const V = (id: string, rencontreId: string | null = null) => ({ id, pseudo: `P${id}`, avatar: { v: 2 }, phrase: `Phrase ${id}`, motEnAttente: false, rencontreId });

function entree(over: Record<string, unknown> = {}) {
  return {
    moi: { avatar: { v: 2 }, phrase: 'Moi', candidat: false, boiteLevee: false },
    quartiers: [
      { palier: 'tout_pres', voisins: [V('a'), V('b', 'R-b')] },
      { palier: 'ville', voisins: [V('c')] },
      { palier: 'departement', voisins: [] },
      { palier: 'region', voisins: [] },
      { palier: 'plus_loin', voisins: [] },
    ],
    rencontresNonLues: [],
    reglages: { seuilPouce: 3 },
    ...over,
  };
}

const emettre = (evt: string, data: unknown) => act(async () => { await lies[evt]?.(data); });
const appels = () => fetchMock.mock.calls.map((c) => `${(c[1] as RequestInit | undefined)?.method ?? 'GET'} ${c[0]}`);

beforeEach(() => {
  vi.clearAllMocks();
  for (const k of Object.keys(lies)) delete lies[k];
  for (const k of Object.keys(routes)) delete routes[k];
  routes['GET /api/passage'] = { status: 200, corps: entree() };
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => {
  vi.unstubAllGlobals();
  vi.useRealTimers();
});

async function monter(userId: string | null = 'U') {
  const h = renderHook(() => usePassage(userId));
  await waitFor(() => expect(h.result.current.etat).not.toBe('chargement'));
  return h;
}

describe('aplatir', () => {
  it('garde l’ordre du serveur et le palier de chacun, ignore les paliers et voisins malformés', () => {
    const v = aplatir([
      { palier: 'ville', voisins: [{ id: 'x', pseudo: 'X' }, { id: 3 as unknown as string, pseudo: 'bad' }] },
      { palier: 'lune', voisins: [{ id: 'y', pseudo: 'Y' }] },
      { palier: 'tout_pres', voisins: [{ id: 'z', pseudo: 'Z', phrase: '   ' }] },
    ]);
    expect(v.map((x) => [x.id, x.palier])).toEqual([['x', 'ville'], ['z', 'tout_pres']]);
    expect(v[1].phrase).toBeNull();
  });
});

describe('pouceOuvert', () => {
  const m = (deMoi: boolean) => ({ id: String(Math.random()), deMoi, texte: 't', createdAt: '' });
  it('exige le seuil, les deux côtés, et un pouce pas encore donné', () => {
    expect(pouceOuvert([m(true), m(false), m(true)], 3, false)).toBe(true);
    expect(pouceOuvert([m(true), m(false)], 3, false)).toBe(false);
    expect(pouceOuvert([m(true), m(true), m(true)], 3, false)).toBe(false);
    expect(pouceOuvert([m(false), m(false), m(false)], 3, false)).toBe(false);
    expect(pouceOuvert([m(true), m(false), m(true)], 3, true)).toBe(false);
  });
});

describe('usePassage — entrée', () => {
  it('une seule requête d’entrée, puis aucune autre sans geste, même après de longues minutes', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { result } = await monter();
    expect(result.current.etat).toBe('pret');
    expect(result.current.voisins.map((v) => v.id)).toEqual(['a', 'b', 'c']);
    expect(result.current.seuilPouce).toBe(3);
    await act(async () => { await vi.advanceTimersByTimeAsync(5 * 60_000); });
    expect(appels()).toEqual(['GET /api/passage']);
  });

  it('exclu : l’état le dit, sans voisins', async () => {
    routes['GET /api/passage'] = { status: 403, corps: { error: 'exclu' } };
    const { result } = await monter();
    expect(result.current.etat).toBe('exclu');
    expect(result.current.voisins).toEqual([]);
  });

  it('panne : état erreur, jamais de levée', async () => {
    routes['GET /api/passage'] = { status: 500 };
    const { result } = await monter();
    expect(result.current.etat).toBe('erreur');
  });

  it('la boîte suit les rencontres non lues, sans nombre', async () => {
    routes['GET /api/passage'] = { status: 200, corps: entree({ rencontresNonLues: ['R-b'] }) };
    const { result } = await monter();
    expect(result.current.boiteLevee).toBe(true);
    const b = result.current.voisins.find((v) => v.id === 'b')!;
    expect(result.current.motEnAttente(b)).toBe(true);
    expect(typeof result.current.boiteLevee).toBe('boolean');
    expect(result.current.motHorsRue).toBe(false);
  });

  it('un mot dont l’auteur n’est pas dans la rue servie lève la boîte et se dit hors rue', async () => {
    routes['GET /api/passage'] = { status: 200, corps: entree({ rencontresNonLues: ['R-inconnue'] }) };
    const { result } = await monter();
    expect(result.current.boiteLevee).toBe(true);
    expect(result.current.motHorsRue).toBe(true);
  });
});

describe('usePassage — rencontre', () => {
  it('ouvrir une rencontre existante la lit (et la marque lue) ; la boîte se baisse', async () => {
    routes['GET /api/passage'] = { status: 200, corps: entree({ rencontresNonLues: ['R-b'] }) };
    routes['GET /api/passage/rencontres/R-b'] = { status: 200, corps: { messages: [{ id: 'm1', deMoi: false, texte: 'Salut', createdAt: '' }], peutDonnerPouce: true, pouceDonne: false } };
    const evt = vi.fn();
    window.addEventListener('libre:unread-changed', evt);
    const { result } = await monter();
    act(() => result.current.ouvrir('b'));
    await waitFor(() => expect(result.current.rencontre?.chargement).toBe(false));
    expect(result.current.rencontre?.messages.map((m) => m.texte)).toEqual(['Salut']);
    expect(result.current.rencontre?.peutDonnerPouce).toBe(true);
    expect(result.current.boiteLevee).toBe(false);
    expect(evt).toHaveBeenCalled();
    window.removeEventListener('libre:unread-changed', evt);
  });

  it('une lecture qui revient après la fermeture du panneau ne le rouvre pas', async () => {
    let lacher: () => void = () => {};
    const enVol = new Promise<void>((r) => { lacher = r; });
    routes['GET /api/passage/rencontres/R-b'] = { status: 200, corps: { messages: [{ id: 'x', deMoi: false, texte: 'tard', createdAt: '' }], peutDonnerPouce: false, pouceDonne: false } };
    const { result } = await monter();
    const impl = fetchMock.getMockImplementation()!;
    fetchMock.mockImplementationOnce(async (url: string, init?: RequestInit) => { await enVol; return impl(url, init); });
    act(() => result.current.ouvrir('b'));
    act(() => result.current.fermer());
    await act(async () => { lacher(); await enVol; await new Promise((r) => setTimeout(r, 0)); });
    expect(result.current.rencontre).toBeNull();
  });

  it('ouvrir un voisin sans rencontre ne fait aucune requête', async () => {
    const { result } = await monter();
    act(() => result.current.ouvrir('a'));
    expect(result.current.rencontre).toMatchObject({ voisinId: 'a', rencontreId: null, chargement: false, messages: [] });
    expect(appels()).toEqual(['GET /api/passage']);
  });

  it('envoyer un premier mot crée la rencontre et l’attache au voisin', async () => {
    routes['POST /api/passage/messages'] = (init) => {
      expect(JSON.parse(String(init?.body))).toEqual({ voisinId: 'a', texte: 'Bonjour' });
      return { status: 201, corps: { rencontreId: 'R-a', message: { id: 'm', deMoi: true, texte: 'Bonjour', createdAt: '' } } };
    };
    const { result } = await monter();
    act(() => result.current.ouvrir('a'));
    let r: Awaited<ReturnType<typeof result.current.envoyer>> | undefined;
    await act(async () => { r = await result.current.envoyer('  Bonjour  '); });
    expect(r).toEqual({ ok: true });
    expect(result.current.rencontre?.rencontreId).toBe('R-a');
    expect(result.current.rencontre?.messages).toHaveLength(1);
    expect(result.current.voisins.find((v) => v.id === 'a')?.rencontreId).toBe('R-a');
  });

  it.each([
    [{ status: 400, corps: { error: 'message_refuse', motif: 'contact' } }, /moyen de te joindre ailleurs/],
    [{ status: 400, corps: { error: 'message_refuse', motif: 'longueur' } }, /280 caractères/],
    [{ status: 400, corps: { error: 'message_refuse', motif: 'mot' } }, /expression que le Passage n’accepte pas/],
    [{ status: 403, corps: { error: 'exclu' } }, /suspendu/],
    [{ status: 404, corps: { error: 'introuvable' } }, /n’est plus dans ton Passage/],
    [{ status: 429, corps: { error: 'rate_limited' } }, /beaucoup de gestes/],
    [{ status: 500 }, /Vérifie ta connexion/],
  ])('un refus %j devient une phrase complète, et rien n’est ajouté', async (rep, phrase) => {
    routes['POST /api/passage/messages'] = rep as Rep;
    const { result } = await monter();
    act(() => result.current.ouvrir('a'));
    let r: Awaited<ReturnType<typeof result.current.envoyer>> | undefined;
    await act(async () => { r = await result.current.envoyer('Bonjour'); });
    expect(r?.ok).toBe(false);
    expect(r && !r.ok && r.phrase).toMatch(phrase);
    expect(r && !r.ok && r.phrase).not.toMatch(/message_refuse|rate_limited|introuvable|exclu\b/);
    expect(result.current.rencontre?.messages).toEqual([]);
  });

  it('un mot vide ne part pas', async () => {
    const { result } = await monter();
    act(() => result.current.ouvrir('a'));
    await act(async () => { await result.current.envoyer('   '); });
    expect(appels()).toEqual(['GET /api/passage']);
  });

  it('le pouce s’ouvre localement après un envoi qui atteint le seuil', async () => {
    routes['GET /api/passage/rencontres/R-b'] = {
      status: 200,
      corps: { messages: [{ id: '1', deMoi: false, texte: 'a', createdAt: '' }, { id: '2', deMoi: true, texte: 'b', createdAt: '' }], peutDonnerPouce: false, pouceDonne: false },
    };
    routes['POST /api/passage/messages'] = { status: 201, corps: { rencontreId: 'R-b', message: { id: '3', deMoi: true, texte: 'c', createdAt: '' } } };
    const { result } = await monter();
    act(() => result.current.ouvrir('b'));
    await waitFor(() => expect(result.current.rencontre?.chargement).toBe(false));
    await act(async () => { await result.current.envoyer('c'); });
    expect(result.current.rencontre?.peutDonnerPouce).toBe(true);
  });

  it('donner son pouce : réponse muette, puis le geste se referme ; deja_donne vaut donné', async () => {
    routes['GET /api/passage/rencontres/R-b'] = { status: 200, corps: { messages: [], peutDonnerPouce: true, pouceDonne: false } };
    routes['POST /api/passage/pouces'] = { status: 409, corps: { error: 'deja_donne' } };
    const { result } = await monter();
    act(() => result.current.ouvrir('b'));
    await waitFor(() => expect(result.current.rencontre?.chargement).toBe(false));
    let r: Awaited<ReturnType<typeof result.current.donnerPouce>> | undefined;
    await act(async () => { r = await result.current.donnerPouce(); });
    expect(r).toEqual({ ok: true });
    expect(result.current.rencontre).toMatchObject({ pouceDonne: true, peutDonnerPouce: false });
  });

  it('ne plus croiser : le voisin quitte la rue, la rencontre se ferme, sa boîte se baisse', async () => {
    routes['GET /api/passage'] = { status: 200, corps: entree({ rencontresNonLues: ['R-b'] }) };
    routes['GET /api/passage/rencontres/R-b'] = { status: 404, corps: { error: 'introuvable' } };
    routes['POST /api/passage/ecarts'] = { status: 204 };
    const { result } = await monter();
    act(() => result.current.ouvrir('b'));
    await act(async () => { await result.current.ecarter('b'); });
    expect(result.current.voisins.map((v) => v.id)).toEqual(['a', 'c']);
    expect(result.current.rencontre).toBeNull();
    expect(result.current.boiteLevee).toBe(false);
  });

  it('signaler : la route du Passage avec une rencontre, la route commune sans échange', async () => {
    routes['GET /api/passage/rencontres/R-b'] = { status: 200, corps: { messages: [], peutDonnerPouce: false, pouceDonne: false } };
    routes['POST /api/passage/signalements'] = { status: 201, corps: { ok: true } };
    routes['POST /api/moderation/report'] = { status: 201, corps: { ok: true } };
    const { result } = await monter();
    act(() => result.current.ouvrir('b'));
    await act(async () => { await result.current.signaler('harassment', ''); });
    act(() => result.current.ouvrir('a'));
    await act(async () => { await result.current.signaler('inappropriate', 'pseudo'); });
    const corps = fetchMock.mock.calls.filter((c) => (c[1] as RequestInit | undefined)?.method === 'POST').map((c) => [c[0], JSON.parse(String((c[1] as RequestInit).body))]);
    expect(corps).toEqual([
      ['/api/passage/signalements', { rencontreId: 'R-b', motif: 'harassment', description: '' }],
      ['/api/moderation/report', { reportedId: 'a', reason: 'inappropriate', description: 'pseudo' }],
    ]);
  });
});

describe('usePassage — le direct', () => {
  it('sans identifiant de membre : aucun abonnement', async () => {
    await monter(null);
    expect(mockSubscribeUser).not.toHaveBeenCalled();
  });

  it('un mot sur une rencontre connue lève la boîte sans aucune requête ni réordonner la rue', async () => {
    const { result } = await monter();
    await emettre('passage', { rencontreId: 'R-b' });
    expect(result.current.boiteLevee).toBe(true);
    expect(result.current.voisins.map((v) => v.id)).toEqual(['a', 'b', 'c']);
    expect(appels()).toEqual(['GET /api/passage']);
  });

  it('un mot sur la rencontre ouverte la relit, et la boîte reste baissée', async () => {
    routes['GET /api/passage/rencontres/R-b'] = { status: 200, corps: { messages: [], peutDonnerPouce: false, pouceDonne: false } };
    const { result } = await monter();
    act(() => result.current.ouvrir('b'));
    await waitFor(() => expect(result.current.rencontre?.chargement).toBe(false));
    routes['GET /api/passage/rencontres/R-b'] = { status: 200, corps: { messages: [{ id: 'n', deMoi: false, texte: 'Coucou', createdAt: '' }], peutDonnerPouce: false, pouceDonne: false } };
    await emettre('passage', { rencontreId: 'R-b' });
    await waitFor(() => expect(result.current.rencontre?.messages.map((m) => m.texte)).toEqual(['Coucou']));
    expect(result.current.boiteLevee).toBe(false);
  });

  it('un premier mot d’un voisin : l’entrée est relue une fois, la rue garde son ordre', async () => {
    const { result } = await monter();
    const rebattue = entree({
      quartiers: [
        { palier: 'tout_pres', voisins: [V('b', 'R-b'), V('a', 'R-a')] },
        { palier: 'ville', voisins: [V('c')] },
      ],
    });
    routes['GET /api/passage'] = { status: 200, corps: rebattue };
    await emettre('passage', { rencontreId: 'R-a' });
    await waitFor(() => expect(result.current.voisins.find((v) => v.id === 'a')?.rencontreId).toBe('R-a'));
    expect(result.current.voisins.map((v) => v.id)).toEqual(['a', 'b', 'c']);
    expect(result.current.motEnAttente(result.current.voisins[0])).toBe(true);
    expect(appels()).toEqual(['GET /api/passage', 'GET /api/passage']);
  });

  it('un événement malformé est ignoré', async () => {
    const { result } = await monter();
    await emettre('passage', { rencontreId: 42 });
    await emettre('passage', null);
    expect(result.current.boiteLevee).toBe(false);
    expect(appels()).toEqual(['GET /api/passage']);
  });

  it('au démontage, se délie et rend sa référence', async () => {
    const { unmount } = await monter();
    unmount();
    expect(canal.unbind).toHaveBeenCalledWith('passage', expect.any(Function));
    expect(release).toHaveBeenCalled();
  });
});
