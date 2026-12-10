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
 * - soit un membre accueilli, inscrit depuis au moins 7 jours : il ne se
 *   fabrique pas en une minute, et l'accueil reste un geste de l'équipe.
 *   L'ancienneté se compte depuis l'inscription, pas depuis l'accueil : la
 *   migration du Passage a daté l'accueil des anciens membres du jour du
 *   déploiement ;
 * - soit un lien **voulu par la cible** : une rencontre où elle a écrit le
 *   premier mot, ou un match (like réciproque). Une rencontre ouverte par le
 *   signaleur ne compte pas, même si la cible a répondu poliment : n'importe
 *   qui peut écrire à n'importe qui, et une réponse ne se refuse pas à un
 *   compte jetable. Au-delà de 30 jours, les mots sont purgés : on lit le
 *   plus ancien qui reste.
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
  if (rencontre && (rencontre.userA === reportedId ? rencontre.aEcritA : rencontre.aEcritB)) {
    const premier = await db.passageMessage.findFirst({
      where: { rencontreId: rencontre.id },
      orderBy: { createdAt: 'asc' },
      select: { auteurId: true },
    });
    if (premier?.auteurId === reportedId) return true;
  }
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
 * Un signal par paire (signaleur, signalé), par motif et par jour : signaler
 * trois fois la même personne le même jour ne pèse pas trois fois, mais un
 * signalement fait après une décision du modérateur compte de nouveau.
 *
 * Sans signaleur crédible (`signaleurCredible`) :
 * - « faux profil » ne lève rien : le signalement reste dans la file des
 *   modérateurs, qui le lisent ;
 * - « semble mineur » lève un signal **faible** : le doute sur l'âge passe
 *   en tête de la file et se lit dans la fiche, mais sans invitation
 *   automatique au selfie, qu'un compte jetable pourrait sinon déclencher.
 *
 * Best-effort : jamais bloquant pour qui signale.
 */
export async function signauxDuSignalement(reason: string, reportedId: string, reporterId: string, now = new Date()): Promise<void> {
  if (reason !== 'fake' && reason !== 'minor') return;
  let credible = false;
  try {
    credible = await signaleurCredible(reporterId, reportedId, now);
  } catch (err) {
    console.warn('fraude.signalement.failed', { message: (err as Error)?.message?.slice(0, 80) });
  }
  if (!credible && reason === 'fake') return;
  const cle = `par:${reporterId}:${now.toISOString().slice(0, 10)}`;
  await enregistrerSignal({ userId: reportedId, type: TYPE_PAR_MOTIF[reason], force: credible ? 'fort' : 'faible', cle });
}
