import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { gardeFeature } from '@/lib/features-server';
import { rateLimit, limits } from '@/lib/rate-limit';
import { chargerLiens, lireMoi, listerVoisins } from '@/lib/passage/voisins';
import { nonLues, rencontresDe } from '@/lib/passage/rencontres';
import { lireReglagesPassage } from '@/lib/passage/reglages';

/**
 * GET /api/passage — l'entrée dans le Passage, en un seul appel (FR-005).
 *
 * Ouverte aux candidats (c'est leur espace) : `OUVERTES_AUX_CANDIDATS`,
 * `passage/**`. `candidat` ne sort que dans `moi`. Aucune coordonnée, aucune
 * distance : seul le palier de chaque voisin quitte le serveur.
 */
export async function GET() {
  const refus = await gardeFeature('passage');
  if (refus) return refus;
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const userId = session.user.id;

    const rl = await rateLimit(`passage:${userId}`, limits.api.limit, limits.api.windowMs);
    if (!rl.success) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });

    const moi = await lireMoi(userId);
    if (!moi) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    // Exclu du Passage : même code que l'envoi de messages, aucune donnée lue de plus.
    if (moi.exclu) return NextResponse.json({ error: 'exclu' }, { status: 403 });

    const [liens, rencontres, nonLuesIds, reglages] = await Promise.all([
      chargerLiens(userId),
      rencontresDe(userId),
      nonLues(userId),
      lireReglagesPassage(),
    ]);
    const quartiers = await listerVoisins(moi, liens);
    const parAutre = new Map(rencontres.map((r) => [r.autreId, r.id]));
    const enAttente = new Set(nonLuesIds);

    return NextResponse.json({
      moi: { avatar: moi.avatar, phrase: moi.phrase, candidat: moi.candidat, parcours: moi.parcours, boiteLevee: nonLuesIds.length > 0 },
      quartiers: quartiers.map((q) => ({
        palier: q.palier,
        voisins: q.voisins.map((v) => {
          const rencontreId = parAutre.get(v.id) ?? null;
          return { id: v.id, pseudo: v.pseudo, avatar: v.avatar, phrase: v.phrase, motEnAttente: rencontreId !== null && enAttente.has(rencontreId), rencontreId };
        }),
      })),
      rencontresNonLues: nonLuesIds,
      reglages: { seuilPouce: reglages.seuilPouce },
    });
  } catch (error) {
    console.error('passage.entree.failed', error instanceof Error ? error.message.slice(0, 80) : 'inconnu');
    return NextResponse.json({ error: 'Une erreur est survenue, veuillez réessayer' }, { status: 500 });
  }
}
