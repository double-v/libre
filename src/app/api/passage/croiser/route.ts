import { NextResponse, type NextRequest } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { gardeFeature } from '@/lib/features-server';
import { rateLimit, limits } from '@/lib/rate-limit';
import { lireJeton } from '@/lib/passage/jeton';
import { croisement } from '@/lib/passage/voisins';

const SANS_CACHE = { 'Cache-Control': 'no-store' } as const;

/** La seule réponse d'échec après lecture du jeton : construite à neuf, identique à chaque fois. */
function introuvable() {
  return NextResponse.json({ error: 'introuvable' }, { status: 404, headers: SANS_CACHE });
}

/**
 * GET /api/passage/croiser?jeton=… — qui vient d'arriver dans la rue ?
 * (spec 014, US4, FR-006, securite.md P13/P14).
 *
 * Le canal de présence ne porte que des jetons opaques ; seul le serveur sait
 * à qui ils correspondent. Cette route est donc un oracle à fermer : un jeton
 * forgé, expiré, le sien, celui d'un incompatible, d'un bloqué, d'un écarté,
 * d'un inactif ou d'un compte retiré donnent tous **la même** 404, pour qu'on
 * ne puisse jamais apprendre qu'une personne précise est en ligne. Le
 * limiteur passe avant le jeton, pour compter aussi les essais forgés.
 * Ouverte aux candidats, comme tout le Passage.
 */
export async function GET(request: NextRequest) {
  const refus = await gardeFeature('passage');
  if (refus) return refus;
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    const moi = session.user.id;

    const l = limits.passageCroiser;
    const rl = await rateLimit(`passageCroiser:${moi}`, l.limit, l.windowMs);
    if (!rl.success) return NextResponse.json({ error: 'rate_limited' }, { status: 429 });

    const voisinId = lireJeton(request.nextUrl.searchParams.get('jeton') ?? '');
    if (!voisinId) return introuvable();

    const vu = await croisement(moi, voisinId);
    if (!vu) return introuvable();
    return NextResponse.json({ voisinId, palier: vu.palier }, { headers: SANS_CACHE });
  } catch (error) {
    console.error('passage.croiser.failed', error instanceof Error ? error.message.slice(0, 80) : 'inconnu');
    return NextResponse.json({ error: 'Une erreur est survenue, veuillez réessayer' }, { status: 500 });
  }
}
