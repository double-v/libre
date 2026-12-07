/**
 * Tests — AvatarAtelier (DESIGN.md § Le Passage, spec 014, US2, T040,
 * FR-013, FR-043, FR-044).
 *
 * L'atelier reprend les onglets et l'aperçu du prototype adulte : trois poses,
 * trois tailles, « Tirer un avatar au hasard ». Aucun libellé n'est genré, les phrases
 * sont complètes, les cibles font 44 px avec le focus ring coral, et
 * l'enregistrement passe par `PUT /api/passage/avatar`. Données factices.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within, fireEvent, waitFor } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import AvatarAtelier from '../AvatarAtelier';
import { VERSION_CATALOGUE, OPTIONS } from '@/lib/passage/avatar/catalogue';
import { validerAvatar } from '@/lib/passage/avatar/valider';

const V = VERSION_CATALOGUE;
const INITIAL = { v: V, mo: 1, pe: 6, ch: 3, cc: 2, ha: 1, c1: 4 };

const GENRE = /\b(homme|hommes|femme|femmes|masculin|masculine|féminin|féminine|garçon|garçons|fille|filles|monsieur|madame|mec|nana|viril|virile|pour elle|pour lui)\b/i;

let fetchMock: ReturnType<typeof vi.fn>;
function repondre(status: number, corps: unknown) {
  fetchMock.mockResolvedValueOnce(new Response(JSON.stringify(corps), { status, headers: { 'Content-Type': 'application/json' } }));
}

beforeEach(() => {
  fetchMock = vi.fn();
  vi.stubGlobal('fetch', fetchMock);
});
afterEach(() => vi.unstubAllGlobals());

const apercu = () => screen.getByTestId('atelier-apercu').querySelector('svg')!;
const onglet = (nom: string) => screen.getByRole('tab', { name: nom });

describe('<AvatarAtelier /> : onglets et aperçu du prototype', () => {
  it('propose les huit onglets du prototype, le premier sélectionné', () => {
    render(<AvatarAtelier config={INITIAL} />);
    const noms = screen.getAllByRole('tab').map((t) => t.textContent);
    expect(noms).toEqual(['Corps', 'Allure', 'Peau', 'Cheveux', 'Visage', 'Tenue', 'Accessoires', 'Pin’s']);
    expect(onglet('Corps')).toHaveAttribute('aria-selected', 'true');
    expect(screen.getByRole('tabpanel')).toHaveAttribute('aria-labelledby', onglet('Corps').id);
  });

  it('les flèches du clavier passent d’un onglet à l’autre', () => {
    render(<AvatarAtelier config={INITIAL} />);
    fireEvent.keyDown(onglet('Corps'), { key: 'ArrowRight' });
    expect(onglet('Allure')).toHaveAttribute('aria-selected', 'true');
    expect(onglet('Allure')).toHaveFocus();
    fireEvent.keyDown(onglet('Allure'), { key: 'ArrowLeft' });
    fireEvent.keyDown(onglet('Corps'), { key: 'ArrowLeft' });
    expect(onglet('Pin’s')).toHaveAttribute('aria-selected', 'true');
  });

  it('trois poses et trois tailles réelles', () => {
    render(<AvatarAtelier config={INITIAL} />);
    const poses = within(screen.getByRole('group', { name: 'Pose de l’aperçu' })).getAllByRole('button');
    expect(poses.map((b) => b.textContent)).toEqual(['Debout', 'En marche', 'Sur le perron']);
    fireEvent.click(poses[2]);
    expect(poses[2]).toHaveAttribute('aria-pressed', 'true');
    expect(apercu().getAttribute('data-pose')).toBe('sommeil');
    fireEvent.click(poses[1]);
    expect(apercu().getAttribute('data-pose')).toBe('marche');
    for (const t of ['Grand portrait', 'Petit portrait', 'Taille dans la rue']) expect(screen.getByText(t)).toBeInTheDocument();
  });

  it('choisir une option change l’aperçu et le bouton se dit pressé', () => {
    render(<AvatarAtelier config={INITIAL} />);
    fireEvent.click(onglet('Allure'));
    const avant = apercu().outerHTML;
    const poches = screen.getByRole('button', { name: 'Mains dans les poches' });
    fireEvent.click(poches);
    expect(poches).toHaveAttribute('aria-pressed', 'true');
    expect(apercu().outerHTML).not.toBe(avant);
  });

  it('le nuancier de peau nomme chaque teinte en phrase, sans teinte mise en avant', () => {
    render(<AvatarAtelier config={{ v: V }} />);
    fireEvent.click(onglet('Peau'));
    const groupe = screen.getByRole('group', { name: 'Teinte de peau' });
    const pastilles = within(groupe).getAllByRole('button');
    expect(pastilles).toHaveLength(14);
    expect(pastilles[2]).toHaveAccessibleName('Teinte de peau 3 sur 12, de la plus foncée à la plus claire');
    fireEvent.click(pastilles[13]);
    expect(pastilles[13]).toHaveAttribute('aria-pressed', 'true');
  });

  it('l’onglet Visage dit, en phrase, que le dessin ne montre pas les visages', () => {
    render(<AvatarAtelier config={INITIAL} />);
    fireEvent.click(onglet('Visage'));
    expect(screen.getByText(/Le dessin du Passage ne montre pas les visages\./)).toBeInTheDocument();
    expect(screen.getByText(/restent enregistrés/)).toBeInTheDocument();
    // Les choix restent offerts : la config les garde.
    expect(screen.getByRole('button', { name: 'Amande' })).toBeInTheDocument();
    expect(screen.queryByRole('button', { name: 'Grands' })).toBeNull();
  });

  it('les pin’s sont limités à trois : le quatrième remplace le plus ancien', () => {
    render(<AvatarAtelier config={{ v: V }} />);
    fireEvent.click(onglet('Pin’s'));
    for (const nom of ['Cœur', 'Étoile', 'Fleur', 'Soleil']) fireEvent.click(screen.getByRole('button', { name: nom }));
    const presses = OPTIONS.pn.filter((o) => screen.getByRole('button', { name: o.nom }).getAttribute('aria-pressed') === 'true').map((o) => o.nom);
    expect(presses).toEqual(['Étoile', 'Fleur', 'Soleil']);
  });

  it('« Tirer un avatar au hasard » change l’avatar, sans jamais de pin’s', () => {
    render(<AvatarAtelier config={INITIAL} />);
    const avant = apercu().outerHTML;
    const tirer = screen.getByRole('button', { name: 'Tirer un avatar au hasard' });
    let change = false;
    for (let i = 0; i < 10; i++) {
      fireEvent.click(tirer);
      if (apercu().outerHTML !== avant) change = true;
    }
    expect(change).toBe(true);
    fireEvent.click(onglet('Pin’s'));
    for (const o of OPTIONS.pn) expect(screen.getByRole('button', { name: o.nom })).toHaveAttribute('aria-pressed', 'false');
  });
});

describe('<AvatarAtelier /> : copie et accessibilité', () => {
  it('aucun libellé genré, dans aucun onglet', () => {
    const { container } = render(<AvatarAtelier config={INITIAL} />);
    for (const t of screen.getAllByRole('tab')) {
      fireEvent.click(t);
      expect(container.textContent ?? '', t.textContent ?? '').not.toMatch(GENRE);
      for (const el of container.querySelectorAll('[aria-label]')) expect(el.getAttribute('aria-label')).not.toMatch(GENRE);
    }
  });

  it('toutes les cibles font au moins 44 px et portent le focus ring coral', () => {
    const { container } = render(<AvatarAtelier config={INITIAL} />);
    for (const t of screen.getAllByRole('tab')) {
      fireEvent.click(t);
      for (const b of container.querySelectorAll('button')) {
        const c = b.className;
        expect(/min-h-\[44px\]|h-11|size-11/.test(c), `${b.textContent || b.getAttribute('aria-label')} : ${c}`).toBe(true);
        expect(c, b.textContent ?? '').toContain('focus-visible:shadow-focus');
      }
    }
  });

  it('les sources de l’atelier ne portent aucun hexadécimal', () => {
    const src = readFileSync(join(process.cwd(), 'src/components/ui/AvatarAtelier.tsx'), 'utf8');
    expect(src).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
  });
});

describe('<AvatarAtelier /> : enregistrement par PUT /api/passage/avatar', () => {
  it('envoie la config validable et la phrase, puis le dit', async () => {
    const onEnregistre = vi.fn();
    render(<AvatarAtelier config={INITIAL} phrase="Ma phrase" onEnregistre={onEnregistre} />);
    fireEvent.click(onglet('Allure'));
    fireEvent.click(screen.getByRole('button', { name: 'Un livre' }));
    fireEvent.change(screen.getByLabelText('Ta phrase de rue'), { target: { value: 'Je marche le soir.' } });
    repondre(200, { avatar: { ...INITIAL, ob: 1 }, phrase: 'Je marche le soir.' });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer mon avatar' }));

    await waitFor(() => expect(screen.getByRole('status')).toHaveTextContent('Ton avatar est enregistré.'));
    expect(fetchMock).toHaveBeenCalledTimes(1);
    const [url, init] = fetchMock.mock.calls[0];
    expect(url).toBe('/api/passage/avatar');
    expect(init.method).toBe('PUT');
    const corps = JSON.parse(init.body);
    expect(Object.keys(corps).sort()).toEqual(['config', 'phrase']);
    expect(validerAvatar(corps.config)).toEqual({ ...INITIAL, ob: 1 });
    expect(corps.phrase).toBe('Je marche le soir.');
    expect(onEnregistre).toHaveBeenCalledWith({ avatar: { ...INITIAL, ob: 1 }, phrase: 'Je marche le soir.' });
  });

  it.each([
    [400, 'phrase_refusee', /Ta phrase ne peut pas être publiée\./],
    [400, 'avatar_invalide', /Cet avatar n’a pas pu être enregistré\./],
    [429, 'rate_limited', /Tu as beaucoup modifié ton avatar ces derniers temps\./],
    [500, 'autre', /L’enregistrement n’a pas abouti\./],
  ])('un refus %i « %s » est dit en phrase complète', async (status, error, phrase) => {
    const onEnregistre = vi.fn();
    render(<AvatarAtelier config={INITIAL} onEnregistre={onEnregistre} />);
    repondre(status, { error });
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer mon avatar' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(phrase));
    expect(onEnregistre).not.toHaveBeenCalled();
  });

  it('une panne réseau est dite aussi, sans planter', async () => {
    render(<AvatarAtelier config={INITIAL} />);
    fetchMock.mockRejectedValueOnce(new TypeError('réseau'));
    fireEvent.click(screen.getByRole('button', { name: 'Enregistrer mon avatar' }));
    await waitFor(() => expect(screen.getByRole('alert')).toHaveTextContent(/L’enregistrement n’a pas abouti\./));
  });

  it('une config de départ corrompue ouvre l’atelier sur un avatar valide', () => {
    render(<AvatarAtelier config={{ v: 1, mo: 'x' }} />);
    expect(apercu()).not.toBeNull();
  });

  it('la phrase est bornée à 80 caractères dans le champ', () => {
    render(<AvatarAtelier config={INITIAL} />);
    expect(screen.getByLabelText('Ta phrase de rue')).toHaveAttribute('maxLength', '80');
  });
});
