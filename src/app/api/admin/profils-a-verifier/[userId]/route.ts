import { NextRequest, NextResponse } from 'next/server';
import { requireAdmin, isAdminSession } from '@/lib/admin';
import { DECISIONS, deciderProfil } from '@/lib/moderation/gestes';

/**
 * Trancher un profil (spec 006, US4) — effets dans `deciderProfil`
 * (`src/lib/moderation/gestes.ts`), partagés avec la page Indices :
 * - **rien** : le dossier est clos ; seul un signal nouveau le rouvre, et une
 *   mise en retrait éventuelle est levée ;
 * - **verification** : mise en retrait — le compte disparaît pour les autres
 *   jusqu'à l'approbation de son badge selfie (#436) ;
 * - **banni** : le bannissement existant.
 */
export async function PUT(request: NextRequest, { params }: { params: Promise<{ userId: string }> }) {
  const adminResult = await requireAdmin();
  if (!isAdminSession(adminResult)) return adminResult;
  const { userId } = await params;

  const body = (await request.json().catch(() => ({}))) as { decision?: unknown; motif?: unknown };
  const decision = DECISIONS.find((d) => d === body.decision);
  if (!decision) {
    return NextResponse.json({ error: 'Décision attendue : rien, verification ou banni' }, { status: 400 });
  }
  if (userId === adminResult.userId) {
    return NextResponse.json({ error: 'On ne tranche pas son propre profil' }, { status: 400 });
  }
  const motif = typeof body.motif === 'string' && body.motif.trim() ? body.motif.trim().slice(0, 500) : null;

  try {
    await deciderProfil(adminResult.userId, userId, decision, motif, { purgerHeritage: true });
    return NextResponse.json({ decision });
  } catch (error) {
    console.error('profil.decision.failed', error instanceof Error ? error.message.slice(0, 80) : 'unknown');
    return NextResponse.json({ error: 'Une erreur est survenue, réessaie' }, { status: 500 });
  }
}
