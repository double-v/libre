import { NextRequest, NextResponse, after } from 'next/server';
import { requireAdmin, isAdminSession } from '@/lib/admin';
import { refusOrigine } from '@/lib/securite/origine';
import { accueillir } from '@/lib/moderation/gestes';
import { buildPayload, sendPushToUser } from '@/lib/push/server';

/**
 * POST /api/admin/membres/:id/accueil — accueillir un candidat (spec 014,
 * US3, FR-033, contrats/api.md).
 *
 * Ordre des contrôles, comme les autres écritures du hub : garde admin (404
 * pour tout autre, on ne révèle pas la route), puis origine et contenu JSON
 * (403). L'écriture conditionnelle de `accueillir` rend le geste idempotent :
 * `deja: true` quand rien n'a été écrit, sans second journal ni second push.
 *
 * Le push part dans `after()`, best-effort : il ne change jamais la réponse.
 * Sa charge ne dit rien d'autre que « Libre s'ouvre à toi » (FR-034). Les
 * comptes avec qui un match différé vient de naître (V4) reçoivent le push
 * `match` ordinaire.
 */
export async function POST(request: NextRequest, { params }: { params: Promise<{ id: string }> }) {
  const adminResult = await requireAdmin();
  if (!isAdminSession(adminResult)) return adminResult;
  const refus = refusOrigine(request);
  if (refus) return refus;
  const { id } = await params;

  try {
    const issue = await accueillir(adminResult.userId, id);
    if (issue === 'introuvable') return NextResponse.json({ error: 'Membre introuvable.' }, { status: 404 });
    if (issue === 'deja') return NextResponse.json({ ok: true, deja: true });
    after(async () => {
      await sendPushToUser(id, buildPayload('accueil', {})).catch(() => {});
      // Matches différés (V4) : l'autre l'apprend comme un match ordinaire,
      // charge `match` sans nom. Le compte accueilli, lui, reçoit l'accueil.
      for (const autre of issue.matchesAvec) {
        await sendPushToUser(autre, buildPayload('match', {})).catch(() => {});
      }
    });
    return NextResponse.json({ ok: true, deja: false });
  } catch (error) {
    console.error('admin.membres.accueil.failed', error instanceof Error ? error.message.slice(0, 120) : 'unknown');
    return NextResponse.json({ error: 'L’accueil n’a pas abouti. Réessaie.' }, { status: 500 });
  }
}
