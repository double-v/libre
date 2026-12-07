/**
 * Tests composant — SiteNavView (nav unifiée du shell, #276 / épic #273).
 *
 * SiteNavView est la partie **présentationnelle pure** (sans session) : c'est là
 * que vit toute la logique de rendu. Le wrapper `SiteNav` ne fait que résoudre la
 * variante depuis `useSession` puis déléguer ici.
 *
 * Vérifie :
 * 1. Variante guest : marque → `/`, liens publics (Manifesto, Se connecter),
 *    CTA « Créer un compte » → /register, AUCUN ThemeToggle (règle landing figée)
 * 2. Variante connecté : marque → `/discover`, ThemeToggle (Mode), Paramètres ;
 *    Admin seulement si `isAdmin`
 * 3. Barre theme-aware : sticky, translucide via tokens --nav-* (bg-nav-surface +
 *    border-nav-border) + blur, pt-safe ; texte routé sur les tokens nav
 * 4. Échelle de largeurs #277 : colonne interne = SiteShell (max-w-content défaut,
 *    max-w-lg en width="app")
 * 5. A11y : landmark <nav aria-label>, marque labellisée, cibles ≥ 44px
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { useSession } from 'next-auth/react';
import SiteNav, { SiteNavView } from '../SiteNav';
import { DEFAUTS } from '@/lib/features';

vi.mock('next-auth/react', () => ({ useSession: vi.fn() }));
const mockSession = vi.mocked(useSession);

// Files admin (#391) : le wrapper appelle le hook, la vue reçoit un booléen.
const mockUseAdminQueues = vi.fn<(opts: { enabled: boolean }) => { hasPending: boolean }>(() => ({ hasPending: false }));
vi.mock('@/hooks/useAdminQueues', () => ({
  useAdminQueues: (opts: { enabled: boolean }) => mockUseAdminQueues(opts),
}));

describe('<SiteNavView /> — variante guest', () => {
  it('exposes brand → /, public links and the register CTA, no ThemeToggle', () => {
    render(<SiteNavView variant="guest" />);

    expect(screen.getByRole('link', { name: 'Accueil Libre' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'Manifesto' })).toHaveAttribute('href', '/manifesto');
    expect(screen.getByRole('link', { name: 'Journal' })).toHaveAttribute('href', '/journal');
    expect(screen.getByRole('link', { name: 'Se connecter' })).toHaveAttribute('href', '/login');
    expect(screen.getByRole('link', { name: 'Créer un compte' })).toHaveAttribute('href', '/register');

    // Règle figée : la landing/guest n'expose aucun sélecteur (ThemeToggle = bouton).
    expect(screen.queryByRole('button')).toBeNull();
    expect(screen.queryByRole('link', { name: 'Paramètres' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Administration' })).toBeNull();
  });

  it('la marque utilise le glyphe cœur de référence (HeartMark), plus le cœur-soleil à rayons (#294)', () => {
    const { container } = render(<SiteNavView variant="guest" />);
    const brand = screen.getByRole('link', { name: 'Accueil Libre' });
    // glyphe de référence = un path cœur unique ; l'ancien cœur-soleil avait 5 <rect>.
    expect(brand.querySelector('path')).toHaveAttribute('d', expect.stringMatching(/^M12 21s-7\.5-4\.6-10-9\.3/));
    expect(container.querySelectorAll('rect')).toHaveLength(0);
  });

  it('encapsule le cœur dans la pastille coral signature de la lobby-nav — fond coral, cœur blanc, radius theme-aware (#282)', () => {
    render(<SiteNavView variant="guest" />);
    const brand = screen.getByRole('link', { name: 'Accueil Libre' });
    // Rapprochement #282 : pastille coral (bg-coral + glyphe text-white) au radius
    // theme-aware `rounded-control` — fidèle au `.lobby-nav__logo`, pas un cœur nu.
    const pastille = brand.querySelector('svg')!.parentElement as HTMLElement;
    expect(pastille).toHaveClass('bg-coral', 'text-white', 'rounded-control');
    // Le wordmark reprend la couleur de texte de la nav (token --nav-text,
    // theme-aware ; always-dark sous [data-lobby] pour la home), pas coral.
    expect(brand.querySelector('span:last-child')).toHaveClass('text-nav-text');
  });
});

describe('<SiteNavView /> — variante connecté', () => {
  it('exposes brand → /discover, a Mode toggle and Paramètres (no admin by default)', () => {
    render(<SiteNavView variant="authed" />);

    expect(screen.getByRole('link', { name: 'Accueil Libre' })).toHaveAttribute('href', '/discover');
    // ThemeToggle = un unique bouton (axe Mode)
    const toggle = screen.getByRole('button');
    expect(toggle.getAttribute('aria-label') ?? '').toMatch(/Apparence/);
    expect(screen.getByRole('link', { name: 'Paramètres' })).toHaveAttribute('href', '/settings');

    // Pas d'admin sans le flag, ni de CTA/liens guest.
    expect(screen.queryByRole('link', { name: 'Administration' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Créer un compte' })).toBeNull();
    expect(screen.queryByRole('link', { name: 'Se connecter' })).toBeNull();
  });

  it('shows the Admin link only when isAdmin', () => {
    render(<SiteNavView variant="authed" isAdmin />);
    expect(screen.getByRole('link', { name: 'Administration' })).toHaveAttribute('href', '/admin');
  });
});

describe('<SiteNavView /> — barre & largeurs', () => {
  it('is a sticky, theme-aware translucent bar (tokens --nav-*) with safe-area', () => {
    const { container } = render(<SiteNavView variant="guest" />);
    const bar = container.firstElementChild as HTMLElement;
    // La barre consomme les tokens nav (base = surface/hairline ; surchargés en
    // instance always-dark sous [data-lobby] → look home), pas bg-surface/hairline directs.
    expect(bar).toHaveClass('sticky', 'bg-nav-surface', 'backdrop-blur-md', 'border-nav-border', 'pt-safe');
  });

  it('routes public links through the dimmed nav text token', () => {
    render(<SiteNavView variant="guest" />);
    // Les liens publics (Manifesto/Se connecter) = text-nav-text-dim (theme-aware,
    // clair sur la home always-dark) au lieu de text-muted direct.
    expect(screen.getByRole('link', { name: 'Se connecter' })).toHaveClass('text-nav-text-dim');
    expect(screen.getByRole('link', { name: 'Manifesto' })).toHaveClass('text-nav-text-dim');
  });

  it('uses the centralized width scale for the inner column (#277)', () => {
    const { container, rerender } = render(<SiteNavView variant="guest" />);
    // La colonne interne est un SiteShell (enfant direct du <nav>).
    let column = container.querySelector('nav > div') as HTMLElement;
    expect(column).toHaveClass('mx-auto', 'max-w-content');

    rerender(<SiteNavView variant="authed" width="app" />);
    column = container.querySelector('nav > div') as HTMLElement;
    expect(column).toHaveClass('max-w-lg');
  });

  it('exposes a labelled nav landmark and ≥44px touch targets', () => {
    render(<SiteNavView variant="guest" />);
    expect(screen.getByRole('navigation', { name: 'Navigation principale' })).toBeInTheDocument();
    // Le CTA et les liens publics respectent la cible tactile.
    expect(screen.getByRole('link', { name: 'Créer un compte' })).toHaveClass('min-h-[44px]');
    expect(screen.getByRole('link', { name: 'Se connecter' })).toHaveClass('min-h-[44px]');
  });

  it('collapses cleanly on mobile: Manifesto hidden < sm, CTA never wraps', () => {
    // Garde de non-régression du bug mobile (invisible en jsdom, vu au pixel) :
    // la base des liens ne doit PAS porter d'`inline-flex` inconditionnel, sinon
    // il écrase le `hidden` responsive → Manifesto restait visible < sm.
    render(<SiteNavView variant="guest" />);
    const manifesto = screen.getByRole('link', { name: 'Manifesto' });
    expect(manifesto).toHaveClass('hidden', 'sm:inline-flex');
    expect(manifesto).not.toHaveClass('inline-flex');
    // Le CTA reste sur une ligne quand la barre se resserre.
    expect(screen.getByRole('link', { name: 'Créer un compte' })).toHaveClass('whitespace-nowrap');
  });
});

describe('<SiteNav /> — dérivation depuis la session', () => {
  beforeEach(() => mockSession.mockReset());

  it('renders the guest variant when unauthenticated', () => {
    mockSession.mockReturnValue({ data: null, status: 'unauthenticated' } as never);
    render(<SiteNav />);
    expect(screen.getByRole('link', { name: 'Accueil Libre' })).toHaveAttribute('href', '/');
    expect(screen.getByRole('link', { name: 'Créer un compte' })).toBeInTheDocument();
  });

  it('renders the authed variant with Admin when the session role is ADMIN', () => {
    mockSession.mockReturnValue({
      data: { user: { role: 'admin' } },
      status: 'authenticated',
    } as never);
    render(<SiteNav />);
    expect(screen.getByRole('link', { name: 'Accueil Libre' })).toHaveAttribute('href', '/discover');
    expect(screen.getByRole('link', { name: 'Administration' })).toHaveAttribute('href', '/admin');
  });

  it('honours an explicit variant override regardless of session', () => {
    mockSession.mockReturnValue({ data: null, status: 'unauthenticated' } as never);
    render(<SiteNav variant="authed" />);
    expect(screen.getByRole('link', { name: 'Paramètres' })).toBeInTheDocument();
  });
});

/**
 * Sections de l'app dans la barre (#347, amendement desktop de l'épic #273).
 *
 * Deux surfaces rendent les mêmes quatre destinations à des breakpoints
 * différents — `SiteNav` à partir de `md`, la bottom tab bar en-dessous — et ne
 * coexistent jamais. Ces tests verrouillent le contrat de la surface desktop :
 * qui les affiche, laquelle est marquée active, et le plancher de cible tactile.
 * Ils ne prouvent rien sur des pixels : l'empilement des deux navs se vérifie
 * en E2E (cf. CLAUDE.md, deux gates).
 */
