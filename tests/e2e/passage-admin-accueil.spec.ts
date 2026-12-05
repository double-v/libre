/**
 * L'accueil d'un candidat par l'équipe (spec 014, US3-4/5/6 ; quickstart Q6).
 *
 * Arrivante est candidate, sans aucun pouce. L'équipe la voit dans la file
 * des candidats et l'accueille : Découvrir lui répond, l'accueil est
 * journalisé avec son auteur, et un second geste ne fait rien de plus. Le
 * push (« Libre s'ouvre à toi. ») ne part pas en local, faute de clé VAPID :
 * il se vérifie en prévisualisation.
 */
import { test, expect } from '@playwright/test';
import { BASE, BASE_JETABLE, BUREAU, COMPTE, compterSurBaseJetable, contexteDe, SECRET, surBaseJetable } from './passage-aide';

test.skip(!SECRET || !BASE_JETABLE, 'E2E_NEXTAUTH_SECRET ou E2E_DATABASE_URL absent : voir tests/e2e/passage-aide.ts');

test.beforeAll(async () => {
  await surBaseJetable('UPDATE users SET accueil_at = NULL, accueil_par = NULL WHERE id = $1', [COMPTE.arrivante.id]);
  await surBaseJetable(`DELETE FROM moderation_logs WHERE "targetUserId" = $1 AND action = 'ACCUEIL'`, [COMPTE.arrivante.id]);
});

test('l’équipe accueille une candidate sans pouce, et le reste de Libre s’ouvre', async ({ browser }) => {
  test.setTimeout(120_000);
  const candidate = await contexteDe(browser, COMPTE.arrivante);
  const avant = await candidate.request.get('/api/discover');
  expect(avant.status()).toBe(403);
  expect(await avant.json()).toEqual({ error: 'candidat' });

  const admin = await contexteDe(browser, COMPTE.equipe, BUREAU);
  const page = await admin.newPage();
  await page.goto('/admin/membres?filtre=candidats');
  const geste = page.getByRole('button', { name: 'Accueillir Arrivante' });
  await expect(geste).toBeVisible({ timeout: 60_000 });
  await geste.click();
  await expect(geste).toHaveCount(0, { timeout: 15_000 });

  const apres = await candidate.request.get('/api/discover');
  expect(apres.status()).toBe(200);

  // Journalisé une fois, avec son auteur ; un second geste ne change rien.
  // L'en-tête `Origin` : la garde des écritures refuse une requête qui ne vient pas du site.
  const second = await admin.request.post(`/api/admin/membres/${COMPTE.arrivante.id}/accueil`, { data: {}, headers: { origin: BASE } });
  expect(await second.json()).toMatchObject({ deja: true });
  expect(await compterSurBaseJetable(`SELECT count(*) AS n FROM moderation_logs WHERE "targetUserId" = $1 AND action = 'ACCUEIL'`, [COMPTE.arrivante.id])).toBe(1);
  expect(await compterSurBaseJetable('SELECT count(*) AS n FROM users WHERE id = $1 AND accueil_par = $2', [COMPTE.arrivante.id, COMPTE.equipe.id])).toBe(1);

  await candidate.close();
  await admin.close();
});
