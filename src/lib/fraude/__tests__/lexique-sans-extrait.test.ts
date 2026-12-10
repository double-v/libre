import { describe, it, expect, vi, beforeEach } from 'vitest';

const { enregistrerSignal } = vi.hoisted(() => ({ enregistrerSignal: vi.fn() }));
vi.mock('../signaux', () => ({ __esModule: true, enregistrerSignal }));

import { signalerLexique } from '../lexique';

/**
 * Mot du Passage (spec 014, V9) : la mention promet que les mots sont gardés
 * 30 jours et lus par l'équipe seulement sur signalement. Un extrait de 200
 * caractères dans le signal, lisible dans la fiche admin pendant un an, ferait
 * mentir cette promesse : pour ces textes, le signal garde le terme, pas le texte.
 */
describe('signalerLexique, sans extrait', () => {
  beforeEach(() => {
    enregistrerSignal.mockReset();
    enregistrerSignal.mockResolvedValue(true);
  });

  it('garde le signal et le terme, sans copier le texte', async () => {
    await signalerLexique('u1', 'Je te propose un paiement par coupon PCS demain', { sansExtrait: true });
    expect(enregistrerSignal).toHaveBeenCalledTimes(2);
    for (const [signal] of enregistrerSignal.mock.calls) {
      expect(signal).toMatchObject({ userId: 'u1', type: 'lexique_arnaque', force: 'fort' });
      expect(signal.cle).toMatch(/^(coupon|pcs)$/);
      expect(signal).not.toHaveProperty('extrait');
      expect(JSON.stringify(signal)).not.toContain('paiement');
    }
  });

  it('ne transmet pas l’option à `enregistrerSignal`', async () => {
    await signalerLexique('u1', 'coupon', { sansExtrait: true, inviter: true });
    expect(enregistrerSignal.mock.calls[0][1]).toEqual({ inviter: true });
  });

  it('par défaut, l’extrait reste (bio, pseudo)', async () => {
    await signalerLexique('u1', 'paiement par coupon');
    expect(enregistrerSignal.mock.calls[0][0].extrait).toContain('coupon');
  });
});

describe('signalerLexique, messageries nommées', () => {
  beforeEach(() => {
    enregistrerSignal.mockReset();
    enregistrerSignal.mockResolvedValue(true);
  });

  it('un seul signal faible par compte, même pour deux messageries, sans extrait pour un mot du Passage', async () => {
    await signalerLexique('u1', 'mon snap ou mon insta, comme tu veux', { sansExtrait: true });
    expect(enregistrerSignal).toHaveBeenCalledTimes(1);
    const [signal] = enregistrerSignal.mock.calls[0];
    expect(signal).toEqual({ userId: 'u1', type: 'messagerie_nommee', force: 'faible', cle: 'messagerie' });
  });

  it('dans une bio, l’extrait reste pour le modérateur', async () => {
    await signalerLexique('u1', 'pas de snap, désolé');
    expect(enregistrerSignal.mock.calls[0][0]).toMatchObject({ type: 'messagerie_nommee', force: 'faible' });
    expect(enregistrerSignal.mock.calls[0][0].extrait).toContain('snap');
  });
});