describe('<SiteNavView /> — sections de l’app (#347)', () => {
  const sections = ['Découvrir', 'Messages', 'Le Passage', 'Profil'];

  it('renders the four sections for the authed variant when asked', () => {
    render(<SiteNavView variant="authed" showSections pathname="/discover" />);
    for (const label of sections) {
      expect(screen.getByRole('link', { name: label })).toBeInTheDocument();
    }
    expect(screen.getByRole('link', { name: 'Messages' })).toHaveAttribute('href', '/messages');
    expect(screen.getByRole('link', { name: 'Le Passage' })).toHaveAttribute('href', '/passage');
  });

  it('candidat (spec 014) : Le Passage et Profil seulement, et la marque mène au Passage', () => {
    render(<SiteNavView variant="authed" showSections candidat pathname="/passage" />);
    for (const label of ['Découvrir', 'Messages']) expect(screen.queryByRole('link', { name: label })).toBeNull();
    expect(screen.getByRole('link', { name: 'Le Passage' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Profil' })).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Accueil Libre' })).toHaveAttribute('href', '/passage');
  });

  it('Passage coupé : un candidat garde son Profil', () => {
    render(<SiteNavView variant="authed" showSections candidat features={{ ...DEFAUTS, passage: false }} pathname="/profile" />);
    expect(screen.queryByRole('link', { name: 'Le Passage' })).toBeNull();
    expect(screen.getByRole('link', { name: 'Profil' })).toBeInTheDocument();
  });

  it('pastille du Passage quand un mot attend (spec 014), indépendante des messages', () => {
    render(<SiteNavView variant="authed" showSections hasUnreadPassage pathname="/discover" />);
    expect(screen.getByLabelText('Un mot t’attend au Passage')).toBeInTheDocument();
    expect(screen.queryByLabelText('Nouveaux messages')).toBeNull();
  });

  it('keeps them out of the guest bar and of the authed bar that did not ask', () => {
    // Un inscrit qui lit /manifesto est bien `authed` : la page n'est pas l'app
    // pour autant, et n'a pas de tab bar à remplacer. D'où l'opt-in explicite.
    const { unmount } = render(<SiteNavView variant="authed" pathname="/manifesto" />);
    expect(screen.queryByRole('link', { name: 'Découvrir' })).toBeNull();
    unmount();

    render(<SiteNavView variant="guest" showSections pathname="/" />);
    expect(screen.queryByRole('link', { name: 'Découvrir' })).toBeNull();
  });

  it('marks the current section — and stays marked on its sub-routes', () => {
    const { unmount } = render(<SiteNavView variant="authed" showSections pathname="/messages" />);
    expect(screen.getByRole('link', { name: 'Messages' })).toHaveAttribute('aria-current', 'page');
    expect(screen.getByRole('link', { name: 'Découvrir' })).not.toHaveAttribute('aria-current');
    unmount();

    // /messages/abc reste dans Messages : l'état actif suit la sous-route.
    render(<SiteNavView variant="authed" showSections pathname="/messages/abc" />);
    expect(screen.getByRole('link', { name: 'Messages' })).toHaveAttribute('aria-current', 'page');
  });

  it('hides them below md and holds the 44px touch floor', () => {
    render(<SiteNavView variant="authed" showSections pathname="/discover" />);
    const discover = screen.getByRole('link', { name: 'Découvrir' });
    // Sous `md`, c'est la tab bar qui navigue : un seul landmark par breakpoint.
    expect(discover.parentElement).toHaveClass('hidden', 'md:flex');
    // La pastille du canvas fait 40px ; la cible, elle, garde le plancher.
    expect(discover).toHaveClass('min-h-[44px]');
  });
});

