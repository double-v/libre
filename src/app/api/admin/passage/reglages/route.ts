import { NextResponse, type NextRequest } from 'next/server';
import { z } from 'zod';
import { requireAdmin, isAdminSession } from '@/lib/admin';
import { getDb } from '@/lib/db';
import { refusOrigine } from '@/lib/securite/origine';
import { BORNES_REGLAGES, invaliderReglagesPassage, lireReglagesPassage } from '@/lib/passage/reglages';

const entier = ([min, max]: readonly [number, number]) => z.number().int().min(min).max(max);
const corps = z
  .object({ seuilPouce: entier(BORNES_REGLAGES.seuilPouce), quotaCooptation: entier(BORNES_REGLAGES.quotaCooptation) })
  .strict();

/** Réglages du Passage (spec 014, US5, R9) : lecture admin, avec les bornes pour le formulaire. */
export async function GET() {
  const adminResult = await requireAdmin();
  if (!isAdminSession(adminResult)) return adminResult;
  return NextResponse.json({ reglages: await lireReglagesPassage(), bornes: BORNES_REGLAGES });
}

/**
 * Écriture : seuil du pouce et quota de cooptation, bornés (400 sinon, rien
 * d'écrit). Journalisé `SET_PASSAGE_REGLAGES` sur l'admin lui-même, comme
 * `SET_FEATURES` : un réglage n'a pas de membre pour sujet. Le cache est
 * invalidé pour que le seuil s'applique dès la requête suivante. Sans `@map`
 * sur `SiteConfig` (piège connu).
 */
export async function PUT(request: NextRequest) {
  const adminResult = await requireAdmin();
  if (!isAdminSession(adminResult)) return adminResult;
  const refus = refusOrigine(request);
  if (refus) return refus;

  let brut: unknown;
  try {
    brut = await request.json();
  } catch {
    return NextResponse.json({ error: 'Invalid JSON' }, { status: 400 });
  }
  const parse = corps.safeParse(brut);
  if (!parse.success) {
    return NextResponse.json({ error: 'Validation failed', bornes: BORNES_REGLAGES }, { status: 400 });
  }
  const { seuilPouce, quotaCooptation } = parse.data;

  try {
    const db = getDb();
    const valeurs = { passageSeuilPouce: seuilPouce, passageQuotaCooptation: quotaCooptation, updatedBy: adminResult.userId };
    await db.siteConfig.upsert({ where: { id: 'singleton' }, update: valeurs, create: { id: 'singleton', ...valeurs } });
    await db.moderationLog.create({
      data: {
        adminId: adminResult.userId,
        targetUserId: adminResult.userId,
        action: 'SET_PASSAGE_REGLAGES',
        reason: `seuil ${seuilPouce} ; quota ${quotaCooptation}`,
      },
    });
    invaliderReglagesPassage();
    return NextResponse.json({ reglages: { seuilPouce, quotaCooptation } });
  } catch (error) {
    console.error('admin.passage.reglages.failed', error instanceof Error ? error.message.slice(0, 120) : 'unknown');
    return NextResponse.json({ error: 'Les réglages n’ont pas été enregistrés. Réessaie.' }, { status: 500 });
  }
}
