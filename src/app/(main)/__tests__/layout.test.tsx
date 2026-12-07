/**
 * Tests — migration de l'app connectée (main) sur le shell unifié (#280, épic #273).
 *
 * Verrouille les critères du ticket :
 *  - le layout consomme `SiteNav` (variante connectée) au lieu de `TopNav` ;
 *  - la bottom tab bar est conservée (4 onglets) mais sous un label distinct
 *    (« Navigation des sections ») pour ne pas dupliquer le landmark
 *    « Navigation principale » désormais porté par `SiteNav` ;
 *  - `ThemeToggle` conservé, bannière bêta toujours câblée dans la nav.
 *
 * Les enfants dynamiques (MatchDialog / FeedbackButton / ToastHost) sont hors
 * périmètre du layout → `next/dynamic` est neutralisé.
 */
import { LAUNCH_COPY } from '@/lib/lancement';
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, within, waitFor } from '@testing-library/react';
import { useSession } from 'next-auth/react';
import MainLayout from '../layout';

const nav = vi.hoisted(() => ({ pathname: '/discover' }));
vi.mock('next/navigation', () => ({ usePathname: () => nav.pathname }));
vi.mock('next-auth/react', () => ({ useSession: vi.fn() }));
vi.mock('next/dynamic', () => ({ default: () => () => null }));

const mockSession = vi.mocked(useSession);

beforeEach(() => {
  mockSession.mockReturnValue({
    data: { user: { id: 'u1', role: 'USER' }, expires: '' },
    status: 'authenticated',
  } as unknown as ReturnType<typeof useSession>);
  vi.stubGlobal(
    'fetch',
    vi.fn(() => Promise.resolve({ ok: true, json: async () => ({}) } as Response)),
  );
});

afterEach(() => {
  nav.pathname = '/discover';
  vi.unstubAllGlobals();
  vi.clearAllMocks();
});

describe('MainLayout — shell migration (#280)', () => {
  it('utilise SiteNav (variante connectée) comme nav du haut au lieu de TopNav', () => {
    render(
      <MainLayout>
        <p>Contenu app</p>
      </MainLayout>,
    );
    // SiteNav porte le landmark « Navigation principale » ET, en variante
    // connectée, la marque → /discover, le ThemeToggle et Paramètres.
    // (La tab bar historique portait ce label sans marque ni toggle.)
    const topNav = screen.getByRole('navigation', { name: 'Navigation principale' });
    expect(within(topNav).getByRole('link', { name: 'Accueil Libre' })).toHaveAttribute(
      'href',
      '/discover',
    );
    expect(within(topNav).getByRole('button', { name: /Apparence/ })).toBeInTheDocument();
    expect(within(topNav).getByRole('link', { name: 'Paramètres' })).toHaveAttribute(
      'href',
      '/settings',
    );
  });

  it('conserve la bottom tab bar (4 onglets) sous un label distinct', () => {
    render(
      <MainLayout>
        <p>Contenu app</p>
      </MainLayout>,
    );
    const tabBar = screen.getByRole('navigation', { name: 'Navigation des sections' });
    expect(within(tabBar).getByRole('link', { name: 'Découvrir' })).toHaveAttribute(
      'href',
      '/discover',
    );
    expect(within(tabBar).getByRole('link', { name: 'Messages' })).toHaveAttribute(
      'href',
      '/messages',
    );
    expect(within(tabBar).getByRole('link', { name: 'Le Passage' })).toHaveAttribute(
      'href',
      '/passage',
    );
    expect(within(tabBar).getByRole('link', { name: 'Profil' })).toHaveAttribute(
      'href',
      '/profile',
    );
  });

  it('conserve le ThemeToggle (bouton Apparence)', () => {
    render(
      <MainLayout>
        <p>Contenu app</p>
      </MainLayout>,
    );
    expect(screen.getByRole('button', { name: /Apparence/ })).toBeInTheDocument();
  });

  it('câble la bannière de démarrage dans la nav (#346)', () => {
    render(
      <MainLayout>
        <p>Contenu app</p>
      </MainLayout>,
    );
    // La bannière se révèle post-montage (aucune clé de dismiss en localStorage).
    // Elle dit que le site démarre, plus qu'il est « en bêta ».
    expect(screen.getByText(LAUNCH_COPY.banniere)).toBeInTheDocument();
    expect(screen.queryByText('Bêta')).not.toBeInTheDocument();
  });
});

/**
 * Fondations desktop (#347, amendement de l'épic #273).
 *
 * L'app connectée quitte sa colonne mobile-first pour la largeur `content` de la
 * home, et les quatre sections changent de surface selon le breakpoint : barre du
 * haut à partir de `md`, tab bar en-dessous. Ces tests verrouillent le contrat de
 * structure ; ils ne voient aucun pixel — le recouvrement des deux navs et
 * l'espace mort en bas de page se vérifient en E2E (cf. CLAUDE.md).
 */