describe('<SiteNavView /> — pastille de non-lus sur Messages (#389)', () => {
  it('pose la pastille sur la section Messages, et seulement là, quand hasUnreadMessages', () => {
    render(<SiteNavView variant="authed" showSections hasUnreadMessages pathname="/discover" />);
    const dots = screen.getAllByRole('status', { name: 'Nouveaux messages' });
    expect(dots).toHaveLength(1);
    expect(screen.getByRole('link', { name: /Messages/ })).toContainElement(dots[0]);
    // Une présence, jamais un nombre
    expect(screen.getByRole('link', { name: /Messages/ }).textContent).toBe('Messages');
  });

  it("aucune pastille sans non-lu", () => {
    render(<SiteNavView variant="authed" showSections pathname="/discover" />);
    expect(screen.queryByRole('status', { name: 'Nouveaux messages' })).toBeNull();
  });
});

/**
 * Pastille d'accès admin (#391, spec 003 US3). FR-013 : pour un non-admin, rien
 * de visible NI de chargé — le hook est appelé avec `enabled=false`, et c'est
 * lui qui garantit l'absence de fetch (cf. useAdminQueues.test.tsx). Ici on
 * vérifie le contrat entre le wrapper et le hook, et le rendu de la vue.
 */
describe('<SiteNavView /> — pastille d’accès admin (#391)', () => {
  it('pose la pastille sur le lien Administration quand hasAdminPending', () => {
    render(<SiteNavView variant="authed" isAdmin hasAdminPending />);
    const dot = screen.getByRole('status', { name: 'Éléments en attente' });
    expect(screen.getByRole('link', { name: 'Administration' })).toContainElement(dot);
    // Une présence, jamais un nombre côté app membre.
    expect(screen.getByRole('link', { name: 'Administration' }).textContent).toBe('');
  });

  it('aucune pastille sans élément en attente', () => {
    render(<SiteNavView variant="authed" isAdmin />);
    expect(screen.queryByRole('status', { name: 'Éléments en attente' })).toBeNull();
  });

  it('ignore hasAdminPending pour un non-admin (pas de lien, pas de pastille)', () => {
    render(<SiteNavView variant="authed" hasAdminPending />);
    expect(screen.queryByRole('link', { name: 'Administration' })).toBeNull();
    expect(screen.queryByRole('status', { name: 'Éléments en attente' })).toBeNull();
  });
});

