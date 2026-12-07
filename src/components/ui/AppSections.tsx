import type { SVGProps } from 'react';
import type { Feature, Features } from '@/lib/features';

/**
 * AppSections — les quatre sections de l'app connectée, source unique (#347, épic #273).
 *
 * Elles se rendent à **deux endroits** selon le breakpoint : la bottom tab bar
 * sous `md` (`(main)/layout.tsx`), la barre du haut à partir de `md` (`SiteNav`,
 * variante connectée). Les deux n'existent jamais ensemble — un seul landmark de
 * navigation par breakpoint — mais elles décrivent la même destination, donc la
 * liste et ses glyphes vivent ici plutôt qu'en double dans les deux surfaces.
 *
 * `Découvrir` a un glyphe plein à l'état actif (le cœur se remplit) ; les trois
 * autres gardent leur trait. C'est le comportement de la tab bar d'origine,
 * conservé tel quel.
 */
export interface AppSection {
  href: string;
  label: string;
  Icon: (props: { active?: boolean } & SVGProps<SVGSVGElement>) => React.ReactElement;
  /** Interrupteur admin dont dépend la section (#418) ; absent = toujours là. */
  feature?: Feature;
}

/**
 * `active` ne se dessine que sur le cœur (rempli) ; ailleurs il est ignoré,
 * mais il ne doit pas finir en attribut du <svg> — React avertit sur chaque
 * page de l'app sinon.
 */
function sansActive({ active, ...props }: { active?: boolean } & SVGProps<SVGSVGElement>): SVGProps<SVGSVGElement> {
  void active;
  return props;
}

function HeartSection({ active = false, ...props }: { active?: boolean } & SVGProps<SVGSVGElement>) {
  return (
    <svg viewBox="0 0 24 24" fill={active ? 'currentColor' : 'none'} stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <path d="M20.84 4.61a5.5 5.5 0 00-7.78 0L12 5.67l-1.06-1.06a5.5 5.5 0 00-7.78 7.78l1.06 1.06L12 21.23l7.78-7.78 1.06-1.06a5.5 5.5 0 000-7.78z" />
    </svg>
  );
}

function ChatSection(p: { active?: boolean } & SVGProps<SVGSVGElement>) {
  const props = sansActive(p);
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <path d="M21 15a2 2 0 01-2 2H7l-4 4V5a2 2 0 012-2h14a2 2 0 012 2z" />
    </svg>
  );
}

function PeopleSection(p: { active?: boolean } & SVGProps<SVGSVGElement>) {
  const props = sansActive(p);
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true" {...props}>
      <path d="M17 21v-2a4 4 0 00-4-4H5a4 4 0 00-4 4v2" />
      <circle cx="9" cy="7" r="4" />
      <path d="M23 21v-2a4 4 0 00-3-3.87" />
      <path d="M16 3.13a4 4 0 010 7.75" />
    </svg>
  );
}

function PersonSection(p: { active?: boolean } & SVGProps<SVGSVGElement>) {
  const props = sansActive(p);
  return (
    <svg viewBox="0 0 24 24" fill="none" stroke="currentColor" strokeWidth="1.5" aria-hidden="true" {...props}>
      <path d="M20 21v-2a4 4 0 00-4-4H8a4 4 0 00-4 4v2" />
      <circle cx="12" cy="7" r="4" />
    </svg>
  );
}

export const APP_SECTIONS: readonly AppSection[] = [
  { href: '/discover', label: 'Découvrir', Icon: HeartSection },
  { href: '/messages', label: 'Messages', Icon: ChatSection },
  { href: '/passage', label: 'Le Passage', Icon: PeopleSection, feature: 'passage' },
  { href: '/profile', label: 'Profil', Icon: PersonSection },
];

/**
 * Les sections ouvertes à un candidat (spec 014, US3-3) : le Passage et son
 * profil. Le reste est fermé côté serveur ; la barre ne propose pas une porte
 * qui renverrait aussitôt au Passage.
 */
const SECTIONS_CANDIDAT: ReadonlySet<string> = new Set(['/passage', '/profile']);

/**
 * Les sections à montrer, une fois les interrupteurs appliqués (#418) et le
 * statut d'accueil pris en compte (spec 014). `candidat` faux par défaut : un
 * statut inconnu montre la barre complète, et le proxy reste la barrière.
 */
export function sectionsVisibles(features: Features, candidat = false): readonly AppSection[] {
  return APP_SECTIONS.filter((s) => (!s.feature || features[s.feature]) && (!candidat || SECTIONS_CANDIDAT.has(s.href)));
}

/** Ce qui allume une pastille de section : une présence, jamais un nombre (spec 003). */
export interface PastillesSections {
  messages: boolean;
  passage: boolean;
}

/**
 * Le libellé de la pastille d'une section, ou `null` si elle reste éteinte.
 * Une seule décision pour la tab bar et la barre du haut.
 */
export function pastilleDe(href: string, p: PastillesSections): string | null {
  if (href === '/messages' && p.messages) return 'Nouveaux messages';
  if (href === '/passage' && p.passage) return 'Un mot t’attend au Passage';
  return null;
}

/**
 * Une section est active sur sa propre route et sur ses sous-routes
 * (`/messages` reste actif dans `/messages/xyz`).
 */
export function isSectionActive(href: string, pathname: string): boolean {
  return pathname === href || pathname.startsWith(href + '/');
}