describe('MainLayout — fondations desktop (#347)', () => {
  it('sert la colonne `content` au lieu de la colonne `app`', () => {
    render(
      <MainLayout>
        <p>Contenu app</p>
      </MainLayout>,
    );
    const topNav = screen.getByRole('navigation', { name: 'Navigation principale' });
    // La colonne interne de la barre est le SiteShell : elle donne la largeur de
    // page, donc c'est elle qui doit avoir quitté max-w-lg.
    const column = topNav.firstElementChild;
    expect(column).toHaveClass('max-w-content');
    expect(column).not.toHaveClass('max-w-lg');
  });

  it('monte les sections dans la barre du haut à partir de md', () => {
    render(
      <MainLayout>
        <p>Contenu app</p>
      </MainLayout>,
    );
    const topNav = screen.getByRole('navigation', { name: 'Navigation principale' });
    for (const label of ['Découvrir', 'Messages', 'Le Passage', 'Profil']) {
      expect(within(topNav).getByRole('link', { name: label })).toBeInTheDocument();
    }
    // usePathname est figé sur /discover par le mock du fichier.
    expect(within(topNav).getByRole('link', { name: 'Découvrir' })).toHaveAttribute(
      'aria-current',
      'page',
    );
  });

  it('masque la tab bar à partir de md — un seul landmark par breakpoint', () => {
    render(
      <MainLayout>
        <p>Contenu app</p>
      </MainLayout>,
    );
    const tabBar = screen.getByRole('navigation', { name: 'Navigation des sections' });
    expect(tabBar).toHaveClass('md:hidden');
    // Sous md rien ne change : la barre reste fixée en bas, avec sa safe-area.
    expect(tabBar).toHaveClass('fixed', 'bottom-0', 'pb-safe');
  });

  it('masque la tab bar sur /bienvenue — le parcours d’accueil est un tunnel court (spec 005)', () => {
    nav.pathname = '/bienvenue';
    render(
      <MainLayout>
        <p>Contenu app</p>
      </MainLayout>,
    );
    expect(screen.queryByRole('navigation', { name: 'Navigation des sections' })).toBeNull();
    // SiteNav reste : on peut toujours se déconnecter.
    expect(screen.getByRole('navigation', { name: 'Navigation principale' })).toBeInTheDocument();
  });
});

/**
 * Le sas du Passage (spec 014, US3-3) : un candidat ne se voit proposer que le
 * Passage et son profil, dans les deux barres. Le statut arrive avec les
 * non-lus (`GET /api/chat/unread`) ; le proxy reste la vraie barrière.
 */
describe('MainLayout — barre du candidat (spec 014)', () => {
  function repondre(corps: Record<string, unknown>) {
    vi.stubGlobal(
      'fetch',
      vi.fn(() => Promise.resolve({ ok: true, json: async () => ({ conversationIds: [], ...corps }) } as Response)),
    );
  }

  it('un candidat ne voit que Le Passage et Profil, sans délai ni nombre', async () => {
    repondre({ candidat: true });
    render(
      <MainLayout>
        <p>Contenu app</p>
      </MainLayout>,
    );
    const tabBar = screen.getByRole('navigation', { name: 'Navigation des sections' });
    await waitFor(() => expect(within(tabBar).queryByRole('link', { name: 'Découvrir' })).toBeNull());
    expect(within(tabBar).getAllByRole('link').map((l) => l.textContent)).toEqual(['Le Passage', 'Profil']);
    const topNav = screen.getByRole('navigation', { name: 'Navigation principale' });
    expect(within(topNav).queryByRole('link', { name: 'Messages' })).toBeNull();
    expect(within(topNav).getByRole('link', { name: 'Le Passage' })).toHaveAttribute('href', '/passage');
    // La marque ramène au Passage : Découvrir le renverrait aussitôt.
    expect(within(topNav).getByRole('link', { name: 'Accueil Libre' })).toHaveAttribute('href', '/passage');
    expect(tabBar.textContent).not.toMatch(/\d/);
  });

  it('un compte accueilli garde ses quatre sections', async () => {
    repondre({ candidat: false });
    render(
      <MainLayout>
        <p>Contenu app</p>
      </MainLayout>,
    );
    const tabBar = screen.getByRole('navigation', { name: 'Navigation des sections' });
    await waitFor(() => expect(within(tabBar).getAllByRole('link')).toHaveLength(4));
  });

  it('un mot qui attend allume la pastille du Passage, sans nombre', async () => {
    repondre({ passage: true });
    render(
      <MainLayout>
        <p>Contenu app</p>
      </MainLayout>,
    );
    const tabBar = screen.getByRole('navigation', { name: 'Navigation des sections' });
    const lien = within(tabBar).getByRole('link', { name: /Le Passage/ });
    await waitFor(() => expect(within(lien).getByLabelText('Un mot t’attend au Passage')).toBeInTheDocument());
    expect(within(tabBar).queryByLabelText('Nouveaux messages')).toBeNull();
  });
});
