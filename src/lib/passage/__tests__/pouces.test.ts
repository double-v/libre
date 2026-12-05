// @vitest-environment node
/**
 * Cooptation par le pouce (spec 014, US5, R9, securite.md P7/P8, T055).
 *
 * Le pouce compte comme cooptation seulement si **toutes** les conditions de
 * R9 sont réunies. Chaque motif de refus est éprouvé seul, toutes les autres
 * conditions étant remplies : un test qui refuserait pour une autre raison ne
 * prouverait rien. Les bornes (14 jours, quota) sont prises des deux côtés.
 * L'empreinte partagée est rapportée même quand un autre motif l'emporte :
 * c'est elle qui lève le signal fort.
 */
import { describe, it, expect } from 'vitest';
import {
  ANCIENNETE_MIN_JOURS,
  evaluerCooptation,
  estAnneau,
  type ContexteCooptation,
} from '../pouces';

const JOUR = 86_400_000;
const MAINTENANT = new Date(Date.UTC(2026, 11, 5, 12));
const ilYa = (jours: number) => new Date(MAINTENANT.getTime() - jours * JOUR);

function ctx(surcharge: {
  donneur?: Partial<ContexteCooptation['donneur']>;
  receveur?: Partial<ContexteCooptation['receveur']>;
} & Partial<Omit<ContexteCooptation, 'donneur' | 'receveur'>> = {}): ContexteCooptation {
  const { donneur, receveur, ...reste } = surcharge;
  return {
    maintenant: MAINTENANT,
    quota: 3,
    cooptationsRecentes: 0,
    ipPartagee: false,
    donneur: { accueilAt: ilYa(60), createdAt: ilYa(90), isBanned: false, retraitAt: null, squareBannedUntil: null, deviceId: 'appareil-donneur', ...donneur },
    receveur: { accueilAt: null, deviceId: 'appareil-receveur', ...receveur },
    ...reste,
  };
}

describe('evaluerCooptation', () => {
  it('toutes les conditions réunies : cooptation, sans motif', () => {
    expect(evaluerCooptation(ctx())).toEqual({ cooptation: true, motif: null, empreinte: false });
  });

  it('receveur déjà accueilli : receveur_accueilli', () => {
    expect(evaluerCooptation(ctx({ receveur: { accueilAt: ilYa(1) } }))).toMatchObject({ cooptation: false, motif: 'receveur_accueilli' });
  });

  describe('donneur_non_eligible', () => {
    it.each([
      ['candidat', { accueilAt: null }],
      ['compte de 13 jours', { createdAt: ilYa(13) }],
      ['compte de 14 jours moins une minute', { createdAt: new Date(ilYa(ANCIENNETE_MIN_JOURS).getTime() + 60_000) }],
      ['banni', { isBanned: true }],
      ['retiré', { retraitAt: ilYa(2) }],
      ['exclu du Passage', { squareBannedUntil: new Date(MAINTENANT.getTime() + JOUR) }],
    ])('%s', (_nom, donneur) => {
      expect(evaluerCooptation(ctx({ donneur }))).toMatchObject({ cooptation: false, motif: 'donneur_non_eligible' });
    });

    it('compte de 14 jours pile : éligible', () => {
      expect(evaluerCooptation(ctx({ donneur: { createdAt: ilYa(ANCIENNETE_MIN_JOURS) } })).cooptation).toBe(true);
    });

    it('exclusion terminée : éligible', () => {
      expect(evaluerCooptation(ctx({ donneur: { squareBannedUntil: ilYa(1) } })).cooptation).toBe(true);
    });
  });

  describe('quota', () => {
    it('2 cooptations sur 3 : la troisième passe', () => {
      expect(evaluerCooptation(ctx({ cooptationsRecentes: 2 })).cooptation).toBe(true);
    });

    it('3 cooptations sur 3 : quota', () => {
      expect(evaluerCooptation(ctx({ cooptationsRecentes: 3 }))).toMatchObject({ cooptation: false, motif: 'quota' });
    });

    it('le quota est réglable : à 5, la quatrième passe ; à 0, aucune', () => {
      expect(evaluerCooptation(ctx({ quota: 5, cooptationsRecentes: 3 })).cooptation).toBe(true);
      expect(evaluerCooptation(ctx({ quota: 0 }))).toMatchObject({ cooptation: false, motif: 'quota' });
    });
  });

  describe('empreinte_partagee', () => {
    it('même appareil', () => {
      expect(evaluerCooptation(ctx({ receveur: { deviceId: 'appareil-donneur' } }))).toEqual({ cooptation: false, motif: 'empreinte_partagee', empreinte: true });
    });

    it('même connexion à l’inscription (ipHash de SignupTrace)', () => {
      expect(evaluerCooptation(ctx({ ipPartagee: true }))).toEqual({ cooptation: false, motif: 'empreinte_partagee', empreinte: true });
    });

    it('deux appareils inconnus ne sont pas « le même appareil »', () => {
      expect(evaluerCooptation(ctx({ donneur: { deviceId: null }, receveur: { deviceId: null } })).cooptation).toBe(true);
      expect(evaluerCooptation(ctx({ donneur: { deviceId: '' }, receveur: { deviceId: '' } })).cooptation).toBe(true);
    });

    it('l’empreinte l’emporte sur le quota : la fraude est nommée', () => {
      expect(evaluerCooptation(ctx({ ipPartagee: true, cooptationsRecentes: 3 }))).toMatchObject({ motif: 'empreinte_partagee', empreinte: true });
    });

    it('rapportée même quand le donneur n’est pas éligible', () => {
      expect(evaluerCooptation(ctx({ ipPartagee: true, donneur: { accueilAt: null } }))).toEqual({ cooptation: false, motif: 'donneur_non_eligible', empreinte: true });
    });

    it('sans objet quand le receveur est déjà accueilli : rien à gagner, pas de signal', () => {
      expect(evaluerCooptation(ctx({ ipPartagee: true, receveur: { accueilAt: ilYa(1) } }))).toEqual({ cooptation: false, motif: 'receveur_accueilli', empreinte: false });
    });
  });
});

describe('estAnneau', () => {
  const A = 'a';
  const B = 'b';

  it('A et B ne reçoivent leurs pouces que l’un de l’autre : anneau', () => {
    expect(estAnneau(A, B, { recusParDonneur: [B], recusParReceveur: [A] })).toBe(true);
    expect(estAnneau(A, B, { recusParDonneur: [B, B], recusParReceveur: [A, A, A] })).toBe(true);
  });

  it('pouce sans retour : pas d’anneau', () => {
    expect(estAnneau(A, B, { recusParDonneur: [], recusParReceveur: [A] })).toBe(false);
  });

  it('l’un des deux a reçu un pouce d’ailleurs : pas d’anneau', () => {
    expect(estAnneau(A, B, { recusParDonneur: [B, 'c'], recusParReceveur: [A] })).toBe(false);
    expect(estAnneau(A, B, { recusParDonneur: [B], recusParReceveur: [A, 'c'] })).toBe(false);
  });

  it('le receveur n’a encore rien reçu : pas d’anneau', () => {
    expect(estAnneau(A, B, { recusParDonneur: [B], recusParReceveur: [] })).toBe(false);
  });
});
