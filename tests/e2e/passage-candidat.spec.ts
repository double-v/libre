/**
 * Le sas du Passage, côté candidat (spec 014, US3, T047 ; quickstart Q2).
 *
 * Un candidat qui arrive sur Découvrir, la messagerie ou une conversation est
 * renvoyé au Passage avec une phrase, jamais une erreur sèche ; l'API répond
 * 403 `candidat`. Sa barre ne propose que le Passage et son profil, sans
 * délai ni nombre. Un compte qui n'a pas fini le parcours d'accueil y passe
 * d'abord. Mesures sur plusieurs points, jamais le seul centre.
 */
import { test, expect, type Page } from '@playwright/test';
import { BASE_JETABLE, BUREAU, COMPTE, contexteDe, couperPassage, MOBILE, POINTS_PEINTS, SECRET } from './passage-aide';

test.skip(!SECRET, 'E2E_NEXTAUTH_SECRET absent : voir tests/e2e/passage-aide.ts');

const ACCUEIL = 'Bienvenue au Passage.';

/** Vide si la page ne déborde pas ; sinon, le premier élément qui dépasse à droite. */
const DEBORDE = () => {
  const largeur = document.documentElement.clientWidth;
  if (document.documentElement.scrollWidth <= largeur) return '';
  for (const el of Array.from(document.body.querySelectorAll('*'))) {
    const r = el.getBoundingClientRect();
    if (r.right > largeur + 1) return `${el.tagName.toLowerCase()}.${String(el.className).slice(0, 80)} (${Math.round(r.right)} px)`;
  }
  return `scrollWidth ${document.documentElement.scrollWidth} px`;
};

async function accueil(page: Page) {
  const bloc = page.getByRole('region', { name: ACCUEIL });
  await expect(bloc).toBeVisible({ timeout: 60_000 });
  return bloc;
}

for (const [nom, viewport] of [['mobile', MOBILE], ['bureau', BUREAU]] as const) {
  test.describe(`candidate, ${nom}`, () => {
    test('Découvrir mène au Passage, avec l’accueil et sans phrase de refus', async ({ browser }) => {
      const c = await contexteDe(browser, COMPTE.candidate, viewport);
      const page = await c.newPage();
      await page.goto('/discover');
      await expect(page).toHaveURL(/\/passage\?ferme=discover$/);
      const bloc = await accueil(page);
      await expect(bloc.getByRole('status')).toHaveCount(0);
      // Peint en entier : rien ne le recouvre, à aucun de ses six points.
      expect(await bloc.evaluate(eval(POINTS_PEINTS))).toBe(6);
      // Aucun chiffre dans l'accueil : ni délai, ni rang, ni pouces.
      expect(await bloc.innerText()).not.toMatch(/\d/);
      // Pas de défilement horizontal de la page. Attente bornée : en `next dev`,
      // la première visite après une recompilation peint avant que le CSS
      // n'arrive ; un débordement qui dure, lui, échoue en nommant l'élément.
      await expect
        .poll(() => page.evaluate(DEBORDE), { timeout: 5_000 })
        .toBe('');
      await c.close();
    });

    test('la barre ne propose que Le Passage et Profil', async ({ browser }) => {
      const c = await contexteDe(browser, COMPTE.candidate, viewport);
      const page = await c.newPage();
      await page.goto('/passage');
      await accueil(page);
      const barre = page.getByRole('navigation', { name: nom === 'mobile' ? 'Navigation des sections' : 'Navigation principale' });
      await expect(barre.getByRole('link', { name: 'Découvrir' })).toHaveCount(0);
      await expect(barre.getByRole('link', { name: 'Messages' })).toHaveCount(0);
      await expect(barre.getByRole('link', { name: 'Le Passage' })).toBeVisible();
      await expect(barre.getByRole('link', { name: 'Profil' })).toBeVisible();
      // Cibles d'au moins 44 px.
      for (const lien of await barre.getByRole('link', { name: /Le Passage|Profil/ }).all()) {
        expect((await lien.boundingBox())!.height).toBeGreaterThanOrEqual(44);
      }
      await c.close();
    });
  });
}

