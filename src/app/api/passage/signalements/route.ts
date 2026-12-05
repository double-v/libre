import { NextResponse, after, type NextRequest } from 'next/server';
import { getServerSession } from 'next-auth';
import { z } from 'zod';
import { authOptions } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { gardeFeature } from '@/lib/features-server';
import { rateLimit, limits } from '@/lib/rate-limit';
import { reportSchema } from '@/lib/validators';
import { sendPushToAdmins, buildPayload } from '@/lib/push/server';
import { signauxDuSignalement } from '@/lib/moderation/signaler';

/** Messages copiés dans le signalement (securite.md P23). */
const MESSAGES_COPIES = 20;

/**
 * Motif et description reprennent ceux de la file existante ; la cible n'est
 * jamais lue dans le corps (`strict`) : c'est l'autre membre de la rencontre.
 */
const corps = z
  .object({ rencontreId: z.string().uuid(), motif: reportSchema.shape.reason, description: reportSchema.shape.description })
  .strict();

/**
 * POST /api/passage/signalements — signaler l'autre membre d'une rencontre
 * (spec 014, US6, FR-026).
 *
 * Le signalement rejoint la file existante (`Report`), avec la copie des
 * 20 derniers messages (`passageSnapshot`) : les messages sont purgés à
 * 30 jours, la copie suit la rétention des signalements (P23). Elle ne porte
 * aucun identifiant, seulement `deMoi` vu de qui signale.
 *
 * Seule l'appartenance à la rencontre est exigée, pas un lien intact : on
 * bloque ou on écarte souvent d'abord, et l'on signale ensuite. Un non-membre
 * reçoit la même 404 qu'une rencontre inexistante. Le limiteur est celui de
 * la file existante, partagé : il plafonne les signalements d'un compte,
 * d'où qu'ils partent. La réponse ne nomme pas la personne signalée.
 */
export async function POST(request: NextRequest) {
  const refus = await gardeFeature('passage');
  if (refus) return refus;
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const moi = session.user.id;

    const rl = await rateLimit(`report:${moi}`, limits.report.limit, limits.report.windowMs);
    if (!rl.success) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });

    let brut: unknown;
    try {
      brut = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }
    const parse = corps.safeParse(brut);
    if (!parse.success) return NextResponse.json({ error: 'Validation failed' }, { status: 400 });
    const { rencontreId, motif, description } = parse.data;

    const db = getDb();
    const r = await db.passageRencontre.findUnique({ where: { id: rencontreId }, select: { userA: true, userB: true } });
    if (!r || (r.userA !== moi && r.userB !== moi)) return NextResponse.json({ error: 'introuvable' }, { status: 404 });
    const autre = r.userA === moi ? r.userB : r.userA;

    const recents = await db.passageMessage.findMany({
      where: { rencontreId },
      orderBy: { createdAt: 'desc' },
      take: MESSAGES_COPIES,
      select: { auteurId: true, texte: true, createdAt: true },
    });
    const passageSnapshot = recents
      .reverse()
      .map((m) => ({ deMoi: m.auteurId === moi, texte: m.texte, createdAt: m.createdAt.toISOString() }));

    const report = await db.report.create({
      data: { reporterId: moi, reportedId: autre, reason: motif, description, status: 'pending', passageSnapshot },
      select: { id: true },
    });

    await signauxDuSignalement(motif, autre, report.id);

    // Push « quelque chose attend », sans motif ni identité (#393, SC-006).
    after(() => sendPushToAdmins(buildPayload('admin-report', {})).catch(() => {}));

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    console.error('passage.signalement.failed', error instanceof Error ? error.message.slice(0, 80) : 'inconnu');
    return NextResponse.json({ error: 'Une erreur est survenue, veuillez réessayer' }, { status: 500 });
  }
}
