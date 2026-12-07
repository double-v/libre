// @vitest-environment node
/**
 * Réglages du Passage (spec 014, R9) : seuil du pouce et quota de
 * cooptation, lus sur `SiteConfig` avec un cache de 15 s, repli sur 5 et 3.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';

const findUnique = vi.fn();
vi.mock('@/lib/db', () => ({ __esModule: true, getDb: () => ({ siteConfig: { findUnique } }) }));

const { lireReglagesPassage, invaliderReglagesPassage, REGLAGES_DEFAUT, BORNES_REGLAGES } = await import('@/lib/passage/reglages');

beforeEach(() => {
  findUnique.mockReset();
  invaliderReglagesPassage();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});
afterEach(() => vi.useRealTimers());

describe('réglages du Passage', () => {
  it('défauts : 5 messages, 3 cooptations', () => {
    expect(REGLAGES_DEFAUT).toEqual({ seuilPouce: 5, quotaCooptation: 3 });
    expect(BORNES_REGLAGES).toEqual({ seuilPouce: [1, 50], quotaCooptation: [0, 20] });
  });

  it('lit les deux colonnes camelCase du singleton, et seulement elles', async () => {
    findUnique.mockResolvedValue({ passageSeuilPouce: 8, passageQuotaCooptation: 1 });
    expect(await lireReglagesPassage()).toEqual({ seuilPouce: 8, quotaCooptation: 1 });
    expect(findUnique).toHaveBeenCalledWith({
      where: { id: 'singleton' },
      select: { passageSeuilPouce: true, passageQuotaCooptation: true },
    });
  });

  it('un quota de 0 est une valeur, pas une absence', async () => {
    findUnique.mockResolvedValue({ passageSeuilPouce: 5, passageQuotaCooptation: 0 });
    expect((await lireReglagesPassage()).quotaCooptation).toBe(0);
  });

  it('sans ligne : les défauts', async () => {
    findUnique.mockResolvedValue(null);
    expect(await lireReglagesPassage()).toEqual(REGLAGES_DEFAUT);
  });

  it('panne de lecture : les défauts, sans mise en cache', async () => {
    findUnique.mockRejectedValueOnce(new Error('panne'));
    expect(await lireReglagesPassage()).toEqual(REGLAGES_DEFAUT);
    findUnique.mockResolvedValue({ passageSeuilPouce: 9, passageQuotaCooptation: 2 });
    expect(await lireReglagesPassage()).toEqual({ seuilPouce: 9, quotaCooptation: 2 });
  });

  it('une valeur hors bornes est ramenée dans les bornes', async () => {
    findUnique.mockResolvedValue({ passageSeuilPouce: 0, passageQuotaCooptation: 99 });
    expect(await lireReglagesPassage()).toEqual({ seuilPouce: 1, quotaCooptation: 20 });
    invaliderReglagesPassage();
    findUnique.mockResolvedValue({ passageSeuilPouce: 500, passageQuotaCooptation: -3 });
    expect(await lireReglagesPassage()).toEqual({ seuilPouce: 50, quotaCooptation: 0 });
  });

  it('cache de 15 s, remis à zéro par une écriture', async () => {
    vi.useFakeTimers();
    findUnique.mockResolvedValue({ passageSeuilPouce: 6, passageQuotaCooptation: 3 });
    await lireReglagesPassage();
    findUnique.mockResolvedValue({ passageSeuilPouce: 7, passageQuotaCooptation: 3 });
    expect((await lireReglagesPassage()).seuilPouce).toBe(6);
    vi.advanceTimersByTime(15_001);
    expect((await lireReglagesPassage()).seuilPouce).toBe(7);
    findUnique.mockResolvedValue({ passageSeuilPouce: 4, passageQuotaCooptation: 3 });
    invaliderReglagesPassage();
    expect((await lireReglagesPassage()).seuilPouce).toBe(4);
    expect(findUnique).toHaveBeenCalledTimes(3);
  });
});
