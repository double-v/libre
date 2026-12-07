/**
 * Un mot laissé à quelqu'un qui se repose (spec 014, US1-2/3 ; quickstart Q4).
 *
 * Ciboulette avance jusqu'au premier voisin et lui laisse un mot. Le voisin
 * se connecte : sa boîte a le drapeau levé, l'onglet porte son point, le mot
 * est lisible, et il peut répondre. La réponse lève à son tour le repère de
 * Ciboulette. Aucun chiffre dans ce qu'on voit.
 */
import { test, expect } from '@playwright/test';
import { avancerJusquAuPremierVoisin, contexteDe, MOBILE, SECRET, VOISINS } from './passage-aide';

test.skip(!SECRET, 'E2E_NEXTAUTH_SECRET absent : voir tests/e2e/passage-aide.ts');

// Des mots sans chiffre : un numéro serait refusé comme moyen de contact.
const MOTS = ['tilleul', 'glycine', 'lilas', 'jasmin', 'verveine', 'mimosa'];

test('un mot déposé attend son destinataire, qui le lit et répond', async ({ browser }) => {
  test.setTimeout(180_000);
  const fleur = MOTS[Math.floor(Date.now() / 1000) % MOTS.length];
  const mot = `Bonsoir, je passais par là avec un brin de ${fleur}.`;
  const reponse = `Merci pour le ${fleur}, à une prochaine fois au Passage.`;

  const ecrivain = await contexteDe(browser, { id: VOISINS.Ciboulette, pseudo: 'Ciboulette' }, MOBILE, { reducedMotion: 'reduce' });
  const page = await ecrivain.newPage();
  await page.goto('/passage');
  await expect(page.getByRole('heading', { name: 'Le Passage', level: 1 })).toBeVisible({ timeout: 60_000 });
  const pseudo = await avancerJusquAuPremierVoisin(page, ['Ciboulette']);
  await page.getByRole('button', { name: `Laisser un mot à ${pseudo}` }).click();
  const panneau = page.getByRole('dialog');
  await panneau.getByLabel('Ton mot').fill(mot);
  await panneau.getByRole('button', { name: 'Déposer mon mot' }).click();
  await expect(page.getByText('Ton mot l’attendra ici pendant un mois au plus.')).toBeVisible();

  // Le destinataire se connecte.
  const lecteur = await contexteDe(browser, { id: VOISINS[pseudo], pseudo }, MOBILE, { reducedMotion: 'reduce' });
  const page2 = await lecteur.newPage();
  await page2.goto('/passage');
  const onglets = page2.getByRole('navigation', { name: 'Navigation des sections' });
  await expect(onglets.getByLabel('Un mot t’attend au Passage')).toBeVisible({ timeout: 60_000 });
  await page2.getByRole('button', { name: 'Ouvrir ta boîte à mots' }).click();
  const boite = page2.getByRole('dialog');
  // Jamais de nombre dans la boîte : on lit ce qui sépare son titre du bloc
  // suivant. La mention de conservation (« 30 jours ») est hors de la boîte.
  await expect(boite).toContainText('Ta boîte à mots');
  const texteBoite = (await boite.innerText()).split('Ta boîte à mots')[1].split('Ton avatar')[0];
  expect(texteBoite).not.toMatch(/\d/);
  await boite.getByText('Ciboulette t’a laissé un mot.').locator('..').getByRole('button', { name: 'Lire son mot' }).click();
  const panneau2 = page2.getByRole('dialog');
  await expect(panneau2.getByText(mot).last()).toBeVisible();
  await panneau2.getByLabel('Ton mot').fill(reponse);
  await panneau2.getByRole('button', { name: 'Déposer mon mot' }).click();
  await expect(page2.getByText('Ton mot l’attendra ici pendant un mois au plus.')).toBeVisible();

  // Ciboulette a désormais un mot qui l'attend : un booléen, jamais un nombre.
  const nonLus = await (await ecrivain.request.get('/api/chat/unread')).json();
  expect(nonLus.passage).toBe(true);

  await ecrivain.close();
  await lecteur.close();
});
