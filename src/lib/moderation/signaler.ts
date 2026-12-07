import { enregistrerSignal } from '@/lib/fraude/signaux';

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
 * Un signal par signalement (`cle`), jamais bloquant pour qui signale.
 */
export async function signauxDuSignalement(reason: string, reportedId: string, reportId: string): Promise<void> {
  if (reason === 'fake') {
    await enregistrerSignal({ userId: reportedId, type: 'signalement_faux', force: 'fort', cle: reportId });
  }
  if (reason === 'minor') {
    await enregistrerSignal({ userId: reportedId, type: 'signalement_mineur', force: 'fort', cle: reportId });
  }
}
