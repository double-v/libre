/** Squelette, à implémenter (T056). */
export const ANCIENNETE_MIN_JOURS = 14;

export type MotifPouce = 'receveur_accueilli' | 'donneur_non_eligible' | 'quota' | 'empreinte_partagee';

export type ContexteCooptation = {
  maintenant: Date;
  quota: number;
  cooptationsRecentes: number;
  ipPartagee: boolean;
  donneur: { accueilAt: Date | null; createdAt: Date; isBanned: boolean; retraitAt: Date | null; squareBannedUntil: Date | null; deviceId: string | null };
  receveur: { accueilAt: Date | null; deviceId: string | null };
};

export function evaluerCooptation(ctx: ContexteCooptation): { cooptation: boolean; motif: MotifPouce | null; empreinte: boolean } {
  void ctx;
  return { cooptation: true, motif: null, empreinte: false };
}

export function estAnneau(donneur: string, receveur: string, recus: { recusParDonneur: string[]; recusParReceveur: string[] }): boolean {
  void donneur; void receveur; void recus;
  return false;
}
