// @vitest-environment node
import { describe, it, expect, vi, beforeEach } from 'vitest';

const findMany = vi.fn();
vi.mock('@/lib/db', () => ({ __esModule: true, getDb: () => ({ bannedWord: { findMany } }) }));

const { checkContent, invalidateBannedWordsCache } = await import('@/lib/moderation/mots-bannis');

beforeEach(() => {
  invalidateBannedWordsCache();
  findMany.mockResolvedValue([
    { word: 'Arnaque', severity: 'block' },
    { word: 'zut', severity: 'censor' },
  ]);
});

describe('mots bannis (déplacés hors de La Place, spec 014 T028)', () => {
  it('refuse un mot bloquant, sans tenir compte de la casse', async () => {
    const r = await checkContent('Quelle ARNAQUE');
    expect(r.allowed).toBe(false);
    expect(r.blockedWord).toBe('arnaque');
  });

  it('censure un mot censuré et laisse passer le reste', async () => {
    await expect(checkContent('zut alors')).resolves.toEqual({ allowed: true, censored: '*** alors' });
  });

  it('l’ancien chemin de La Place ré-exporte la même fonction', async () => {
    const ancien = await import('@/lib/square/moderation');
    expect(ancien.checkContent).toBe(checkContent);
  });
});
