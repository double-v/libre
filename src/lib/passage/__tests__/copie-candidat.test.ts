/**
 * La copie de l'accueil du candidat (spec 014, US3-2, US3-3) : des phrases
 * complètes, sans délai, sans rang, sans nombre, sans accord de genre, et la
 * valeur de l'URL jamais recopiée.
 */
import { describe, it, expect } from 'vitest';
import { ACCUEIL_CANDIDAT, phraseSectionFermee } from '../copie';
import { COPY_EN_PAUSE } from '@/lib/features';

const SECTIONS = ['messages', 'chat', 'matches', 'crossings', 'inconnue'];
// La page « en pause » d'un candidat aussi (FR-039, revue V20) : aucun délai d'accueil.
const toutes = [ACCUEIL_CANDIDAT.titre, ACCUEIL_CANDIDAT.texte, COPY_EN_PAUSE.candidat, ...SECTIONS.map((s) => phraseSectionFermee(s) ?? '')];

describe('copie du candidat', () => {
  it('aucun chiffre, aucun délai, aucun rang', () => {
    for (const phrase of toutes) {
      expect(phrase).not.toMatch(/\d/);
      expect(phrase).not.toMatch(/\b(jours?|heures?|semaines?|bientôt|rang|position|pouces?)\b/i);
    }
  });

  it('sans accord de genre ni point médian, et jamais « IRL »', () => {
    for (const phrase of toutes) {
      expect(phrase).not.toMatch(/accueilli|·|\(e\)|IRL/i);
    }
  });

  it('jamais de deux-points seul en début de ligne : espace insécable avant « : »', () => {
    for (const phrase of toutes) expect(phrase).not.toMatch(/ :/);
  });

  it('des phrases complètes, qui finissent par un point', () => {
    for (const phrase of toutes) expect(phrase.trim()).toMatch(/\.$/);
  });

  it('une conversation et les matches parlent de la messagerie', () => {
    expect(phraseSectionFermee('chat')).toBe(phraseSectionFermee('messages'));
    expect(phraseSectionFermee('matches')).toBe(phraseSectionFermee('messages'));
    expect(phraseSectionFermee('messages')).toContain('messagerie');
  });

  it('Découvrir, À proximité, rien ou une absence : pas de phrase (page d’arrivée par défaut)', () => {
    for (const s of ['discover', 'nearby', '', null, undefined]) expect(phraseSectionFermee(s)).toBeNull();
  });

  it('une section inconnue reçoit la phrase générale, jamais sa propre valeur', () => {
    const piege = '<img src=x onerror=alert(1)>';
    const phrase = phraseSectionFermee(piege);
    expect(phrase).toMatch(/^Cette partie de Libre/);
    expect(phrase).not.toContain('img');
    // Un nom hérité du prototype ne trouve rien non plus.
    expect(phraseSectionFermee('constructor')).toMatch(/^Cette partie de Libre/);
    expect(phraseSectionFermee('__proto__')).toMatch(/^Cette partie de Libre/);
  });
});
