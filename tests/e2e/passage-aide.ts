import type { Browser, BrowserContext } from '@playwright/test';
import { encode } from 'next-auth/jwt';

/**
 * E2E du Passage (spec 014). Ils visent une app servie sur une base jetable
 * chargée avec `prisma/seed-passage-014.sql`, jamais Neon :
 *
 *   DATABASE_URL=<base jetable> NEXTAUTH_SECRET=<s> NEXTAUTH_URL=http://localhost:3107 npx next dev -p 3107
 *   E2E_BASE_URL=http://localhost:3107 E2E_NEXTAUTH_SECRET=<s> npx playwright test --project=passage
 *
 * Le jeton de session est fabriqué ici avec le secret du serveur de test, au
 * lieu de passer par `/login` : les comptes factices n'ont pas de mot de
 * passe. Sans `E2E_NEXTAUTH_SECRET`, les tests sont sautés.
 */
export const SECRET = process.env.E2E_NEXTAUTH_SECRET ?? '';
export const BASE = process.env.E2E_BASE_URL ?? 'http://localhost:3000';

/** Les comptes du jeu factice, avec les identifiants fixes du seed. */
export const COMPTE = {
  accueillie: { id: '00000000-0000-4000-8014-000000000001', pseudo: 'Accueillie' },
  candidate: { id: '00000000-0000-4000-8014-000000000002', pseudo: 'Candidate' },
  enParcours: { id: '00000000-0000-4000-8014-000000000003', pseudo: 'EnParcours' },
} as const;

export type Compte = (typeof COMPTE)[keyof typeof COMPTE];

export const MOBILE = { width: 375, height: 812 } as const;
export const BUREAU = { width: 1280, height: 800 } as const;

/** Un contexte connecté au compte factice, bandeau des cookies déjà accepté. */
export async function contexteDe(
  browser: Browser,
  compte: Compte,
  viewport: { width: number; height: number } = MOBILE,
  options: { reducedMotion?: 'reduce' | 'no-preference' } = {},
): Promise<BrowserContext> {
  const jeton = await encode({
    token: { id: compte.id, sub: compte.id, role: 'USER', name: compte.pseudo, email: `${compte.pseudo.toLowerCase()}@passage.test` },
    secret: SECRET,
  });
  const c = await browser.newContext({ viewport, baseURL: BASE, reducedMotion: options.reducedMotion });
  await c.addCookies([{ name: 'next-auth.session-token', value: jeton, domain: new URL(BASE).hostname, path: '/' }]);
  await c.addInitScript(() => {
    try { localStorage.setItem('libre_cookie_consent', JSON.stringify({ accepted: true, date: new Date().toISOString() })); } catch { /* sans stockage */ }
  });
  return c;
}

/**
 * Nombre de points d'un élément réellement peints à l'écran, sur une grille
 * de 3 × 2 : un élément coupé ou recouvert en partie n'a pas ses six points.
 * Jamais le seul centre (règle de mesure du dépôt).
 */
export const POINTS_PEINTS = `(el) => {
  const r = el.getBoundingClientRect();
  let n = 0;
  for (const fx of [0.1, 0.5, 0.9]) for (const fy of [0.2, 0.8]) {
    const vu = document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy);
    if (vu && el.contains(vu)) n++;
  }
  return n;
}`;
