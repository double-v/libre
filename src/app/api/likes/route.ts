import { NextResponse, after } from 'next/server';
import { verifierProfilExpress, verifierRythmeLikes } from '@/lib/fraude/comportement';
import { getServerSession } from 'next-auth';
import { getDb } from '@/lib/db';
import { authOptions } from '@/lib/auth';
import { likeSchema } from '@/lib/validators';
import { pusher, getUserChannel } from '@/lib/pusher';
import { sendPushToUser, buildPayload } from '@/lib/push/server';
import { refusSiRetrait } from '@/lib/fraude/retrait';
import { exigerAccueil } from '@/lib/passage/acces';

const DAILY_LIKE_LIMIT = 50;

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    // Spec 014 (sas) : fermé aux candidats, et fermé si la base ne répond pas.
    const refusAccueil = await exigerAccueil(session.user.id);
    if (refusAccueil) return refusAccueil;

    const body = await request.json();
    const parsed = likeSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 },
      );
    }

    const { likedId } = parsed.data;
    const likerId = session.user.id;

    // Compte en retrait (spec 006) : il attend sa vérification par selfie.
    const retrait = await refusSiRetrait(likerId);
    if (retrait) return retrait;

    // Cannot like yourself
    if (likerId === likedId) {
      return NextResponse.json({ error: 'Cannot like yourself' }, { status: 400 });
    }

    // Check if a block exists between the two users (in either direction)
    const block = await getDb().block.findFirst({
      where: {
        OR: [
          { blockerId: likerId, blockedId: likedId },
          { blockerId: likedId, blockedId: likerId },
        ],
      },
    });

    if (block) {
      return NextResponse.json({ error: 'Cannot like due to block' }, { status: 403 });
    }

    // Check daily like limit
    const startOfDay = new Date();
    startOfDay.setHours(0, 0, 0, 0);

    const todayLikeCount = await getDb().like.count({
      where: {
        likerId,
        createdAt: { gte: startOfDay },
      },
    });

    if (todayLikeCount >= DAILY_LIKE_LIMIT) {
      return NextResponse.json(
        { error: 'Daily like limit exceeded', limit: DAILY_LIKE_LIMIT },
        { status: 429 },
      );
    }

    // Check for duplicate like
    const existingLike = await getDb().like.findUnique({
      where: {
        likerId_likedId: { likerId, likedId },
      },
    });

    if (existingLike) {
      return NextResponse.json({ error: 'Already liked' }, { status: 409 });
    }

    // Create the like
    await getDb().like.create({
      data: { likerId, likedId },
    });

    // Spec 014 (V4, décision du 2026-12-07) : vers un candidat, le like est
    // gardé, mais le match attend son accueil (`accueillir`). Rien ne lui est
    // annoncé pendant qu'il est candidat, et le likeur reçoit la réponse d'un
    // like sans retour : le statut d'autrui ne fuit pas (FR-034).
    const cible = await getDb().user.findUnique({ where: { id: likedId }, select: { accueilAt: true } });
    const cibleCandidate = !!cible && !cible.accueilAt;

    // Check for reciprocal like (did the other person already like us?)
    const reciprocalLike = cibleCandidate
      ? null
      : await getDb().like.findUnique({
          where: {
            likerId_likedId: { likerId: likedId, likedId: likerId },
          },
        });

    let matchId: string | undefined;

    if (reciprocalLike) {
      // Mutual like — create a match
      const [userA, userB] = likerId < likedId ? [likerId, likedId] : [likedId, likerId];

      const match = await getDb().match.create({
        data: {
          userA,
          userB,
          conversation: {
            create: {
              userA,
              userB,
            },
          },
        },
        include: { conversation: true },
      });

      matchId = match.id;

      // Notify both users via Pusher
      try {
        const likerProfile = await getDb().user.findUnique({
          where: { id: likerId },
          select: { displayName: true, profile: { select: { photos: true } } },
        });
        const likedProfile = await getDb().user.findUnique({
          where: { id: likedId },
          select: { displayName: true, profile: { select: { photos: true } } },
        });

        const matchPayload = {
          matchId: match.id,
          conversationId: match.conversation?.id,
        };

        // Notify the person who was liked first (they didn't initiate this like)
        pusher.trigger(getUserChannel(likedId), 'new-match', {
          ...matchPayload,
          matchedWith: { id: likerId, displayName: likerProfile?.displayName, photos: likerProfile?.profile?.photos },
        });

        // Also notify the liker (they initiated but should see confirmation)
        pusher.trigger(getUserChannel(likerId), 'new-match', {
          ...matchPayload,
          matchedWith: { id: likedId, displayName: likedProfile?.displayName, photos: likedProfile?.profile?.photos },
        });
      } catch (pusherError) {
        console.error('Pusher match notification error:', pusherError);
      }

      // #392 : les deux appareils sont prévenus hors de l'app, après la
      // réponse. Charge utile `match` sans nom ni photo (SC-006) — la
      // célébration in-app, elle, a le profil via Pusher. Best-effort.
      after(async () => {
        const payload = buildPayload('match', {});
        await Promise.all([
          sendPushToUser(likedId, payload).catch(() => {}),
          sendPushToUser(likerId, payload).catch(() => {}),
        ]);
      });
    }

    // Spec 010 : rafale de likes et profil monté d'un coup, après la réponse.
    after(async () => {
      await verifierRythmeLikes(likerId);
      await verifierProfilExpress(likerId);
    });

    return NextResponse.json(
      {
        liked: true,
        match: matchId !== undefined,
        ...(matchId && { matchId }),
      },
      { status: 201 },
    );
  } catch (error) {
    console.error('Like error:', error);
    return NextResponse.json(
      { error: 'Une erreur est survenue, veuillez réessayer' },
      { status: 500 },
    );
  }
}