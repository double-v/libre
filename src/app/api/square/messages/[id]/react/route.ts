import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { rateLimit, limits } from '@/lib/rate-limit';
import { broadcastReaction } from '@/lib/square/store';
import { squareReactionSchema } from '@/lib/square/validators';
import type { SquareReaction } from '@/lib/square/store';
import { gardeFeature } from '@/lib/features-server';
import { exigerAccueil } from '@/lib/passage/acces';

const ALLOWED_REACTION_EMOJIS = ['❤️', '😂', '🔥', '👋', '💯', '✨', '🤔', '😢'] as const;

/**
 * POST /api/square/messages/:id/react
 *
 * Toggle une réaction « à la Discord » :
 *  - si (messageId, emoji, userId) existe → DELETE
 *  - sinon                                → CREATE
 *
 * Renvoie `added: boolean` pour que le client sache s'il doit
 * activer ou désactiver visuellement le bouton. Le broadcast SSE
 * est émis dans tous les cas avec le nouveau compte agrégé.
 *
 * ⚠️ Breaking : la route DELETE a été supprimée. Le toggle se fait
 * maintenant exclusivement via POST. Les clients qui appelaient
 * DELETE doivent basculer sur POST. (Issue #15)
 */
export async function POST(
  request: NextRequest,
  { params }: { params: Promise<{ id: string }> },
) {
  // Interrupteur admin (#418)
  const refus = await gardeFeature('passage');
  if (refus) return refus;
  const session = await getServerSession(authOptions);
  if (!session?.user?.id) {
    return NextResponse.json({ error: 'Non autorisé' }, { status: 401 });
  }
  // Spec 014 (sas) : fermé aux candidats, et fermé si la base ne répond pas.
  const refusAccueil = await exigerAccueil(session.user.id);
  if (refusAccueil) return refusAccueil;

  const userId = session.user.id;
  const { id: messageId } = await params;

  // Rate limit : 5 réactions par minute
  const rl = await rateLimit(`square:react:${userId}`, limits.squareReaction.limit, limits.squareReaction.windowMs);
  if (!rl.success) {
    return NextResponse.json(
      { error: 'Trop de réactions. Réessayez dans un moment.' },
      { status: 429 },
    );
  }

  const body = await request.json();
  const parsed = squareReactionSchema.safeParse(body);
  if (!parsed.success) {
    return NextResponse.json({ error: 'Emoji invalide' }, { status: 400 });
  }

  const { emoji } = parsed.data;

  if (!ALLOWED_REACTION_EMOJIS.includes(emoji as (typeof ALLOWED_REACTION_EMOJIS)[number])) {
    return NextResponse.json({ error: 'Emoji non autorisé' }, { status: 400 });
  }

  // Le message doit exister (la FK le ferait aussi, mais on veut un 404 propre).
  const message = await getDb().squareMessage.findUnique({ where: { id: messageId } });
  if (!message) {
    return NextResponse.json({ error: 'Message non trouvé' }, { status: 404 });
  }

  let result: { added: boolean; count: number };
  try {
    result = await toggleReaction({ messageId, userId, emoji });
  } catch (err: unknown) {
    // P2002 = race entre deux onglets du même user. L'autre onglet a déjà
    // créé la ligne, donc côté user rien ne change visuellement : on
    // re-compte et on renvoie l'état réel plutôt qu'un 500.
    if (
      typeof err === 'object' &&
      err !== null &&
      'code' in err &&
      (err as { code: string }).code === 'P2002'
    ) {
      const count = await getDb().squareReaction.count({
        where: { messageId, emoji },
      });
      result = { added: false, count };
    } else {
      throw err;
    }
  }

  const broadcast: SquareReaction = {
    messageId,
    emoji,
    count: result.count,
    added: result.added,
  };
  broadcastReaction(broadcast);

  return NextResponse.json({ reaction: broadcast });
}

/**
 * Logique de bascule : DELETE si la ligne existe, sinon CREATE.
 * Pure I/O, isolée pour pouvoir être testée sans Next ni SSE.
 *
 * Lève une `PrismaClientKnownRequestError` (code P2002) si deux requêtes
 * concurrentes du même user tentent toutes les deux le CREATE : c'est
 * rattrapé par le handler HTTP et traité comme « rien à faire ».
 */
export async function toggleReaction(args: {
  messageId: string;
  userId: string;
  emoji: string;
}): Promise<{ added: boolean; count: number }> {
  const { messageId, userId, emoji } = args;
  const db = getDb();

  // La PK logique est (messageId, emoji, userId) — on cherche par là.
  const existing = await db.squareReaction.findFirst({
    where: { messageId, userId, emoji },
  });

  if (existing) {
    await db.squareReaction.delete({ where: { id: existing.id } });
  } else {
    await db.squareReaction.create({ data: { messageId, userId, emoji } });
  }

  // Re-compte pour le broadcast (le user courant vient de basculer).
  const count = await db.squareReaction.count({
    where: { messageId, emoji },
  });

  return { added: !existing, count };
}
