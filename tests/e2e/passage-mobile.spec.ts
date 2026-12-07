/**
 * Le Passage sur pixels réels (spec 014, FR-043 ; quickstart Q12).
 *
 * Mobile 375×812 et ordinateur 1280×800, au jour, au soir et à la nuit
 * (l'heure du navigateur est figée, les minuteries tournent) : aucun
 * défilement horizontal de la page, chaque cible de la scène fait au moins
 * 44 px et est peinte à plusieurs de ses points, jamais au seul centre. En
 * mouvement réduit, la rue passe de plan fixe en plan fixe : aucune animation
 * ne tourne dans la scène, et la caméra ne glisse pas.
 */
import { test, expect, type Page } from '@playwright/test';
import { BUREAU, COMPTE, contexteDe, MOBILE, SECRET } from './passage-aide';

test.skip(!SECRET, 'E2E_NEXTAUTH_SECRET absent : voir tests/e2e/passage-aide.ts');

const HEURES = { jour: 11, soir: 19, nuit: 23 } as const;

/** Les cibles de la scène : boutons et liens visibles, avec leur taille et leurs points peints. */
async function cibles(page: Page) {
  return page.locator('.ps-scene').evaluate((scene) => {
    const out: { nom: string; l: number; h: number; peints: number }[] = [];
    for (const el of Array.from(scene.querySelectorAll('button, a, [role="button"]'))) {
      const r = el.getBoundingClientRect();
      const style = getComputedStyle(el);
      if (r.width === 0 || r.height === 0 || style.visibility === 'hidden') continue;
      if (r.right < 0 || r.left > window.innerWidth || r.bottom < 0 || r.top > window.innerHeight) continue;
      let peints = 0;
      for (const fx of [0.15, 0.5, 0.85]) for (const fy of [0.25, 0.75]) {
        const vu = document.elementFromPoint(r.left + r.width * fx, r.top + r.height * fy);
        if (vu && el.contains(vu)) peints++;
      }
      out.push({ nom: (el.getAttribute('aria-label') ?? el.textContent ?? '').trim().slice(0, 40), l: Math.round(r.width), h: Math.round(r.height), peints });
    }
    return out;
  });
}

for (const [nom, viewport] of [['mobile', MOBILE], ['bureau', BUREAU]] as const) {
  for (const [ciel, heure] of Object.entries(HEURES)) {
    test(`${nom}, ${ciel} : pas de défilement horizontal, cibles de 44 px peintes`, async ({ browser }) => {
      const c = await contexteDe(browser, COMPTE.accueillie, viewport);
      const page = await c.newPage();
      const date = new Date();
      date.setHours(heure, 0, 0, 0);
      await page.clock.setFixedTime(date);
      await page.goto('/passage');
      await expect(page.locator('.ps-scene')).toBeVisible({ timeout: 60_000 });
      await page.waitForTimeout(800);

      expect(await page.evaluate(() => document.documentElement.scrollWidth <= document.documentElement.clientWidth)).toBe(true);
      const liste = await cibles(page);
      expect(liste.length).toBeGreaterThan(2);
      const tropPetites = liste.filter((x) => x.l < 44 || x.h < 44);
      expect(tropPetites, JSON.stringify(tropPetites)).toEqual([]);
      const malPeintes = liste.filter((x) => x.peints < 5);
      expect(malPeintes, JSON.stringify(malPeintes)).toEqual([]);
      await c.close();
    });
  }
}

test('mouvement réduit : aucune animation dans la scène, la caméra ne glisse pas', async ({ browser }) => {
  const c = await contexteDe(browser, COMPTE.accueillie, MOBILE, { reducedMotion: 'reduce' });
  const page = await c.newPage();
  await page.goto('/passage');
  await expect(page.locator('.ps-scene')).toBeVisible({ timeout: 60_000 });
  await page.getByRole('button', { name: 'Avancer' }).click();
  const transform = () => page.locator('.ps-scene [style*="translate3d"]').first().evaluate((el) => (el as HTMLElement).style.transform);
  await page.waitForTimeout(100);
  const tot = await transform();
  await page.waitForTimeout(700);
  expect(await transform()).toBe(tot);
  const animations = await page.evaluate(() =>
    document.getAnimations().filter((a) => {
      const cible = (a.effect as KeyframeEffect | null)?.target as Element | null;
      return cible?.closest?.('.ps-scene') && a.playState === 'running';
    }).length,
  );
  expect(animations).toBe(0);
  await c.close();
});
