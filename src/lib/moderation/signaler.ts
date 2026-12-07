import { getDb } from '@/lib/db';
import { enregistrerSignal } from '@/lib/fraude/signaux';
import { rencontreEntre } from '@/lib/passage/rencontres';

const JOUR = 24 * 60 * 60 * 1000;

/** Ancienneté qui suffit, seule, à rendre un signalement crédible (même seuil que `verifierBlocages`). */
export const ANCIENNETE_SIGNALEUR_JOURS = 7;

/**
 * Le signaleur peut-il faire peser son signalement sur la fiabilité d'autrui ?
 *
 * Un signal fort suffit à rendre un compte « douteux » et à l'inviter au
 * selfie. Sans condition, un compte jetable créé à la minute pouvait viser
 * n'importe quel membre dont il voyait l'identifiant au Passage. Il faut donc :
 * - soit un membre accueilli et ancien, qui ne se fabrique pas en une minute ;
 * - soit un lien **voulu par la cible** : une rencontre où elle a écrit, ou un
 *   match (like réciproque). Une rencontre ouverte par le seul signaleur ne
 *   compte pas : n'importe qui peut écrire un mot à n'importe qui.
 *
 * Le blocage efface le match : un jeune compte qui bloque avant de signaler
 * perd ce lien. Son signalement reste dans la file, lu par un humain.
 */
export async function signaleurCredible(reporterId: string, reportedId: string, now = new Date()): Promise<boolean> {
  // Dans l'ordre du cas le plus courant ; on s'arrête au premier lien trouvé.
  const db = getDb();
  const signaleur = await db.user.findUnique({ where: { id: reporterId }, select: { accueilAt: true, createdAt: true } });
  if (!signaleur) return false;
  if (signaleur.accueilAt && signaleur.createdAt.getTime() <= now.getTime() - ANCIENNETE_SIGNALEUR_JOURS * JOUR) return true;
  const rencontre = await rencontreEntre(reporterId, reportedId);
  if (rencontre && (rencontre.userA === reportedId ? rencontre.aEcritA : rencontre.aEcritB)) return true;
  const match = await db.match.findFirst({
    where: { OR: [{ userA: reporterId, userB: reportedId }, { userA: reportedId, userB: reporterId }] },
    select: { id: true },
  });
  return match !== null;
}

const TYPE_PAR_MOTIF = { fake: 'signalement_faux', minor: 'signalement_mineur' } as const;

/**
 * Les signaux de fiabilité qu'un signalement verse sur la personne signalée,
 * quelle que soit sa porte d'entrée (profil, Passage) : un même motif doit
 * peser pareil d'où qu'il vienne.
 *
 * - « Faux profil » alimente la file « Profils à vérifier » (spec 006).
 * - « Semble mineur » (#437) passe en tête de la même file. Pas de retrait
 *   automatique : il serait détournable pour masquer un adulte. L'admin
 *   décide, et « Demander une vérification » met le compte en retrait.
 *
 * Un signal par paire (signaleur, signalé) et par motif : signaler trois fois
 * la même personne ne pèse pas trois fois. Sans signaleur crédible
 * (`signaleurCredible`), aucun signal : le signalement reste dans la file
 * des modérateurs, qui le lisent. Best-effort : jamais bloquant pour qui
 * signale.
 */
export async function signauxDuSignalement(reason: string, reportedId: string, reporterId: string, now = new Date()): Promise<void> {
  if (reason !== 'fake' && reason !== 'minor') return;
  try {
    if (!(await signaleurCredible(reporterId, reportedId, now))) return;
  } catch (err) {
    console.warn('fraude.signalement.failed', { message: (err as Error)?.message?.slice(0, 80) });
    return;
  }
  await enregistrerSignal({ userId: reportedId, type: TYPE_PAR_MOTIF[reason], force: 'fort', cle: `par:${reporterId}` });
}
