import { NextResponse, after } from 'next/server';
import { getServerSession } from 'next-auth';
import { z } from 'zod';
import { authOptions } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { gardeFeature } from '@/lib/features-server';
import { rateLimit, limits } from '@/lib/rate-limit';
import { getClientIp } from '@/lib/client-ip';
import { pusher, getUserChannel } from '@/lib/pusher';
import { sendPushToUser, buildPayload } from '@/lib/push/server';
import { refusSiRetrait } from '@/lib/fraude/retrait';
import { signalerLexique } from '@/lib/fraude/lexique';
import { checkContent } from '@/lib/moderation/mots-bannis';
import { contientUnContact } from '@/lib/contact';
import { peutCroiser } from '@/lib/passage/voisins';
import { ajouterMessage, nonLue, rencontreEntre, trouverOuCreer } from '@/lib/passage/rencontres';
import { estExclu } from '@/lib/passage/exclusion';

/** FR-021 : un mot du Passage tient en 280 caractères. */
export const LONGUEUR_MAX = 280;

const corps = z.object({ voisinId: z.string().uuid(), texte: z.string() });

type Motif = 'mot' | 'contact' | 'longueur';
const refusTexte = (motif: Motif) => NextResponse.json({ error: 'message_refuse', motif }, { status: 400 });

/**
 * POST /api/passage/messages — laisser un mot, ou parler en direct.
 *
 * Ordre voulu : plafonds d'abord (rien de coûteux avant), puis le texte (pur),
 * puis ce qui lit la base (exclusion, compatibilité), et seulement ensuite
 * l'écriture. Une incompatibilité répond « introuvable », comme un voisin
 * inexistant. Les effets (Pusher, push, lexique) partent dans `after()`, en
 * best-effort : le mot est déjà écrit, une panne d'infrastructure ne doit pas
 * le faire échouer. Aucun texte ni pseudo ne sort dans ces effets.
 */
export async function POST(request: Request) {
  const refus = await gardeFeature('passage');
  if (refus) return refus;
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const moi = session.user.id;

    const parCompte = await rateLimit(`passageMessage:${moi}`, limits.passageMessage.limit, limits.passageMessage.windowMs);
    if (!parCompte.success) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
    const parIp = await rateLimit(`passageMessageIp:${getClientIp(request)}`, limits.passageMessageIp.limit, limits.passageMessageIp.windowMs);
    if (!parIp.success) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });

    const enRetrait = await refusSiRetrait(moi);
    if (enRetrait) return enRetrait;

    let brut: unknown;
    try {
      brut = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }
    const parse = corps.safeParse(brut);
    if (!parse.success) return NextResponse.json({ error: 'Validation failed' }, { status: 400 });
    const { voisinId } = parse.data;
    const texte = parse.data.texte.trim();

    if (texte.length === 0) return NextResponse.json({ error: 'Validation failed' }, { status: 400 });
    if (texte.length > LONGUEUR_MAX) return refusTexte('longueur');
    if (contientUnContact(texte, 'texte')) return refusTexte('contact');
    if (!(await checkContent(texte)).allowed) return refusTexte('mot');

    const db = getDb();
    const compte = await db.user.findUnique({ where: { id: moi }, select: { accueilAt: true, squareBannedUntil: true } });
    if (!compte) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    // L'exclusion du Passage reprend la colonne de l'ancienne exclusion de La Place.
    if (estExclu(compte.squareBannedUntil)) return NextResponse.json({ error: 'exclu' }, { status: 403 });

    if (!(await peutCroiser(moi, voisinId))) return NextResponse.json({ error: 'introuvable' }, { status: 404 });

    // Un candidat n'ouvre qu'un nombre limité de rencontres par jour ; en continuer une n'en compte pas.
    if (!compte.accueilAt && !(await rencontreEntre(moi, voisinId))) {
      const l = limits.passageNouvelleRencontre;
      const nouvelle = await rateLimit(`passageNouvelleRencontre:${moi}`, l.limit, l.windowMs);
      if (!nouvelle.success) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
    }

    const rencontre = await trouverOuCreer(moi, voisinId);
    // « Premier non-lu » : le destinataire était à jour avant ce mot, on le réveille une fois.
    const etaitAJour = !nonLue(rencontre, voisinId);
    const message = await ajouterMessage(rencontre.id, moi, texte);

    after(async () => {
      try {
        await pusher.trigger(getUserChannel(voisinId), 'passage', { rencontreId: rencontre.id });
      } catch (err) {
        console.error('passage.pusher.failed', { reason: (err as Error)?.message?.slice(0, 80) });
      }
      try {
        if (etaitAJour) await sendPushToUser(voisinId, buildPayload('passage-mot', {}));
      } catch (err) {
        console.error('passage.push.failed', { reason: (err as Error)?.message?.slice(0, 80) });
      }
      // `signalerLexique` ne lève jamais (best-effort interne). Sans extrait :
      // le mot est promis à 30 jours, lu sur signalement seulement (V9).
      await signalerLexique(moi, texte, { sansExtrait: true });
    });

    return NextResponse.json({ rencontreId: rencontre.id, message: { id: message.id, deMoi: true, texte: message.texte, createdAt: message.createdAt } }, { status: 201 });
  } catch (error) {
    console.error('passage.message.failed', error instanceof Error ? error.message.slice(0, 80) : 'inconnu');
    return NextResponse.json({ error: 'Une erreur est survenue, veuillez réessayer' }, { status: 500 });
  }
}
