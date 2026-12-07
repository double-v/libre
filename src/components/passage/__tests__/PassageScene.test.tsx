/**
 * Tests — PassageScene (spec 014, US1, T034 ; pastille T054).
 *
 * jsdom ne voit pas de pixels : on vérifie ici ce que dit la scène (le bouton
 * d'action, la région vivante, la pastille), le mouvement réduit (un plan
 * après l'autre) et l'absence de tout nombre. Les pixels passent par l'E2E.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent, waitFor, act } from '@testing-library/react';
import PassageScene, { type PassageSceneProps } from '../PassageScene';
import type { VoisinScene } from '@/hooks/usePassage';
import type { Palier } from '@/lib/passage/quartiers';
import { ALLER_QUARTIERS, NOMS_QUARTIERS, PHRASES_QUARTIERS } from '@/lib/passage/copie';

const V = (id: string, palier: Palier = 'tout_pres', rencontreId: string | null = null): VoisinScene => ({
  id, pseudo: `Pseudo${id}`, avatar: { v: 2 }, phrase: `Phrase ${id}`, palier, rencontreId,
});

let reduit = false;
beforeEach(() => {
  reduit = false;
  vi.stubGlobal('matchMedia', (q: string) => ({
    matches: q.includes('reduced-motion') ? reduit : false,
    media: q,
    addEventListener: () => {},
    removeEventListener: () => {},
  }));
  vi.stubGlobal('requestAnimationFrame', (cb: FrameRequestCallback) => setTimeout(() => cb(performance.now()), 0) as unknown as number);
  vi.stubGlobal('cancelAnimationFrame', (id: number) => clearTimeout(id));
});
afterEach(() => vi.unstubAllGlobals());

function monter(over: Partial<PassageSceneProps> = {}) {
  const props: PassageSceneProps = {
    ciel: 'jour',
    moiAvatar: { v: 2 },
    voisins: [V('a'), V('b'), V('c', 'ville')],
    eveilles: new Map(),
    motEnAttente: () => false,
    motsDeposes: new Set(),
    boiteLevee: false,
    voisinOuvert: null,
    panneauOuvert: false,
    onOuvrir: vi.fn(),
    onBoite: vi.fn(),
    onAtelier: vi.fn(),
    ...over,
  };
  const r = render(<PassageScene {...props} />);
  return { props, ...r };
}

const action = () => screen.getByTestId('passage-action');

describe('PassageScene', () => {
  it('à l’entrée, on est devant sa porte : le geste ouvre « Chez toi »', async () => {
    const { props } = monter();
    const b = await screen.findByRole('button', { name: 'Entrer chez toi' });
    fireEvent.click(b);
    expect(props.onBoite).toHaveBeenCalled();
  });

  it('boîte levée : le geste dit qu’un mot attend, sans nombre', async () => {
    monter({ boiteLevee: true });
    expect(await screen.findByRole('button', { name: 'Ouvrir ta boîte à mots' })).toBeInTheDocument();
    expect(screen.getByTestId('ta-boite').getAttribute('data-levee')).toBe('true');
  });

  it('les voisins sont dessinés assoupis, devant leur porte, volets clos le jour', () => {
    const { container } = monter();
    const voisins = container.querySelectorAll('[data-voisin]');
    expect(voisins).toHaveLength(3);
    voisins.forEach((v) => {
      expect(v.getAttribute('data-eveil')).toBe('false');
      expect(v.querySelector('svg[data-pose="sommeil"]')).not.toBeNull();
      expect(v.querySelector('[data-volets="clos"]')).not.toBeNull();
    });
  });

  it('la nuit, pas de volets : la fenêtre reste sombre', () => {
    const { container } = monter({ ciel: 'nuit' });
    expect(container.querySelector('[data-volets]')).toBeNull();
    expect(container.querySelector('[data-ciel="nuit"]')).not.toBeNull();
  });

  it('un voisin éveillé se tient debout et sa fenêtre est allumée', () => {
    const { container } = monter({ eveilles: new Map([['b', 'tout_pres']]) });
    const b = container.querySelector('[data-voisin="b"]')!;
    expect(b.getAttribute('data-eveil')).toBe('true');
    expect(b.querySelector('svg[data-pose="debout"]')).not.toBeNull();
  });

  it('mouvement réduit : « Avancer » saute à la personne suivante, et le geste la nomme', async () => {
    reduit = true;
    const { props } = monter();
    await screen.findByRole('button', { name: 'Entrer chez toi' });
    // On entre devant sa boîte : l'arrêt suivant est à côté du premier voisin.
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Avancer' }), { detail: 0 }); });
    const geste = await screen.findByRole('button', { name: 'Laisser un mot à Pseudoa' });
    fireEvent.click(geste);
    expect(props.onOuvrir).toHaveBeenCalledWith('a', 'mot');
  });

  it('un mot qui t’attend change le geste en lecture, et l’enveloppe dit « Pour toi »', async () => {
    reduit = true;
    const { props, container } = monter({ motEnAttente: (v) => v.id === 'a' });
    expect(container.querySelector('[data-voisin="a"] [data-mot="pour-toi"]')).not.toBeNull();
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Avancer' }), { detail: 0 }); });
    fireEvent.click(await screen.findByRole('button', { name: 'Lire le mot qui t’attend' }));
    expect(props.onOuvrir).toHaveBeenCalledWith('a', 'lire');
  });

  it('les points de quartier mènent au quartier choisi, que le HUD nomme', async () => {
    monter();
    fireEvent.click(screen.getByRole('button', { name: 'Aller dans ta ville' }));
    await waitFor(() => expect(screen.getByTestId('passage-quartier').textContent).toBe('Dans ta ville'));
    expect(screen.getByRole('button', { name: 'Aller dans ta ville' }).getAttribute('aria-current')).toBe('true');
  });

  it('la phrase du quartier se lit d’une traite, pour chaque quartier', () => {
    // Les noms de plaque (« Dans ta ville », « Ton département ») ne s'insèrent
    // pas dans une phrase : chaque quartier a sa phrase et son libellé.
    for (const palier of Object.keys(NOMS_QUARTIERS) as Array<keyof typeof NOMS_QUARTIERS>) {
      expect(PHRASES_QUARTIERS[palier]).toMatch(/^Ici, les personnes que tu croises habitent .+\.$/);
      expect(ALLER_QUARTIERS[palier]).toMatch(/^Aller /);
      expect(ALLER_QUARTIERS[palier]).not.toMatch(/quartier/);
    }
  });

  it('quelqu’un est là hors du cadre : la pastille l’indique, sans compter', async () => {
    monter({ voisins: [V('a'), V('z', 'region')], eveilles: new Map([['z', 'region']]) });
    const pastille = await screen.findByTestId('passage-indice-eveil');
    expect(pastille.textContent).toBe('Quelqu’un est là, plus loin→');
  });

  it('Passage vide : une invitation, jamais d’erreur', async () => {
    reduit = true;
    monter({ voisins: [] });
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Avancer' }), { detail: 0 }); });
    act(() => { fireEvent.click(screen.getByRole('button', { name: 'Avancer' }), { detail: 0 }); });
    await waitFor(() => expect(action().textContent).toMatch(/Le Passage est calme pour l’instant/));
  });

  it('aucun nombre dans le texte de la scène', async () => {
    const { container } = monter({ boiteLevee: true, eveilles: new Map([['a', 'tout_pres']]), motEnAttente: () => true });
    await screen.findByRole('button', { name: 'Ouvrir ta boîte à mots' });
    expect(container.textContent).not.toMatch(/\d/);
  });

  it('les flèches font au moins 44 px et ont un nom', () => {
    monter();
    for (const nom of ['Reculer', 'Avancer']) {
      const b = screen.getByRole('button', { name: nom });
      expect(b.className).toMatch(/h-\[60px\]/);
      expect(b.className).toMatch(/w-\[60px\]/);
    }
  });
});
