/**
 * Tests — usePassagePresence (spec 014, US4, R6, T054).
 *
 * Le canal `presence-passage` ne livre que des jetons opaques. Le hook les
 * fait résoudre par `GET /api/passage/croiser`, une fois chacun, et n'éveille
 * que les voisins que le serveur a reconnus ; une 404, une panne ou une
 * réponse malformée n'éveillent rien. Les cas de course comptent : un départ
 * avant la résolution, deux onglets du même voisin, un démontage en vol. Sans
 * Pusher, le Passage asynchrone reste entier : rien ne s'abonne, rien ne lève.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { renderHook, act, waitFor } from '@testing-library/react';

type Membre = { id: string; info?: unknown };
const lies: Record<string, (data: unknown) => void> = {};
const canal = {
  bind: vi.fn((evt: string, cb: (data: unknown) => void) => { lies[evt] = cb; }),
  unbind: vi.fn(),
};
const release = vi.fn();
const mockSubscribe = vi.fn<(nom: string) => { channel: typeof canal; release: typeof release } | null>(() => ({ channel: canal, release }));
vi.mock('@/lib/pusher-client', () => ({ __esModule: true, subscribeChannel: (n: string) => mockSubscribe(n) }));

const { usePassagePresence } = await import('../usePassagePresence');

const fetchMock = vi.fn();
/** Réponses de `croiser` par jeton ; un jeton absent donne la 404 uniforme. */
let reponses: Record<string, unknown> = {};

function repondre(url: string) {
  const jeton = new URL(url, 'http://x').searchParams.get('jeton') ?? '';
  const corps = reponses[jeton];
  if (corps === undefined) return Promise.resolve({ ok: false, status: 404, json: () => Promise.resolve({ error: 'introuvable' }) });
  return Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve(corps) });
}

function abonnement(moi: string, autres: string[]) {
  const membres: Membre[] = [{ id: moi }, ...autres.map((id) => ({ id }))];
  return { me: { id: moi }, count: membres.length, each: (cb: (m: Membre) => void) => membres.forEach(cb) };
}

const emettre = (evt: string, data: unknown) => act(() => { lies[evt]?.(data); });