describe('<SiteNavView /> — réponse de l’équipe (#477)', () => {
  it('pose la pastille sur Paramètres quand l’équipe a répondu, sans nombre', () => {
    render(<SiteNavView variant="authed" hasFeedbackReply />);
    const dot = screen.getByRole('status', { name: 'L’équipe t’a répondu' });
    expect(screen.getByRole('link', { name: 'Paramètres' })).toContainElement(dot);
    expect(screen.getByRole('link', { name: 'Paramètres' }).textContent).toBe('');
  });

  it('aucune pastille sans réponse', () => {
    render(<SiteNavView variant="authed" />);
    expect(screen.queryByRole('status', { name: 'L’équipe t’a répondu' })).toBeNull();
  });
});

describe('<SiteNavView /> — refus de selfie pas encore vu (spec 012, FR-010)', () => {
  it('pose une pastille sur Paramètres, sans nombre ni motif', () => {
    render(<SiteNavView variant="authed" hasVerificationRefus />);
    const dot = screen.getByRole('status', { name: 'Ta vérification a une réponse' });
    expect(screen.getByRole('link', { name: 'Paramètres' })).toContainElement(dot);
    expect(screen.getByRole('link', { name: 'Paramètres' }).textContent).toBe('');
  });

  it('une seule pastille quand l’équipe a aussi répondu à un retour', () => {
    render(<SiteNavView variant="authed" hasFeedbackReply hasVerificationRefus />);
    expect(screen.getAllByRole('status')).toHaveLength(1);
  });

  it('aucune pastille sans refus en attente', () => {
    render(<SiteNavView variant="authed" />);
    expect(screen.queryByRole('status', { name: 'Ta vérification a une réponse' })).toBeNull();
  });
});

