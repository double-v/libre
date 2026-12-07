import { NextResponse, after, type NextRequest } from 'next/server';
import { getServerSession } from 'next-auth';
import { z } from 'zod';
import { authOptions } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { gardeFeature } from '@/lib/features-server';
import { rateLimit, limits } from '@/lib/rate-limit';
import { accessible } from '@/lib/passage/rencontres';
import { lireReglagesPassage } from '@/lib/passage/reglages';
import { evaluerCooptation, lireContexteCooptation, seuilAtteint, verserSignauxPouce } from '@/lib/passage/pouces';

const corps = z.object({ rencontreId: z.string().uuid() });

function estDoublon(err: unknown): boolean {
  return typeof err === 'object' && err !== null && (err as { code?: string }).code === 'P2002';
}

/**
 * POST /api/passage/pouces — « Cette rencontre m'a fait du bien » (spec 014,
 * US5, R9, securite.md P7 à P10).
 *
 * La réponse ne dit jamais si le pouce a compté comme cooptation : le
 * candidat ne peut ni le savoir ni le faire vérifier (P9, P10). Le seuil est
 * lu côté serveur, avec au moins un message de chaque côté (P8). Un seul
 * pouce par rencontre et par donneur, garanti par la contrainte unique :
 * deux clics simultanés donnent 201 puis 409. Le quota est lu sans verrou :
 * deux pouces simultanés d'un même donneur peuvent le dépasser d'un, ce qui
 * reste sans effet (le pouce n'est jamais une clé, l'accueil est humain).
 * Les signaux de fiabilité partent dans `after()`, en best-effort.
 */
export async function POST(request: NextRequest) {
  const refus = await gardeFeature('passage');
  if (refus) return refus;
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const moi = session.user.id;

    const rl = await rateLimit(`passagePouce:${moi}`, limits.api.limit, limits.api.windowMs);
    if (!rl.success) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });

    let brut: unknown;
    try {
      brut = await request.json();
    } catch {
      return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
    }
    const parse = corps.safeParse(brut);
    if (!parse.success) return NextResponse.json({ error: 'Validation failed' }, { status: 400 });
    const { rencontreId } = parse.data;

    const acces = await accessible(rencontreId, moi);
    if (!acces) return NextResponse.json({ error: 'introuvable' }, { status: 404 });

    const reglages = await lireReglagesPassage();
    if (!seuilAtteint(acces.rencontre, reglages.seuilPouce)) return NextResponse.json({ error: 'trop_tot' }, { status: 400 });

    const contexte = await lireContexteCooptation(moi, acces.autre, reglages.quotaCooptation);
    if (!contexte) return NextResponse.json({ error: 'introuvable' }, { status: 404 });
    const { cooptation, motif, empreinte } = evaluerCooptation(contexte);

    try {
      await getDb().passagePouce.create({
        data: { rencontreId, donneurId: moi, receveurId: acces.autre, cooptation, motif },
        select: { id: true },
      });
    } catch (err) {
      if (estDoublon(err)) return NextResponse.json({ error: 'deja_donne' }, { status: 409 });
      throw err;
    }

    const receveurId = acces.autre;
    after(async () => {
      try {
        await verserSignauxPouce(moi, receveurId, empreinte);
      } catch (err) {
        console.warn('passage.pouce.signaux.failed', err instanceof Error ? err.message.slice(0, 80) : 'inconnu');
      }
    });

    return NextResponse.json({ ok: true }, { status: 201 });
  } catch (error) {
    console.error('passage.pouce.failed', error instanceof Error ? error.message.slice(0, 80) : 'inconnu');
    return NextResponse.json({ error: 'Une erreur est survenue, veuillez réessayer' }, { status: 500 });
  }
}