beforeEach(() => {
  vi.clearAllMocks();
  for (const k of Object.keys(lies)) delete lies[k];
  reponses = {};
  fetchMock.mockImplementation((url: string) => repondre(url));
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

describe('usePassagePresence', () => {
  it('s’abonne à presence-passage, et à rien d’autre', () => {
    renderHook(() => usePassagePresence(true));
    expect(mockSubscribe).toHaveBeenCalledTimes(1);
    expect(mockSubscribe).toHaveBeenCalledWith('presence-passage');
  });

  it('inactif (Passage coupé, page cachée) : aucun abonnement', () => {
    const { result } = renderHook(() => usePassagePresence(false));
    expect(mockSubscribe).not.toHaveBeenCalled();
    expect(result.current.eveilles.size).toBe(0);
  });

  it('sans Pusher : repli silencieux, rien d’éveillé, aucun appel', () => {
    mockSubscribe.mockReturnValueOnce(null);
    const { result } = renderHook(() => usePassagePresence(true));
    expect(result.current.eveilles.size).toBe(0);
    expect(fetchMock).not.toHaveBeenCalled();
  });

  it('à l’abonnement, résout les présents sauf soi, et n’éveille que les reconnus', async () => {
    reponses = { J1: { voisinId: 'V1', palier: 'ville' } };
    const { result } = renderHook(() => usePassagePresence(true));
    emettre('pusher:subscription_succeeded', abonnement('J0', ['J1', 'J2']));
    await waitFor(() => expect(result.current.eveilles.get('V1')).toBe('ville'));
    expect(result.current.eveilles.size).toBe(1);
    const urls = fetchMock.mock.calls.map((c) => c[0] as string);
    expect(urls).toHaveLength(2);
    expect(urls.some((u) => u.includes('J0'))).toBe(false);
    expect(fetchMock).toHaveBeenCalledWith('/api/passage/croiser?jeton=J1', expect.objectContaining({ cache: 'no-store' }));
  });

  it('un arrivant reconnu s’éveille, puis se rendort à son départ', async () => {
    reponses = { J3: { voisinId: 'V3', palier: 'tout_pres' } };
    const { result } = renderHook(() => usePassagePresence(true));
    emettre('pusher:subscription_succeeded', abonnement('J0', []));
    emettre('pusher:member_added', { id: 'J3' });
    await waitFor(() => expect(result.current.eveilles.get('V3')).toBe('tout_pres'));
    emettre('pusher:member_removed', { id: 'J3' });
    expect(result.current.eveilles.has('V3')).toBe(false);
  });

  it('le jeton est encodé dans l’URL', async () => {
    renderHook(() => usePassagePresence(true));
    emettre('pusher:member_added', { id: 'a+b/c=' });
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    expect(fetchMock.mock.calls[0][0]).toBe(`/api/passage/croiser?jeton=${encodeURIComponent('a+b/c=')}`);
  });

  it('un jeton déjà connu n’est pas résolu deux fois', async () => {
    reponses = { J1: { voisinId: 'V1', palier: 'ville' } };
    const { result } = renderHook(() => usePassagePresence(true));
    emettre('pusher:subscription_succeeded', abonnement('J0', ['J1']));
    emettre('pusher:member_added', { id: 'J1' });
    await waitFor(() => expect(result.current.eveilles.has('V1')).toBe(true));
    expect(fetchMock).toHaveBeenCalledTimes(1);
  });

  it('deux onglets du même voisin : il reste éveillé tant qu’un des deux est là', async () => {
    reponses = { JA: { voisinId: 'V1', palier: 'ville' }, JB: { voisinId: 'V1', palier: 'ville' } };
    const { result } = renderHook(() => usePassagePresence(true));
    emettre('pusher:member_added', { id: 'JA' });
    emettre('pusher:member_added', { id: 'JB' });
    await waitFor(() => expect(fetchMock).toHaveBeenCalledTimes(2));
    await waitFor(() => expect(result.current.eveilles.has('V1')).toBe(true));
    emettre('pusher:member_removed', { id: 'JA' });
    expect(result.current.eveilles.has('V1')).toBe(true);
    emettre('pusher:member_removed', { id: 'JB' });
    expect(result.current.eveilles.has('V1')).toBe(false);
  });

  it('parti avant la réponse : jamais éveillé', async () => {
    let liberer: (v: unknown) => void = () => {};
    fetchMock.mockImplementationOnce(() => new Promise((r) => { liberer = r; }));
    const { result } = renderHook(() => usePassagePresence(true));
    emettre('pusher:member_added', { id: 'J1' });
    emettre('pusher:member_removed', { id: 'J1' });
    await act(async () => { liberer({ ok: true, status: 200, json: () => Promise.resolve({ voisinId: 'V1', palier: 'ville' }) }); });
    expect(result.current.eveilles.size).toBe(0);
  });

  it.each([
    ['une panne réseau', () => Promise.reject(new Error('réseau'))],
    ['une limite atteinte', () => Promise.resolve({ ok: false, status: 429, json: () => Promise.resolve({ error: 'rate_limited' }) })],
    ['un voisinId absent', () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ palier: 'ville' }) })],
    ['un palier inconnu', () => Promise.resolve({ ok: true, status: 200, json: () => Promise.resolve({ voisinId: 'V1', palier: 'mars' }) })],
    ['un corps illisible', () => Promise.resolve({ ok: true, status: 200, json: () => Promise.reject(new SyntaxError('json')) })],
  ])('%s : silencieux, rien d’éveillé', async (_nom, reponse) => {
    fetchMock.mockImplementationOnce(reponse);
    const { result } = renderHook(() => usePassagePresence(true));
    emettre('pusher:member_added', { id: 'J1' });
    await waitFor(() => expect(fetchMock).toHaveBeenCalled());
    await act(async () => { await Promise.resolve(); });
    expect(result.current.eveilles.size).toBe(0);
  });

  it('au démontage : désabonné, et une réponse tardive ne fait rien', async () => {
    let liberer: (v: unknown) => void = () => {};
    fetchMock.mockImplementationOnce(() => new Promise((r) => { liberer = r; }));
    const erreurs = vi.spyOn(console, 'error').mockImplementation(() => {});
    const { unmount } = renderHook(() => usePassagePresence(true));
    emettre('pusher:member_added', { id: 'J1' });
    unmount();
    expect(release).toHaveBeenCalledTimes(1);
    expect(canal.unbind).toHaveBeenCalledWith('pusher:member_added', expect.any(Function));
    expect(canal.unbind).toHaveBeenCalledWith('pusher:member_removed', expect.any(Function));
    expect(canal.unbind).toHaveBeenCalledWith('pusher:subscription_succeeded', expect.any(Function));
    await act(async () => { liberer({ ok: true, status: 200, json: () => Promise.resolve({ voisinId: 'V1', palier: 'ville' }) }); });
    expect(erreurs).not.toHaveBeenCalled();
    erreurs.mockRestore();
  });

  it('un événement malformé du canal est ignoré sans lever', () => {
    const { result } = renderHook(() => usePassagePresence(true));
    expect(() => {
      emettre('pusher:member_added', null);
      emettre('pusher:member_added', { id: 42 });
      emettre('pusher:member_removed', undefined);
      emettre('pusher:subscription_succeeded', {});
    }).not.toThrow();
    expect(fetchMock).not.toHaveBeenCalled();
    expect(result.current.eveilles.size).toBe(0);
  });
});
