/**
 * Le Passage ne sonde pas le serveur (spec 014, SC-004 ; quickstart Q13).
 *
 * Une visite de 5 minutes sans rien écrire : une fois l'entrée faite, au plus
 * trois appels à l'application (auth Pusher, `croiser` éventuel…), et aucun
 * qui se répète, signe d'un sondage. Le temps est réel : une horloge simulée
 * ne dirait rien de ce que font le réseau et la présence.
 *
 * Ne comptent pas les ressources statiques ni le rechargement à chaud du
 * serveur de dev, qui n'existent pas sous cette forme en production.
 */
import { test, expect, type Request } from '@playwright/test';
import { BASE, COMPTE, contexteDe, MOBILE, SECRET } from './passage-aide';

test.skip(!SECRET, 'E2E_NEXTAUTH_SECRET absent : voir tests/e2e/passage-aide.ts');

// `E2E_VISITE_MS` raccourcit la visite pour un essai ; la mesure Q13 se fait sur 5 minutes.
const VISITE_MS = Number(process.env.E2E_VISITE_MS ?? 5 * 60_000);
const HORS_COMPTE = /^\/(_next\/(static|webpack-hmr)|__nextjs)/;

function appelApplication(req: Request): string | null {
  const url = new URL(req.url());
  if (url.origin !== new URL(BASE).origin || HORS_COMPTE.test(url.pathname)) return null;
  return `${req.method()} ${url.pathname}`;
}

test('5 minutes sans geste : au plus 3 appels, aucun qui se répète', async ({ browser }) => {
  test.setTimeout(VISITE_MS + 120_000);
  const contexte = await contexteDe(browser, COMPTE.accueillie, MOBILE);
  const page = await contexte.newPage();

  const entree: string[] = [];
  const visite: string[] = [];
  let enVisite = false;
  page.on('request', (req) => {
    const appel = appelApplication(req);
    if (appel) (enVisite ? visite : entree).push(appel);
  });

  await page.goto('/passage');
  await expect(page.locator('.ps-scene')).toBeVisible({ timeout: 60_000 });
  await page.waitForLoadState('networkidle');
  enVisite = true;

  await page.waitForTimeout(VISITE_MS);
  enVisite = false;

  // Le relevé sert la PR (T078) : des chemins et des méthodes, jamais de corps.
  console.log(`Q13 entrée : ${entree.length} appels → ${JSON.stringify(entree)} ; visite : ${visite.length} → ${JSON.stringify(visite)}`);

  const repetes = [...new Set(visite)].filter((a) => visite.filter((b) => b === a).length > 1);
  expect(repetes, 'un appel qui revient pendant la visite trahit un sondage').toEqual([]);
  expect(visite.length).toBeLessThanOrEqual(3);
  await contexte.close();
});
