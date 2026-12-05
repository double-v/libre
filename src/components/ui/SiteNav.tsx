'use client';

import type { ReactNode } from 'react';
import Link from 'next/link';
import { usePathname } from 'next/navigation';
import { useSession } from 'next-auth/react';
import ThemeToggle from './ThemeToggle';
import SiteShell, { type ShellWidth } from './SiteShell';
import HeartMark from './HeartMark';
import { sectionsVisibles, isSectionActive, pastilleDe } from './AppSections';
import { useFeatures } from '@/hooks/useFeatures';
import { DEFAUTS, type Features } from '@/lib/features';
import NotificationDot from './NotificationDot';
import { useUnread } from '@/hooks/useUnread';
import { useAdminQueues } from '@/hooks/useAdminQueues';
import { useFeedbackReply } from '@/hooks/useFeedbackReply';
import { useVerificationStatut } from '@/hooks/useVerificationStatut';

/**
 * SiteNav — nav unique du shell unifié (#276, épic #273).
 *
 * Une seule barre, deux variantes de session (`guest` / `authed`), dans le langage
 * visuel de la home : sticky, translucide + blur via les tokens `--nav-*`
 * (`bg-nav-surface` / `border-nav-border` / `text-nav-text[-dim]`), theme-aware
 * (base dérivée de surface/content — pas de neutre froid), safe-area. Sous
 * `[data-lobby]` (la home) ces tokens sont surchargés en instance **always-dark**
 * : le même composant rend le look `LobbyNav` historique sans nav bespoke.
 * Nav unique de **toutes** les zones, home comprise (#273) : remplace `LobbyNav`
 * (home, #273), `TopNav` (supprimé au cleanup #283) et la nav ad hoc de
 * `/manifesto` (branchées zone par zone en #278→#281).
 *
 * Contrôle du thème (règle figée, session 2026-07-12) : la variante connectée
 * porte le `ThemeToggle` (axe Mode seul) ; le choix du thème vit dans les
 * Paramètres. La variante guest (dont la landing) n'expose **aucun** sélecteur.
 *
 * Nav de sections (#347, amendement desktop de l'épic #273) : à partir de `md`,
 * la variante connectée porte elle-même les quatre sections (`showSections`) et
 * la bottom tab bar s'efface. Sous `md`, l'inverse. Les deux ne coexistent plus
 * — un seul landmark de navigation par breakpoint.
 */
export type SiteNavVariant = 'guest' | 'authed';

export interface SiteNavViewProps {
  /** Variante de session (résolue par `SiteNav` depuis `useSession`). */
  variant: SiteNavVariant;
  /** Affiche l'entrée Admin (variante `authed`). */
  isAdmin?: boolean;
  /** Largeur de la colonne interne — échelle centralisée #277. Défaut `content`. */
  width?: ShellWidth;
  /** Contenu rendu au-dessus de la barre, dans le conteneur sticky (ex. bannière). */
  banner?: ReactNode;
  /**
   * Rend les quatre sections de l'app à partir de `md` (#347). Explicite, et non
   * déduit de la session : un inscrit qui lit `/manifesto` est bien `authed`, mais
   * cette page n'est pas l'app et n'a pas de tab bar à remplacer.
   */
  showSections?: boolean;
  /** Pastille sur la section Messages (#389) — résolue par le wrapper via `useUnread`. */
  hasUnreadMessages?: boolean;
  /** Pastille sur la section Le Passage : un mot attend (spec 014) — résolue via `useUnread`. */
  hasUnreadPassage?: boolean;
  /** Compte candidat (spec 014, US3-3) : seules les sections Le Passage et Profil — résolu via `useUnread`. */
  candidat?: boolean;
  /** Interrupteurs admin (#418) — résolus par le wrapper via `useFeatures`. Défaut : tout activé. */
  features?: Features;
  /** Pastille sur l'accès Administration (#391) — résolue par le wrapper via `useAdminQueues`. Sans effet si `!isAdmin`. */
  hasAdminPending?: boolean;
  /** Pastille sur Paramètres : l'équipe a répondu à un retour (#477) — résolue par le wrapper via `useFeedbackReply`. */
  hasFeedbackReply?: boolean;
  /** Pastille sur Paramètres : un refus de selfie pas encore vu (spec 012, FR-010) — résolue via `useVerificationStatut`. */
  hasVerificationRefus?: boolean;
  /** Route courante, pour l'état actif des sections (résolue par `SiteNav`). */
  pathname?: string;
}

// Tokens only (cf. CLAUDE.md) : texte via --nav-* (theme-aware, always-dark sous
// [data-lobby]), focus ring coral, cibles ≥ 44px.
const iconLinkClass =
  'inline-flex min-h-[44px] items-center rounded-control p-2 text-nav-text-dim transition-colors hover:bg-fill-subtle hover:text-nav-text focus-visible:outline-none focus-visible:shadow-focus';
