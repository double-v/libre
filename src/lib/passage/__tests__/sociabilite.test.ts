// @vitest-environment node
/**
 * Indice de sociabilité (spec 014, US5, FR-038, T059) : trois niveaux de mots,
 * dérivés des agrégats du Passage, jamais stockés, lus par l'admin seul. Une
 * aide à la lecture de la fiche, pas un jugement : les bornes sont éprouvées
 * des deux côtés, et les pouces non comptés en cooptation pèsent autant.
 */
import { describe, it, expect } from 'vitest';
import { sociabilite, signauxDuPassage } from '../sociabilite';

const a = (rencontres: number, recus: [number, number] = [0, 0], poucesDonnes = 0) => ({
  rencontres,
  poucesRecus: { cooptation: recus[0], verifies: 0, autres: recus[1] },
  poucesDonnes,
});

describe('sociabilite', () => {
  it('rien encore : discret', () => {
    expect(sociabilite(a(0))).toBe('discret');
    expect(sociabilite(a(1))).toBe('discret');
  });

  it('deux rencontres, ou un pouce reçu, ou un pouce donné : régulier', () => {
    expect(sociabilite(a(2))).toBe('regulier');
    expect(sociabilite(a(1, [0, 1]))).toBe('regulier');
    expect(sociabilite(a(1, [1, 0]))).toBe('regulier');
    expect(sociabilite(a(0, [0, 0], 1))).toBe('regulier');
  });

  it('trois rencontres et trois pouces reçus, cooptation ou non : chaleureux', () => {
    expect(sociabilite(a(3, [1, 2]))).toBe('chaleureux');
    expect(sociabilite(a(3, [0, 3]))).toBe('chaleureux');
  });

  it('juste sous les bornes de « chaleureux » : régulier', () => {
    expect(sociabilite(a(2, [3, 0]))).toBe('regulier');
    expect(sociabilite(a(5, [1, 1]))).toBe('regulier');
  });

  it('« vérifiés » est une mise en valeur, pas une troisième part : il ne compte pas en plus', () => {
    expect(sociabilite({ rencontres: 3, poucesRecus: { cooptation: 1, verifies: 5, autres: 1 }, poucesDonnes: 0 })).toBe('regulier');
  });
});

describe('signauxDuPassage', () => {
  it('ne garde que les types du Passage, sans doublon, dans un ordre stable', () => {
    expect(signauxDuPassage(['contact_bio', 'pouces_anneau', 'pouce_empreinte', 'pouces_anneau'])).toEqual(['pouce_empreinte', 'pouces_anneau']);
    expect(signauxDuPassage(['contact_bio'])).toEqual([]);
  });
});
