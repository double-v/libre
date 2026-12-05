import type { Browser, BrowserContext } from '@playwright/test';
import { encode } from 'next-auth/jwt';
import { Pool } from 'pg';

/**
 * E2E du Passage (spec 014). Ils visent une app servie sur une base jetable
 * chargée avec `prisma/seed-passage-014.sql`, jamais Neon :
 *
 *   DATABASE_URL=<base jetable> NEXTAUTH_SECRET=<s> NEXTAUTH_URL=http://localhost:3107 npx next dev -p 3107
 *   E2E_BASE_URL=http://localhost:3107 E2E_NEXTAUTH_SECRET=<s> E2E_DATABASE_URL=<base jetable> \
 *     npx playwright test --project=passage --workers=1
 *
 * `--workers=1` : un test coupe le Passage pour tout le serveur (US7-2), les
 * autres ne doivent pas tourner pendant ce temps. Sans `E2E_DATABASE_URL`, ce
 * test-là est sauté.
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
  equipe: { id: '00000000-0000-4000-8014-000000000004', pseudo: 'Equipe', role: 'ADMIN' },
  arrivante: { id: '00000000-0000-4000-8014-000000000005', pseudo: 'Arrivante' },
  romarin: { id: '00000000-0000-4000-8014-000000000013', pseudo: 'Romarin' },
} as const;

/**
 * Les voisins accueillis du seed, par pseudo : un E2E qui croise « le premier
 * venu » s'y connecte ensuite. Ni candidat, ni compte en parcours, ni équipe :
 * leur Passage ne s'ouvre pas de la même façon.
 */
export const VOISINS: Readonly<Record<string, string>> = {
  Accueillie: COMPTE.accueillie.id,
  Ciboulette: '00000000-0000-4000-8014-000000000010',
  Pivoine: '00000000-0000-4000-8014-000000000011',
  Noisette: '00000000-0000-4000-8014-000000000012',
  Romarin: COMPTE.romarin.id,
  Capucine: '00000000-0000-4000-8014-000000000014',
  Mirabelle: '00000000-0000-4000-8014-000000000015',
  Basilic: '00000000-0000-4000-8014-000000000016',
};

/** La rencontre semée au seuil du pouce, entre Accueillie et Romarin. */
export const RENCONTRE_POUCE = '00000000-0000-4000-8014-0000000000a1';

export type Compte = { id: string; pseudo: string; role?: 'ADMIN' };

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
    token: { id: compte.id, sub: compte.id, role: compte.role ?? 'USER', name: compte.pseudo, email: `${compte.pseudo.toLowerCase()}@passage.test` },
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

export const BASE_JETABLE = process.env.E2E_DATABASE_URL ?? '';

/**
 * Une requête sur la base jetable, pour remettre un E2E dans son état de
 * départ. Refuse une base dont le nom ne dit pas qu'elle est jetable.
 */
export async function surBaseJetable(sql: string, valeurs: unknown[] = []): Promise<void> {
  const pool = new Pool({ connectionString: BASE_JETABLE });
  try {
    const { rows } = await pool.query<{ nom: string }>('SELECT current_database() AS nom');
    if (!/(test|pixels|e2e|demo|local)/.test(rows[0].nom)) throw new Error(`base « ${rows[0].nom} » non jetable`);
    await pool.query(sql, valeurs);
  } finally {
    await pool.end();
  }
}

/** Le nombre de lignes d'une requête de comptage sur la base jetable. */
export async function compterSurBaseJetable(sql: string, valeurs: unknown[] = []): Promise<number> {
  const pool = new Pool({ connectionString: BASE_JETABLE });
  try {
    const { rows } = await pool.query<{ n: string }>(sql, valeurs);
    return Number(rows[0].n);
  } finally {
    await pool.end();
  }
}

/**
 * Coupe ou rallume le Passage dans la base jetable, puis attend que le cache
 * des interrupteurs du serveur (15 s) l'ait vu. Refuse une base dont le nom
 * ne dit pas qu'elle est jetable, comme le seed.
 */
export async function couperPassage(coupe: boolean, attendre: () => Promise<boolean>): Promise<void> {
  const pool = new Pool({ connectionString: BASE_JETABLE });
  try {
    const { rows } = await pool.query<{ nom: string }>('SELECT current_database() AS nom');
    if (!/(test|pixels|e2e|demo|local)/.test(rows[0].nom)) throw new Error(`base « ${rows[0].nom} » non jetable`);
    await pool.query(
      `INSERT INTO site_config (id, "featuresDisabled", "updatedAt") VALUES ('singleton', $1, now())
       ON CONFLICT (id) DO UPDATE SET "featuresDisabled" = $1, "updatedAt" = now()`,
      [coupe ? ['passage'] : []],
    );
  } finally {
    await pool.end();
  }
  const fin = Date.now() + 30_000;
  while (Date.now() < fin) {
    if (await attendre()) return;
    await new Promise((r) => setTimeout(r, 1_000));
  }
  throw new Error('le serveur n’a pas vu l’interrupteur en 30 s');
}

/**
 * Avance dans la rue jusqu'au premier voisin accueilli à qui laisser un mot,
 * et rend son pseudo. Sous mouvement réduit, chaque pas est un plan fixe :
 * pas d'attente de marche.
 */
export async function avancerJusquAuPremierVoisin(page: import('@playwright/test').Page, exclure: readonly string[] = []): Promise<string> {
  const laisser = page.getByRole('button', { name: /^Laisser un mot à / });
  const avancer = page.getByRole('button', { name: 'Avancer' });
  for (let pas = 0; pas < 60; pas++) {
    if (await laisser.isVisible()) {
      const pseudo = ((await laisser.textContent()) ?? '').replace(/^Laisser un mot à /, '').trim();
      if (Object.hasOwn(VOISINS, pseudo) && !exclure.includes(pseudo)) return pseudo;
    }
    await avancer.click();
    await page.waitForTimeout(250);
  }
  throw new Error('aucun voisin accueilli croisé en 60 pas');
}
