import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { unreadConversationIds } from '@/lib/chat-unread';
import { nonLues as passageNonLues } from '@/lib/passage/rencontres';
import { getDb } from '@/lib/db';

/**
 * GET /api/chat/unread — conversations avec au moins un message non lu (#389).
 *
 * Renvoie des identifiants, jamais un compte : la charte interdit tout nombre
 * de non-lus côté membre, on ne fabrique pas la donnée qu'on s'interdit
 * d'afficher. Une seule requête sert la pastille de l'onglet Messages (liste
 * non vide) et celles de la liste des conversations (appartenance).
 */
export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    const conversationIds = await unreadConversationIds(session.user.id);
    // Spec 014 : un booléen pour le Passage, jamais un nombre. Ouverte aux
    // candidats (leur seul espace) ; une panne de lecture du Passage ne doit pas
    // faire perdre la pastille de la messagerie.
    let passage = false;
    try {
      passage = (await passageNonLues(session.user.id)).length > 0;
    } catch (err) {
      console.error('chat.unread.passage_failed', err instanceof Error ? err.message.slice(0, 80) : 'inconnu');
    }
    // Spec 014, US3-3 : son propre statut d'accueil, pour que la barre ne
    // propose au candidat que le Passage et son profil. Donnée du compte
    // lui-même, jamais d'autrui. Une panne laisse `false` : la barre complète
    // s'affiche, et le proxy comme `exigerAccueil` restent la barrière.
    let candidat = false;
    try {
      const compte = await getDb().user.findUnique({ where: { id: session.user.id }, select: { accueilAt: true } });
      candidat = compte !== null && compte.accueilAt === null;
    } catch (err) {
      console.error('chat.unread.accueil_failed', err instanceof Error ? err.message.slice(0, 80) : 'inconnu');
    }
    return NextResponse.json({ conversationIds, passage, candidat }, { status: 200 });
  } catch (error) {
    console.error('Unread list error:', error);
    return NextResponse.json(
      { error: 'Une erreur est survenue, veuillez réessayer' },
      { status: 500 },
    );
  }
}