describe('<SiteNav /> — files admin depuis la session (#391)', () => {
  beforeEach(() => {
    mockSession.mockReset();
    mockUseAdminQueues.mockReset();
    mockUseAdminQueues.mockReturnValue({ hasPending: false });
  });

  it("n'active le hook que pour un rôle ADMIN", () => {
    mockSession.mockReturnValue({ data: { user: { role: 'ADMIN' } }, status: 'authenticated' } as never);
    render(<SiteNav />);
    expect(mockUseAdminQueues).toHaveBeenCalledWith({ enabled: true });
  });

  it('laisse le hook désactivé pour un membre et pour un invité', () => {
    mockSession.mockReturnValue({ data: { user: { role: 'USER' } }, status: 'authenticated' } as never);
    render(<SiteNav />);
    expect(mockUseAdminQueues).toHaveBeenCalledWith({ enabled: false });
    expect(mockUseAdminQueues).not.toHaveBeenCalledWith({ enabled: true });

    mockUseAdminQueues.mockClear();
    mockSession.mockReturnValue({ data: null, status: 'unauthenticated' } as never);
    render(<SiteNav />);
    expect(mockUseAdminQueues).toHaveBeenCalledWith({ enabled: false });
    expect(mockUseAdminQueues).not.toHaveBeenCalledWith({ enabled: true });
  });

  it('porte la pastille quand le hook signale des éléments en attente', () => {
    mockSession.mockReturnValue({ data: { user: { role: 'ADMIN' } }, status: 'authenticated' } as never);
    mockUseAdminQueues.mockReturnValue({ hasPending: true });
    render(<SiteNav />);
    expect(screen.getByRole('link', { name: 'Administration' })).toContainElement(
      screen.getByRole('status', { name: 'Éléments en attente' }),
    );
  });
});
