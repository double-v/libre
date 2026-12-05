import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { z } from 'zod';
import { authOptions } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { gardeFeature } from '@/lib/features-server';
import { rateLimit, limits } from '@/lib/rate-limit';
import { lire } from '@/lib/passage/rencontres';
import { lireReglagesPassage } from '@/lib/passage/reglages';
import { seuilAtteint } from '@/lib/passage/pouces';

/**
 * GET /api/passage/rencontres/[id] — relire une rencontre.
 *
 * Un non-membre, une rencontre absente ou un identifiant mal formé reçoivent
 * la **même** 404 : une 403 révélerait que la rencontre existe. Lire marque la
 * rencontre lue de mon côté. Ni compteur de messages ni drapeaux d'écriture ne
 * sortent : `peutDonnerPouce` est le seul résultat, calculé ici.
 */
export async function GET(_request: Request, { params }: { params: Promise<{ id: string }> }) {
  const refus = await gardeFeature('passage');
  if (refus) return refus;
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const userId = session.user.id;

    const rl = await rateLimit(`passage:${userId}`, limits.api.limit, limits.api.windowMs);
    if (!rl.success) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });

    const { id } = await params;
    const introuvable = () => NextResponse.json({ error: 'introuvable' }, { status: 404 });
    if (!z.string().uuid().safeParse(id).success) return introuvable();

    const lu = await lire(id, userId);
    if (!lu) return introuvable();
    const { rencontre, messages } = lu;

    const [reglages, pouce] = await Promise.all([
      lireReglagesPassage(),
      getDb().passagePouce.findUnique({ where: { rencontreId_donneurId: { rencontreId: id, donneurId: userId } }, select: { id: true } }),
    ]);
    const pouceDonne = pouce !== null;

    return NextResponse.json({
      messages: messages.map((m) => ({ id: m.id, deMoi: m.auteurId === userId, texte: m.texte, createdAt: m.createdAt })),
      peutDonnerPouce: !pouceDonne && seuilAtteint(rencontre, reglages.seuilPouce),
      pouceDonne,
    });
  } catch (error) {
    console.error('passage.rencontre.failed', error instanceof Error ? error.message.slice(0, 80) : 'inconnu');
    return NextResponse.json({ error: 'Une erreur est survenue, veuillez réessayer' }, { status: 500 });
  }
}
