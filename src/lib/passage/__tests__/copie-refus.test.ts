/**
 * La phrase d'un refus dit ce qui s'est passé (revue métier V11). Un refus
 * attendu du serveur ne retombe jamais sur « Vérifie ta connexion », qui
 * ferait réessayer sans fin une personne qui ne peut rien y changer.
 */
import { describe, it, expect } from 'vitest';
import { phraseDuRefus } from '../copie';
import { COPY_EN_PAUSE } from '@/lib/features';

const PAR_DEFAUT = phraseDuRefus(null);

describe('phraseDuRefus', () => {
  it('membre en retrait : une invitation à se faire vérifier, sans soupçon', () => {
    const phrase = phraseDuRefus({ code: 'verification_requise', statut: 403 });
    expect(phrase).not.toBe(PAR_DEFAUT);
    expect(phrase).toMatch(/vérifier ton profil/);
    expect(phrase).not.toMatch(/suspect|soupçon|signal/i);
  });

  it('Passage coupé pendant la visite : la copie « en pause », jamais « désactivé »', () => {
    expect(phraseDuRefus({ code: 'feature_disabled', statut: 403 })).toBe(COPY_EN_PAUSE.membre);
  });

  it('mots sans réponse : une phrase qui dit d’attendre, sans chiffre', () => {
    const phrase = phraseDuRefus({ code: 'message_refuse', motif: 'attente', statut: 409 });
    expect(phrase).toBe('Attends sa réponse avant de lui écrire à nouveau.');
    expect(phrase).not.toMatch(/\d/);
  });

  it('un code inconnu garde la phrase générale', () => {
    expect(phraseDuRefus({ code: 'inconnu', statut: 400 })).toBe(PAR_DEFAUT);
  });
});
