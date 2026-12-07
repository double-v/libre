import { NextResponse, after } from 'next/server';
import { getServerSession } from 'next-auth';
import { getDb } from '@/lib/db';
import { authOptions } from '@/lib/auth';
import { blockSchema } from '@/lib/validators';
import { verifierBlocages } from '@/lib/fraude/comportement';

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const body = await request.json();
    const parsed = blockSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 },
      );
    }

    const { blockedId } = parsed.data;
    const blockerId = session.user.id;

    // Cannot block yourself
    if (blockerId === blockedId) {
      return NextResponse.json({ error: 'Cannot block yourself' }, { status: 400 });
    }

    // Check for existing block
    const existingBlock = await getDb().block.findUnique({
      where: {
        blockerId_blockedId: { blockerId, blockedId },
      },
    });

    if (existingBlock && !existingBlock.herite) {
      return NextResponse.json({ error: 'Already blocked' }, { status: 409 });
    }

    // Un blocage hérité d'un compte du même appareil (`heriterLiens`) que le
    // membre refait lui-même devient son geste : il entre dans son export et
    // ne tombe plus avec une décision « rien à signaler ».
    if (existingBlock) {
      await getDb().block.update({ where: { blockerId_blockedId: { blockerId, blockedId } }, data: { herite: false } });
      return NextResponse.json({ blocked: true }, { status: 201 });
    }

    // Create the block
    await getDb().block.create({
      data: { blockerId, blockedId },
    });

    // AUTO-UNMATCH: delete any matches between the two users
    // Conversations and messages cascade on match deletion
    await getDb().match.deleteMany({
      where: {
        OR: [
          { userA: blockerId, userB: blockedId },
          { userA: blockedId, userB: blockerId },
        ],
      },
    });

    // Spec 010 : un compte que plusieurs membres fuient en peu de temps, sans
    // forcément le signaler. Après la réponse, sans effet sur le blocage.
    after(() => verifierBlocages(blockedId));

    return NextResponse.json({ blocked: true }, { status: 201 });
  } catch (error) {
    console.error('Block creation error:', error);
    return NextResponse.json(
      { error: 'Une erreur est survenue, veuillez réessayer' },
      { status: 500 },
    );
  }
}