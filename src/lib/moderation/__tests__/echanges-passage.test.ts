/**
 * La copie des échanges du Passage, relue pour la fiche admin (spec 014, US6).
 * Une colonne `Json` peut contenir n'importe quoi : la lecture ne garde que
 * des entrées bien formées, et n'inverse jamais qui a écrit quoi.
 */
import { describe, it, expect } from 'vitest';
import { lireEchangesPassage } from '../echanges-passage';

describe('lireEchangesPassage', () => {
  it('renomme deMoi en deQuiSignale, sans l’inverser, dans l’ordre reçu', () => {
    expect(lireEchangesPassage([
      { deMoi: false, texte: 'Envoie-moi ton numéro.', createdAt: '2026-11-01T00:01:00.000Z' },
      { deMoi: true, texte: 'Non merci.', createdAt: '2026-11-01T00:02:00.000Z' },
    ])).toEqual([
      { deQuiSignale: false, texte: 'Envoie-moi ton numéro.', at: '2026-11-01T00:01:00.000Z' },
      { deQuiSignale: true, texte: 'Non merci.', at: '2026-11-01T00:02:00.000Z' },
    ]);
  });

  it.each([
    ['absente', null],
    ['un objet', { deMoi: true }],
    ['une chaîne', 'texte'],
  ])('copie %s : liste vide', (_nom, json) => {
    expect(lireEchangesPassage(json)).toEqual([]);
  });

  it('ignore les entrées malformées et garde les autres', () => {
    expect(lireEchangesPassage([
      null,
      { deMoi: 'oui', texte: 'a', createdAt: 'x' },
      { deMoi: true, texte: 42, createdAt: 'x' },
      { deMoi: true, texte: 'b' },
      { deMoi: true, texte: 'bon', createdAt: '2026-11-01T00:00:00.000Z', auteurId: 'ignoré' },
    ])).toEqual([{ deQuiSignale: true, texte: 'bon', at: '2026-11-01T00:00:00.000Z' }]);
  });

  it('ne rend jamais plus de 20 échanges, les plus récents', () => {
    const trop = Array.from({ length: 30 }, (_, i) => ({ deMoi: false, texte: `m${i}`, createdAt: 'x' }));
    expect(lireEchangesPassage(trop).map((e) => e.texte)).toEqual(Array.from({ length: 20 }, (_, i) => `m${i + 10}`));
  });
});