// Pas de `display` dans la base : chaque consommateur pose le sien (`inline-flex`
// ou `hidden sm:inline-flex`), sinon un `inline-flex` de base écraserait le `hidden`
// responsive (bug : Manifesto restait visible < sm). `whitespace-nowrap` empêche le
// retour à la ligne quand la barre se resserre (mobile).
const textLinkClass =
  'min-h-[44px] items-center whitespace-nowrap px-2 text-sm font-medium text-nav-text-dim transition-colors hover:text-nav-text focus-visible:outline-none focus-visible:shadow-focus';
const ctaClass =
  'inline-flex min-h-[44px] items-center whitespace-nowrap rounded-full bg-coral px-4 text-sm font-semibold text-white transition-colors hover:bg-terracotta focus-visible:outline-none focus-visible:shadow-focus';
// Sections (#347) : pastille pleine à l'état actif, comme au canvas de référence
// (design-system/canvas/mode-connecte). La cible tactile fait 44px, la pastille
// 40px — le canvas dessine 40px partout, le plancher de CLAUDE.md prime.
// L'encre de l'état actif est `content` et non `terracotta` : sur `--sunken`,
// terracotta plafonne à 3,95:1, sous le seuil AA de 4,5:1 pour ce corps de texte.
const sectionLinkClass =
  'inline-flex min-h-[44px] items-center whitespace-nowrap rounded-control text-[15px] focus-visible:outline-none focus-visible:shadow-focus';
const sectionPillClass = 'flex h-10 items-center gap-2 rounded-control px-4 transition-colors';

/**
 * Partie présentationnelle pure (sans session) — toute la logique de rendu.
 * Exportée pour être testée directement (variantes + a11y) sans SessionProvider.
 */
export function SiteNavView({
  variant,
  isAdmin = false,
  width = 'content',
  banner,
  showSections = false,
  hasUnreadMessages = false,
  hasUnreadPassage = false,
  candidat = false,
  hasAdminPending = false,
  hasFeedbackReply = false,
  hasVerificationRefus = false,
  pathname = '',
  features = DEFAUTS,
}: SiteNavViewProps) {
  const authed = variant === 'authed';

  return (
    <div className="sticky top-0 z-40 border-b border-nav-border bg-nav-surface pt-safe backdrop-blur-md">
      {banner}
      <nav aria-label="Navigation principale">
        <SiteShell width={width} className="flex items-center justify-between gap-2 py-2">
          <div className="flex items-center gap-7">
            {/* Un candidat (spec 014) rentre au Passage : Découvrir le renverrait aussitôt. */}
            <Brand href={authed ? (candidat ? '/passage' : '/discover') : '/'} />

            {/* Sections adossées à la marque (#347) — masquées sous `md`, où la
                bottom tab bar prend le relais. */}
            {authed && showSections && (
              <div className="hidden items-center gap-0.5 md:flex">
                {sectionsVisibles(features, candidat).map(({ href, label, Icon }) => {
                  const active = isSectionActive(href, pathname);
                  const pastille = pastilleDe(href, { messages: hasUnreadMessages, passage: hasUnreadPassage });
                  return (
                    <Link
                      key={href}
                      href={href}
                      aria-current={active ? 'page' : undefined}
                      className={sectionLinkClass}
                    >
                      <span
                        className={`${sectionPillClass} ${
                          active
                            ? 'bg-sunken font-semibold text-content'
                            : 'font-medium text-nav-text-dim hover:bg-fill-subtle hover:text-nav-text'
                        }`}
                      >
                        <span className="relative">
                          <Icon active={active} width={18} height={18} />
                          {pastille && <NotificationDot aria-label={pastille} />}
                        </span>
                        {label}
                      </span>
                    </Link>
                  );
                })}
              </div>
            )}
          </div>

          <div className="flex items-center gap-1 sm:gap-2">
            {authed ? (
              <>
                <ThemeToggle />
                {isAdmin && (
                  <Link href="/admin" aria-label="Administration" title="Administration" className={iconLinkClass}>
                    <span className="relative">
                      <ShieldIcon />
                      {hasAdminPending && <NotificationDot aria-label="Éléments en attente" />}
                    </span>
                  </Link>
                )}
                <Link href="/settings" aria-label="Paramètres" title="Paramètres" className={iconLinkClass}>
                  <span className="relative">
                    <GearIcon />
                    {hasFeedbackReply && <NotificationDot aria-label="L’équipe t’a répondu" />}
                    {!hasFeedbackReply && hasVerificationRefus && <NotificationDot aria-label="Ta vérification a une réponse" />}
                  </span>
                </Link>
              </>
            ) : (
              <>
                <Link href="/manifesto" className={`hidden sm:inline-flex ${textLinkClass}`}>
                  Manifesto
                </Link>
                {/* Journal « Où en est Libre » (spec 007, US4) : même traitement que
                    Manifesto — masqué sur téléphone, sans badge de nouveauté. */}
                <Link href="/journal" className={`hidden sm:inline-flex ${textLinkClass}`}>
                  Journal
                </Link>
                <Link href="/login" className={`inline-flex ${textLinkClass}`}>
                  Se connecter
                </Link>
                <Link href="/register" className={ctaClass}>
                  Créer un compte
                </Link>
              </>
            )}
          </div>
        </SiteShell>
      </nav>
    </div>
  );
}