test('la messagerie et une conversation renvoient avec la phrase de la messagerie', async ({ browser }) => {
  const c = await contexteDe(browser, COMPTE.candidate);
  const page = await c.newPage();
  for (const chemin of ['/messages', '/chat/00000000-0000-4000-8014-0000000000ff']) {
    await page.goto(chemin);
    await expect(page).toHaveURL(/\/passage\?ferme=(messages|chat)$/);
    const bloc = await accueil(page);
    await expect(bloc.getByRole('status')).toHaveText(/^La messagerie s’ouvre après ton accueil par l’équipe\./);
  }
  await c.close();
});

test('l’API refuse Découvrir au candidat avec le motif `candidat`', async ({ browser }) => {
  const c = await contexteDe(browser, COMPTE.candidate);
  const res = await c.request.get('/api/discover');
  expect(res.status()).toBe(403);
  expect(await res.json()).toEqual({ error: 'candidat' });
  await c.close();
});

test('un compte en parcours d’accueil passe d’abord par /bienvenue', async ({ browser }) => {
  const c = await contexteDe(browser, COMPTE.enParcours);
  const page = await c.newPage();
  await page.goto('/discover');
  await expect(page).toHaveURL(/\/bienvenue$/, { timeout: 60_000 });
  await c.close();
});

test('un compte accueilli n’a ni l’accueil ni la barre réduite', async ({ browser }) => {
  const c = await contexteDe(browser, COMPTE.accueillie, BUREAU);
  const page = await c.newPage();
  await page.goto('/passage');
  await expect(page.getByRole('heading', { name: 'Le Passage', level: 1 })).toBeVisible({ timeout: 60_000 });
  await expect(page.getByRole('region', { name: ACCUEIL })).toHaveCount(0);
  const barre = page.getByRole('navigation', { name: 'Navigation principale' });
  await expect(barre.getByRole('link', { name: 'Découvrir' })).toBeVisible();
  await expect(barre.getByRole('link', { name: 'Messages' })).toBeVisible();
  await c.close();
});

test('les anciens liens de La Place mènent au Passage, et l’onglet s’appelle Le Passage (Q11)', async ({ browser }) => {
  const c = await contexteDe(browser, COMPTE.accueillie);
  const page = await c.newPage();
  await page.goto('/square');
  await expect(page).toHaveURL(/\/passage$/);
  const barre = page.getByRole('navigation', { name: 'Navigation des sections' });
  await expect(barre.getByRole('link', { name: 'Le Passage' })).toHaveAttribute('aria-current', 'page', { timeout: 60_000 });
  await expect(page.getByText('La Place')).toHaveCount(0);
  await c.close();
});

test.describe('Passage coupé (US7-2, T070)', () => {
  test.skip(!BASE_JETABLE, 'E2E_DATABASE_URL absent : ce test coupe le Passage dans la base jetable');

  test('le candidat lit que son inscription tient, et va vers son profil', async ({ browser }) => {
    // Deux caches de 15 s à traverser, à la coupure puis au rallumage.
    test.setTimeout(120_000);
    const c = await contexteDe(browser, COMPTE.candidate);
    // Les routes API et le proxy ont chacun leur cache des interrupteurs : on
    // attend que les deux aient vu le changement.
    const coupe = async () => {
      const api = (await c.request.get('/api/passage')).status() === 403;
      const page = await c.request.get('/passage', { maxRedirects: 0 });
      return api && (page.headers()['location'] ?? '').includes('/en-pause');
    };
    const ouvert = async () => {
      const api = (await c.request.get('/api/passage')).status() === 200;
      const page = await c.request.get('/passage', { maxRedirects: 0 });
      return api && page.status() === 200;
    };
    await couperPassage(true, coupe);
    try {
      const page = await c.newPage();
      await page.goto('/discover');
      await expect(page).toHaveURL(/\/en-pause\?f=passage$/);
      await expect(page.getByText(/^Le Passage est en pause pour le moment\. Ton inscription est bien enregistrée/)).toBeVisible({ timeout: 30_000 });
      await expect(page.getByRole('link', { name: 'Remplir mon profil' })).toHaveAttribute('href', '/profile');
      await expect(page.getByRole('link', { name: 'Retour à Découvrir' })).toHaveCount(0);
      // La barre du candidat garde son profil, sans Le Passage coupé.
      const barre = page.getByRole('navigation', { name: 'Navigation des sections' });
      await expect(barre.getByRole('link', { name: 'Profil' })).toBeVisible();
      await expect(barre.getByRole('link', { name: 'Le Passage' })).toHaveCount(0);
    } finally {
      await couperPassage(false, ouvert);
      await c.close();
    }
  });
});
