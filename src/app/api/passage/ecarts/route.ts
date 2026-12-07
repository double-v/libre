import { NextResponse, after, type NextRequest } from 'next/server';
import { getServerSession } from 'next-auth';
import { z } from 'zod';
import { authOptions } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { gardeFeature } from '@/lib/features-server';
import { rateLimit, limits } from '@/lib/rate-limit';
import { verifierEcarts } from '@/lib/fraude/comportement';

const corps = z.object({ voisinId: z.string().uuid() }).strict();

/** Course de deux écarts simultanés (P2002) ou compte supprimé entre-temps (P2003). */
function sansEffet(err: unknown): boolean {
  const code = typeof err === 'object' && err !== null ? (err as { code?: string }).code : undefined;
  return code === 'P2002' || code === 'P2003';
}

const fait = () => new Response(null, { status: 204 });

/**
 * POST /api/passage/ecarts — « Ne plus croiser » (spec 014, US6-3, FR-026).
 *
 * Une ligne orientée (moi → l'autre) suffit : les lectures (entrée,
 * `croiser`, messages, rencontres) testent la paire dans les deux sens.
 * L'écart est durable (aucune expiration), distinct du blocage, et n'efface
 * rien : la rencontre et ses mots restent, pour un signalement éventuel.
 *
 * Silencieux : ni notification ni événement, et une réponse 204 identique
 * quelle que soit la cible — déjà écartée, inexistante ou soi-même —, pour
 * que la route ne serve pas d'oracle d'existence des comptes. Dans ces deux
 * derniers cas, rien n'est écrit.
 *
 * Silencieux pour la personne écartée, pas pour l'équipe : après la réponse,
 * `verifierEcarts` lève un signal si plusieurs membres écartent le même
 * compte en peu de temps. Sans effet sur l'écart, ni sur la réponse.
 */
export async function POST(request: NextRequest) {
  const refus = await gardeFeature('passage');
  if (refus) return refus;
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const moi = session.user.id;

    const rl = await rateLimit(`passageEcart:${moi}`, limits.api.limit, limits.api.windowMs);
    if (!rl.success) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });

    let brut: unknown;
    try {
      brut = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }
    const parse = corps.safeParse(brut);
    if (!parse.success) return NextResponse.json({ error: 'Validation failed' }, { status: 400 });
    const { voisinId } = parse.data;
    if (voisinId === moi) return fait();

    const db = getDb();
    const cible = await db.user.findUnique({ where: { id: voisinId }, select: { id: true } });
    if (!cible) return fait();

    try {
      await db.passageEcart.upsert({
        where: { auteurId_cibleId: { auteurId: moi, cibleId: voisinId } },
        create: { auteurId: moi, cibleId: voisinId },
        // Un écart hérité (`heriterLiens`) refait par le membre devient le sien.
        update: { herite: false },
        select: { auteurId: true },
      });
    } catch (err) {
      if (!sansEffet(err)) throw err;
    }
    after(() => verifierEcarts(voisinId));
    return fait();
  } catch (error) {
    console.error('passage.ecart.failed', error instanceof Error ? error.message.slice(0, 80) : 'inconnu');
    return NextResponse.json({ error: 'Une erreur est survenue, veuillez réessayer' }, { status: 500 });
  }
}
