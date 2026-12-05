import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { getDb } from '@/lib/db';
import { authOptions } from '@/lib/auth';
import { pusher } from '@/lib/pusher';
import { rateLimit, limits } from '@/lib/rate-limit';
import { exigerAccueil } from '@/lib/passage/acces';
import { gardeFeature } from '@/lib/features-server';
import { emettreJeton } from '@/lib/passage/jeton';
import { CANAL_PRESENCE_PASSAGE } from '@/lib/passage/canal';

const PUSHER_MAX_SOCKET_ID = 200;
const PUSHER_MAX_CHANNEL_NAME = 200;

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return new NextResponse('Unauthorized', { status: 401 });
    }

    const rl = await rateLimit(`pusher:${session.user.id}`, limits.api.limit, limits.api.windowMs);
    if (!rl.success) {
      return new NextResponse('Too Many Requests', { status: 429 });
    }

    const formData = await request.formData();
    const socketId = formData.get('socket_id') as string;
    const channelName = formData.get('channel_name') as string;

    if (!socketId || !channelName) {
      return new NextResponse('Missing socket_id or channel_name', { status: 400 });
    }

    if (socketId.length > PUSHER_MAX_SOCKET_ID || channelName.length > PUSHER_MAX_CHANNEL_NAME) {
      return new NextResponse('socket_id or channel_name too long', { status: 400 });
    }

    // Spec 014 (R6) : la présence du Passage. Pusher publie le `user_id` de
    // chaque abonné à tous les autres ; on n'y met qu'un jeton chiffré et
    // renouvelé à chaque visite, sans `user_info`. Ouvert aux candidats (le
    // Passage est leur espace), fermé quand le Passage est coupé. Aucun autre
    // `presence-*` n'existe : ils tombent dans le refus final.
    if (channelName === CANAL_PRESENCE_PASSAGE) {
      const refus = await gardeFeature('passage');
      if (refus) return refus;
      const jeton = emettreJeton(session.user.id);
      if (!jeton) {
        console.error('passage.presence.sans_jeton');
        return new NextResponse('Une erreur est survenue', { status: 500 });
      }
      const presence = pusher.authorizeChannel(socketId, channelName, { user_id: jeton });
      return new NextResponse(JSON.stringify(presence), {
        headers: { 'Content-Type': 'application/json' },
      });
    }

    // Allow private-chat- and private-user- channels
    if (channelName.startsWith('private-chat-')) {
      // Spec 014 (sas) : le canal d'une conversation est fermé aux candidats,
      // comme les Messages ; leur propre canal `private-user-…` reste ouvert.
      const refusAccueil = await exigerAccueil(session.user.id);
      if (refusAccueil) return new NextResponse('Forbidden', { status: 403 });

      const conversationId = channelName.replace('private-chat-', '');

      // Verify user is a participant in this conversation
      const conversation = await getDb().conversation.findUnique({
        where: { id: conversationId },
      });

      if (!conversation) {
        return new NextResponse('Conversation not found', { status: 404 });
      }

      if (conversation.userA !== session.user.id && conversation.userB !== session.user.id) {
        return new NextResponse('Forbidden', { status: 403 });
      }
    } else if (channelName.startsWith('private-user-')) {
      // User can only subscribe to their own channel
      const channelUserId = channelName.replace('private-user-', '');
      if (channelUserId !== session.user.id) {
        return new NextResponse('Forbidden', { status: 403 });
      }
    } else {
      return new NextResponse('Forbidden channel', { status: 403 });
    }

    const authResponse = pusher.authorizeChannel(socketId, channelName);
    return new NextResponse(JSON.stringify(authResponse), {
      headers: { 'Content-Type': 'application/json' },
    });
  } catch (error) {
    console.error('Pusher auth error:', error);
    return new NextResponse('Une erreur est survenue', { status: 500 });
  }
}