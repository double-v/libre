import { getDb } from '@/lib/db';
import { enregistrerSignal } from '@/lib/fraude/signaux';

/**
 * Le pouce et la cooptation (spec 014, US5, R9, securite.md P7 à P10).
 *
 * Un pouce est toujours enregistré ; il ne **compte** comme cooptation d'un
 * candidat que si toutes les conditions de R9 sont réunies. Le membre ne le
 * sait jamais (P9, P10) : la décision reste en base, lue par l'admin seule.
 * Le pouce n'est jamais une clé : l'accueil reste un geste humain.
 *
 * La décision est pure (`evaluerCooptation`) ; la lecture du contexte et le
 * versement des signaux sont à part, pour que chaque motif se teste seul.
 */

export const ANCIENNETE_MIN_JOURS = 14;
/** Fenêtre glissante du quota de cooptations d'un donneur. */
export const FENETRE_QUOTA_JOURS = 7;

const JOUR = 86_400_000;

export type MotifPouce = 'receveur_accueilli' | 'donneur_non_eligible' | 'quota' | 'empreinte_partagee';

export type ContexteCooptation = {
  maintenant: Date;
  /** Réglage `passageQuotaCooptation`. */
  quota: number;
  /** Cooptations comptées pour ce donneur dans la fenêtre glissante. */
  cooptationsRecentes: number;
  /** Une même empreinte d'IP d'inscription (`SignupTrace`, 7 jours) chez les deux comptes. */
  ipPartagee: boolean;
  donneur: { accueilAt: Date | null; createdAt: Date; isBanned: boolean; retraitAt: Date | null; squareBannedUntil: Date | null; deviceId: string | null };
  receveur: { accueilAt: Date | null; deviceId: string | null };
};

export type Cooptation = {
  cooptation: boolean;
  motif: MotifPouce | null;
  /** Vrai si les deux comptes partagent une empreinte, quel que soit le motif retenu : lève `pouce_empreinte`. */
  empreinte: boolean;
};

function donneurEligible(d: ContexteCooptation['donneur'], maintenant: Date): boolean {
  if (!d.accueilAt || d.isBanned || d.retraitAt) return false;
  if (d.squareBannedUntil && d.squareBannedUntil > maintenant) return false;
  return maintenant.getTime() - d.createdAt.getTime() >= ANCIENNETE_MIN_JOURS * JOUR;
}

/**
 * Ordre des motifs : un receveur déjà accueilli n'a rien à gagner (ni motif
 * de fraude, ni signal) ; puis l'éligibilité du donneur ; puis l'empreinte,
 * avant le quota, pour que la fraude soit nommée plutôt que noyée dans un
 * quota atteint.
 */
export function evaluerCooptation(ctx: ContexteCooptation): Cooptation {
  if (ctx.receveur.accueilAt) return { cooptation: false, motif: 'receveur_accueilli', empreinte: false };
  const memeAppareil = !!ctx.donneur.deviceId && ctx.donneur.deviceId === ctx.receveur.deviceId;
  const empreinte = memeAppareil || ctx.ipPartagee;
  if (!donneurEligible(ctx.donneur, ctx.maintenant)) return { cooptation: false, motif: 'donneur_non_eligible', empreinte };
  if (empreinte) return { cooptation: false, motif: 'empreinte_partagee', empreinte };
  if (ctx.cooptationsRecentes >= ctx.quota) return { cooptation: false, motif: 'quota', empreinte };
  return { cooptation: true, motif: null, empreinte };
}

/**
 * Anneau (R9, indice faible) : le donneur et le receveur se sont donné des
 * pouces, et aucun des deux n'en a reçu d'ailleurs. Chaque liste porte les
 * donneurs des pouces reçus, le pouce en cours compris.
 */
export function estAnneau(donneur: string, receveur: string, recus: { recusParDonneur: string[]; recusParReceveur: string[] }): boolean {
  const { recusParDonneur, recusParReceveur } = recus;
  if (recusParDonneur.length === 0 || recusParReceveur.length === 0) return false;
  return recusParDonneur.every((id) => id === receveur) && recusParReceveur.every((id) => id === donneur);
}

/**
 * Le pouce devient possible (FR-035, P8) : assez de messages, et au moins un
 * de chaque côté. Une seule définition pour la relecture (`peutDonnerPouce`)
 * et pour l'écriture du pouce.
 */
export function seuilAtteint(r: { nbMessages: number; aEcritA: boolean; aEcritB: boolean }, seuil: number): boolean {
  return r.nbMessages >= seuil && r.aEcritA && r.aEcritB;
}

/** Ce qu'il faut savoir des deux comptes pour décider, en quatre lectures sélectives. */
export async function lireContexteCooptation(donneurId: string, receveurId: string, quota: number, maintenant = new Date()): Promise<ContexteCooptation | null> {
  const db = getDb();
  const selectDonneur = { accueilAt: true, createdAt: true, isBanned: true, retraitAt: true, squareBannedUntil: true, deviceId: true } as const;
  const [donneur, receveur, cooptationsRecentes, traces] = await Promise.all([
    db.user.findUnique({ where: { id: donneurId }, select: selectDonneur }),
    db.user.findUnique({ where: { id: receveurId }, select: { accueilAt: true, deviceId: true } }),
    db.passagePouce.count({ where: { donneurId, cooptation: true, createdAt: { gte: new Date(maintenant.getTime() - FENETRE_QUOTA_JOURS * JOUR) } } }),
    db.signupTrace.findMany({ where: { userId: { in: [donneurId, receveurId] } }, select: { userId: true, ipHash: true } }),
  ]);
  if (!donneur || !receveur) return null;
  const ipsDonneur = new Set(traces.filter((t) => t.userId === donneurId).map((t) => t.ipHash));
  const ipPartagee = traces.some((t) => t.userId === receveurId && ipsDonneur.has(t.ipHash));
  return { maintenant, quota, cooptationsRecentes, ipPartagee, donneur, receveur };
}

/**
 * Signaux de fiabilité d'un pouce, après la réponse (best-effort, aucun
 * effet sur le statut). `pouce_empreinte` (fort) va au receveur, que la
 * cooptation aurait servi ; `pouces_anneau` (faible, contexte) aux deux.
 */
export async function verserSignauxPouce(donneurId: string, receveurId: string, empreinte: boolean): Promise<void> {
  if (empreinte) {
    await enregistrerSignal({ userId: receveurId, type: 'pouce_empreinte', force: 'fort', autreUserId: donneurId });
  }
  const recus = await getDb().passagePouce.findMany({
    where: { receveurId: { in: [donneurId, receveurId] } },
    select: { donneurId: true, receveurId: true },
  });
  const recusParDonneur = recus.filter((p) => p.receveurId === donneurId).map((p) => p.donneurId);
  const recusParReceveur = recus.filter((p) => p.receveurId === receveurId).map((p) => p.donneurId);
  if (estAnneau(donneurId, receveurId, { recusParDonneur, recusParReceveur })) {
    await enregistrerSignal({ userId: donneurId, type: 'pouces_anneau', force: 'faible', autreUserId: receveurId });
    await enregistrerSignal({ userId: receveurId, type: 'pouces_anneau', force: 'faible', autreUserId: donneurId });
  }
}