/**
 * SiteNav — wrapper prêt à monter dans les layouts. Résout la variante depuis la
 * session (surchargeable par `variant`/`isAdmin` pour les contextes forcés : la
 * landing est toujours `guest`).
 */
export default function SiteNav({
  variant,
  isAdmin,
  width,
  banner,
  showSections,
  pathname,
}: Partial<SiteNavViewProps> = {}) {
  const { data: session, status } = useSession();
  const currentPath = usePathname();
  const { hasUnread, hasUnreadPassage, candidat } = useUnread();
  const features = useFeatures();
  const resolvedVariant: SiteNavVariant = variant ?? (status === 'authenticated' ? 'authed' : 'guest');
  const resolvedIsAdmin = isAdmin ?? session?.user?.role?.toUpperCase() === 'ADMIN';
  // FR-013 : un non-admin ne charge rien — c'est `enabled` qui le garantit, pas le rendu.
  const { hasPending: hasAdminPending } = useAdminQueues({ enabled: resolvedIsAdmin });
  const { hasReply: hasFeedbackReply } = useFeedbackReply({ enabled: status === 'authenticated' });
  const { refusNonVu: hasVerificationRefus } = useVerificationStatut({ enabled: status === 'authenticated' });

  return (
    <SiteNavView
      variant={resolvedVariant}
      isAdmin={resolvedIsAdmin}
      width={width}
      banner={banner}
      showSections={showSections}
      hasUnreadMessages={hasUnread}
      hasUnreadPassage={hasUnreadPassage}
      candidat={candidat}
      features={features}
      hasAdminPending={hasAdminPending}
      hasFeedbackReply={hasFeedbackReply}
      hasVerificationRefus={hasVerificationRefus}
      pathname={pathname ?? currentPath ?? ''}
    />
  );
}

/**
 * Marque = pastille coral signature + wordmark, fidèle à la `lobby-nav` (#282).
 * Logo de référence unique (#294) = HeartMark ; enfermé dans une pastille coral
 * (fond `bg-coral`, glyphe `text-white`) au radius theme-aware `rounded-control`
 * — même traitement que `.lobby-nav__logo`, mais en tokens sémantiques (pas de
 * `--lobby-*`) pour rester clair/sombre partout. Zéro hex inline (cf. CLAUDE.md).
 */
function Brand({ href }: { href: string }) {
  return (
    <Link href={href} aria-label="Accueil Libre" className="flex items-center gap-2">
      <span className="inline-flex h-8 w-8 items-center justify-center rounded-control bg-coral text-white">
        <HeartMark className="h-[18px] w-[18px]" />
      </span>
      <span className="text-lg font-bold tracking-tight text-nav-text">Libre</span>
    </Link>
  );
}

function ShieldIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d="M12 22s8-4 8-10V5l-8-3-8 3v7c0 6 8 10 8 10z" />
    </svg>
  );
}

function GearIcon() {
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <circle cx="12" cy="12" r="3" />
      <path d="M19.4 15a1.65 1.65 0 00.33 1.82l.06.06a2 2 0 010 2.83 2 2 0 01-2.83 0l-.06-.06a1.65 1.65 0 00-1.82-.33 1.65 1.65 0 00-1 1.51V21a2 2 0 01-4 0v-.09A1.65 1.65 0 009 19.4a1.65 1.65 0 00-1.82.33l-.06.06a2 2 0 01-2.83 0 2 2 0 010-2.83l.06-.06a1.65 1.65 0 00.33-1.82 1.65 1.65 0 00-1.51-1H3a2 2 0 010-4h.09A1.65 1.65 0 004.6 9a1.65 1.65 0 00-.33-1.82l-.06-.06a2 2 0 112.83-2.83l.06.06a1.65 1.65 0 001.82.33H9a1.65 1.65 0 001-1.51V3a2 2 0 014 0v.09a1.65 1.65 0 001 1.51 1.65 1.65 0 001.82-.33l.06-.06a2 2 0 012.83 2.83l-.06.06a1.65 1.65 0 00-.33 1.82V9a1.65 1.65 0 001.51 1H21a2 2 0 010 4h-.09a1.65 1.65 0 00-1.51 1z" />
    </svg>
  );
}
