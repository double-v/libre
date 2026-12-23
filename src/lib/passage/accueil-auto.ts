import { Prisma } from '@/generated/client/client';
import { getDb } from '@/lib/db';
import { featureActive } from '@/lib/features-server';
import { creerMatchesDifferes } from '@/lib/moderation/gestes';
import { buildPayload, sendPushToUser } from '@/lib/push/server';

/**
 * L'accueil automatique (spec 014, FR-032 bis, décision du 2026-12-23).
 *
 * Une seule personne modère Libre : le sas, entièrement manuel, retenait tout
 * le monde sans rien apprendre à l'équipe, faute d'indice sur la plupart des
 * comptes. L'application accueille donc les comptes sans rien à examiner, et
 * laisse les autres dans la file.
 *
 * Elle ne fait qu'**ouvrir** : ne pas remplir les conditions n'est jamais un
 * refus, le compte reste candidat et l'équipe peut l'accueillir (RGPD art. 22).
 * Coupé par défaut (`accueil_auto`) ; une panne de lecture le laisse coupé.
 */

/**
 * Le temps que les analyses et les premiers signalements arrivent. Il court
 * depuis la confirmation de l'e-mail : avant elle, on ne peut pas se connecter,
 * et un compte qui dort n'apprend rien à personne.
 */
export const DELAI_HEURES = 48;
/** Un passage reste court (offre Hobby de Vercel) ; le reste attend le suivant. */
export const TAILLE_LOT = 20;
/** Au plus un passage par instance dans cet intervalle. */
export const INTERVALLE_MS = 5 * 60_000;

/**
 * Tout ce qui rend un compte `u` accueillable sans regard humain. Le même
 * fragment sert à choisir **et** à écrire : un compte banni ou signalé entre
 * les deux ne passe pas.
 *
 * Un signal compte tant qu'un modérateur ne l'a pas tranché, même faible et
 * même seul : la machine n'arbitre pas un doute. Même prudence pour un selfie
 * en attente ou refusé, un avertissement déjà donné, et un pays de connexion
 * étranger qu'aucune ville ne permet de comparer.
 */
const accueillable = Prisma.sql`
  u.accueil_at IS NULL
  AND u."emailVerified" <= (now() AT TIME ZONE 'UTC') - make_interval(hours => ${DELAI_HEURES}::int)
  AND NOT u."isBanned"
  AND u."retraitAt" IS NULL
  AND NOT u."mustRenameDisplayName"
  AND (u."verifInviteeAt" IS NULL OR u."isVerified")
  AND (u.square_banned_until IS NULL OR u.square_banned_until <= (now() AT TIME ZONE 'UTC'))
  AND EXISTS (SELECT 1 FROM avatars a WHERE a.user_id = u.id)
  AND NOT EXISTS (SELECT 1 FROM reports r WHERE r."reportedId" = u.id AND r.status = 'pending')
  AND NOT EXISTS (
    SELECT 1 FROM verification_requests v
    WHERE v."userId" = u.id AND (v.status = 'pending' OR (v.status = 'rejected' AND NOT u."isVerified"))
  )
  AND NOT EXISTS (SELECT 1 FROM moderation_logs l WHERE l."targetUserId" = u.id AND l.action = 'WARNING')
  AND NOT (
    EXISTS (SELECT 1 FROM unnest(u.pays_connexion_vus) AS vu(pays) WHERE vu.pays <> 'FR')
    AND NOT EXISTS (SELECT 1 FROM profiles p WHERE p."userId" = u.id AND p.pays_ville IS NOT NULL)
  )
  AND NOT EXISTS (
    SELECT 1 FROM profile_signals s
    LEFT JOIN profile_reviews pr ON pr."userId" = s."userId"
    WHERE s."userId" = u.id AND (pr."decidedAt" IS NULL OR s."createdAt" > pr."decidedAt")
  )`;

/** Accueille un compte s'il remplit encore les conditions ; `null` sinon. */
async function accueillirSiPossible(userId: string): Promise<{ matchesAvec: string[] } | null> {
  return getDb().$transaction(async (tx) => {
    const ecrits = await tx.$executeRaw`
      UPDATE users u SET accueil_at = (now() AT TIME ZONE 'UTC'), accueil_par = NULL
      WHERE u.id = ${userId}::uuid AND ${accueillable}`;
    if (ecrits !== 1) return null;
    // Sans auteur : le journal affiche « automatique », comme l'invitation au selfie.
    await tx.moderationLog.create({ data: { adminId: null, targetUserId: userId, action: 'ACCUEIL', reason: null } });
    return { matchesAvec: await creerMatchesDifferes(tx, userId) };
  });
}

/**
 * Un passage : les plus anciens d'abord, `TAILLE_LOT` au plus. L'échec d'un
 * compte n'arrête pas les autres. Rend le nombre de comptes accueillis.
 */
export async function accueillirEnAttente(): Promise<number> {
  const choisis = await getDb().$queryRaw<Array<{ id: string }>>`
    SELECT u.id::text AS id FROM users u WHERE ${accueillable}
    ORDER BY u."createdAt", u.id LIMIT ${TAILLE_LOT}`;
  let accueillis = 0;
  for (const { id } of choisis) {
    try {
      const issue = await accueillirSiPossible(id);
      if (!issue) continue;
      accueillis += 1;
      await sendPushToUser(id, buildPayload('accueil', {})).catch(() => {});
      for (const autre of issue.matchesAvec) {
        await sendPushToUser(autre, buildPayload('match', {})).catch(() => {});
      }
    } catch (error) {
      console.error('accueil.auto.compte.failed', error instanceof Error ? error.name : 'inconnu');
    }
  }
  return accueillis;
}

let prochainPassage = 0;
/** Réservé aux tests. */
export function _resetProchainPassage(): void {
  prochainPassage = 0;
}

/**
 * Déclenché par le trafic, après la réponse, comme la purge de rétention :
 * pas de cron sur l'offre Vercel de Libre. Ainsi un candidat est accueilli,
 * et prévenu, sans avoir à revenir lui-même. Ne lève jamais.
 */
export async function assurerAccueilAuto(maintenant: number = Date.now()): Promise<void> {
  if (maintenant < prochainPassage) return;
  try {
    if (!(await featureActive('accueil_auto'))) return;
    prochainPassage = maintenant + INTERVALLE_MS;
    await accueillirEnAttente();
  } catch (error) {
    console.error('accueil.auto.failed', error instanceof Error ? error.name : 'inconnu');
  }
}
