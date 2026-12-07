/**
 * Le pouce (spec 014, US5 ; quickstart Q5).
 *
 * La rencontre semée entre Accueillie et Romarin a cinq mots, dont au moins
 * un de chaque côté : le geste apparaît. Il se donne une seule fois, la
 * réponse reste muette, et rien n'en paraît chez Romarin.
 */
import { test, expect } from '@playwright/test';
import { BASE, BASE_JETABLE, COMPTE, compterSurBaseJetable, contexteDe, MOBILE, RENCONTRE_POUCE, SECRET, surBaseJetable } from './passage-aide';

test.skip(!SECRET || !BASE_JETABLE, 'E2E_NEXTAUTH_SECRET ou E2E_DATABASE_URL absent : voir tests/e2e/passage-aide.ts');

test.beforeAll(async () => {
  // L'état de départ : aucun pouce, le dernier mot de Romarin pas encore lu.
  await surBaseJetable('DELETE FROM passage_pouces WHERE rencontre_id = $1', [RENCONTRE_POUCE]);
  await surBaseJetable('UPDATE passage_rencontres SET lu_par_a = NULL WHERE id = $1', [RENCONTRE_POUCE]);
});

test('le pouce apparaît au seuil, se donne une fois, et reste muet chez le receveur', async ({ browser }) => {
  test.setTimeout(120_000);
  const c = await contexteDe(browser, COMPTE.accueillie, MOBILE, { reducedMotion: 'reduce' });
  const page = await c.newPage();
  await page.goto('/passage');
  await page.getByRole('button', { name: 'Ouvrir ta boîte à mots' }).click({ timeout: 60_000 });
  await page.getByRole('dialog').getByText('Romarin t’a laissé un mot.').locator('..').getByRole('button', { name: 'Lire son mot' }).click();
  const panneau = page.getByRole('dialog');
  await expect(panneau.getByText('Alors on se recroisera, avec plaisir.')).toBeVisible();

  const geste = panneau.getByRole('button', { name: 'Cette rencontre m’a fait du bien' });
  await geste.click();
  await expect(panneau.getByRole('status')).toHaveText('C’est noté, merci. Ce geste reste entre toi et l’équipe.');
  await expect(geste).toHaveCount(0);
  await expect(panneau).not.toContainText(/\d+\s*pouce/i);

  // Une seule fois : la relecture ne le propose plus, et un second envoi est refusé.
  const lu = await (await c.request.get(`/api/passage/rencontres/${RENCONTRE_POUCE}`)).json();
  expect(lu).toMatchObject({ pouceDonne: true, peutDonnerPouce: false });
  const second = await c.request.post('/api/passage/pouces', { data: { rencontreId: RENCONTRE_POUCE }, headers: { origin: BASE } });
  expect(second.status()).toBe(409);
  expect(await compterSurBaseJetable('SELECT count(*) AS n FROM passage_pouces WHERE rencontre_id = $1', [RENCONTRE_POUCE])).toBe(1);

  // Chez Romarin : rien. Ni le pouce reçu, ni son auteur, ni un nombre.
  const r = await contexteDe(browser, COMPTE.romarin, MOBILE);
  const vu = await (await r.request.get(`/api/passage/rencontres/${RENCONTRE_POUCE}`)).json();
  expect(Object.keys(vu).sort()).toEqual(['messages', 'peutDonnerPouce', 'pouceDonne']);
  expect(vu.pouceDonne).toBe(false);
  const entree = await (await r.request.get('/api/passage')).text();
  expect(entree).not.toMatch(/pouces?Recus|poucesDonnes|cooptation/);

  await c.close();
  await r.close();
});
