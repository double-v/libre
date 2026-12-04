import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { authOptions } from '@/lib/auth';
import { getDb } from '@/lib/db';
import { getPhotoSignedUrl, isR2Configured } from '@/lib/r2';
import { rateLimit, limits, rateLimitHeaders } from '@/lib/rate-limit';
import { verifyAdmin } from '@/lib/admin';
import { canSeeOriginal } from '@/lib/photo-sensitivity';
import { photoUrl } from '@/lib/photos';
import { exigerAccueil } from '@/lib/passage/acces';

export async function GET(request: NextRequest, { params }: { params: Promise<{ key: string }> }) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Non autorisé' }, { status: 401 });
    }

    // Rate limit (issue #143) — prevents photo scraping
    const rl = await rateLimit(`photos:${session.user.id}`, limits.api.limit, limits.api.windowMs);
    if (!rl.success) {
      return NextResponse.json(
        { error: 'Trop de requêtes' },
        { status: 429, headers: { ...rateLimitHeaders(rl, limits.api.limit) } },
      );
    }

    if (!isR2Configured()) {
      return NextResponse.json({ error: 'Stockage non configuré' }, { status: 503 });
    }

    const { key } = await params;
    const decodedKey = decodeURIComponent(key);

    // Extract ownerId from key format: "userId/uuid.ext"
    const ownerId = decodedKey.split('/')[0];
    if (!ownerId) {
      return NextResponse.json({ error: 'Clé invalide' }, { status: 400 });
    }

    // Selfie de vérification (#436) : hors `profile.photos`, il ne sert qu'à
    // la modération. Son auteur et un admin seulement — un match n'y a aucun
    // droit. Un autre lecteur reçoit 404 plutôt que 403, comme pour une clé
    // inconnue : l'existence d'une demande de badge ne le regarde pas.
    if (decodedKey.split('/')[1] === 'verif') {
      const demande = await getDb().verificationRequest.findFirst({
        where: { userId: ownerId, selfieUrl: photoUrl(decodedKey) },
        select: { id: true },
      });
      const autorise = demande && (ownerId === session.user.id || (await verifyAdmin()));
      if (!autorise) {
        return NextResponse.json({ error: 'Photo introuvable' }, { status: 404 });
      }
      return NextResponse.redirect(await getPhotoSignedUrl(decodedKey), {
        headers: { 'Cache-Control': 'private, no-store', 'X-Content-Type-Options': 'nosniff' },
      });
    }

    // Spec 014 (sas) : les photos d'autrui sont fermées aux candidats (le
    // Passage ne montre que des avatars) ; les siennes restent lisibles, et
    // l'équipe garde l'accès quel que soit son propre statut.
    if (ownerId !== session.user.id) {
      const refusAccueil = await exigerAccueil(session.user.id);
      if (refusAccueil && !(await verifyAdmin())) return refusAccueil;
    }

    // La clé doit réellement appartenir au profil du propriétaire — sans ça,
    // n'importe quel utilisateur authentifié pourrait obtenir une URL signée
    // pour une clé arbitraire jamais uploadée. On récupère aussi l'index pour
    // distinguer l'avatar (photo principale) du reste.
    const ownerProfile = await getDb().profile.findUnique({
      where: { userId: ownerId },
      select: { photos: true },
    });
    const ownerPhotos = (ownerProfile?.photos as string[] | null) ?? [];
    const photoIndex = ownerPhotos.indexOf(decodedKey);
    if (photoIndex === -1) {
      return NextResponse.json({ error: 'Photo introuvable' }, { status: 404 });
    }

    // Modèle d'accès :
    //  - le propriétaire voit toutes ses photos ;
    //  - l'AVATAR (photo principale = photos[0]) est PUBLIC : visible par tout
    //    utilisateur authentifié, matché ou non — indispensable à Discover /
    //    croisements, où l'on voit des profils non-matchés (rate-limit ci-dessus
    //    = garde-fou anti-scraping) ;
    //  - les AUTRES photos restent réservées aux matches (issue #143).
    // TODO(#suite) : visibilité paramétrable par photo (public / matches).
    const isOwner = ownerId === session.user.id;
    const isAvatar = photoIndex === 0;
    if (!isOwner && !isAvatar) {
      const isMatch = await getDb().match.findFirst({
        where: {
          OR: [
            { userA: session.user.id, userB: ownerId },
            { userA: ownerId, userB: session.user.id },
          ],
        },
      });

      if (!isMatch) {
        // Dérogation ADMIN (#323) : sans elle, un admin non matché reçoit 403
        // sur toute photo autre que l'avatar, et la galerie de modération
        // n'affiche que des vignettes cassées — donc aucune modération photo
        // possible. On ouvre l'accès, mais on le trace : consulter les photos
        // privées d'un profil est un acte de modération, pas une consultation
        // ordinaire. Seul le franchissement de la garde est journalisé —
        // l'avatar est public, le tracer noierait le journal.
        const admin = await verifyAdmin();
        if (!admin) {
          return NextResponse.json({ error: 'Accès refusé' }, { status: 403 });
        }

        // Best-effort : un échec d'écriture du journal ne doit pas casser
        // l'affichage après une autorisation déjà acquise (cf. REX Pusher).
        try {
          await getDb().moderationLog.create({
            data: {
              adminId: admin.userId,
              targetUserId: ownerId,
              action: 'VIEW_PRIVATE_PHOTO',
              reason: decodedKey,
            },
          });
        } catch (err) {
          console.error('[photos] moderation log failed:', err);
        }
      }
    }

    // Sensibilité (#330) — s'ajoute à la garde ci-dessus, ne la remplace pas.
    // Une photo peut être accessible (avatar public, ou match) ET classée : ce
    // sont deux questions distinctes, « as-tu le droit de voir ce profil » puis
    // « as-tu demandé à voir ce contenu ». Le flou est servi depuis un dérivé
    // stocké : à ce stade, l'original n'a pas encore quitté le serveur.
    const moderation = await getDb().photoModeration.findUnique({
      where: { key: decodedKey },
      select: { sensitivity: true, blurredKey: true },
    });

    let servedKey = decodedKey;
    if (moderation) {
      // `?voile=1` = l'écran a posé le voile (#433). On sert alors le dérivé
      // sans rien recalculer, même si le seuil a changé entre-temps : une URL
      // voilée ne doit jamais avoir pointé vers l'original, sinon le navigateur
      // peut ressortir de sa mémoire une image nette sous le bouton « Voir ».
      const voile = request.nextUrl.searchParams.get('voile') === '1';
      // `?reveal=1` = le clic « Voir ». Ce n'est pas un contournement : la
      // révélation au cas par cas est le comportement voulu, y compris pour un
      // compte dont le seuil dit non. Ce qui compte est conservé — sans geste
      // explicite, l'original ne part pas.
      const reveal = !voile && request.nextUrl.searchParams.get('reveal') === '1';
      const viewer = isOwner
        ? null
        : await getDb().profile.findUnique({
            where: { userId: session.user.id },
            select: { photoSensitivityOptIn: true },
          });

      if (voile || !canSeeOriginal({
        level: moderation.sensitivity,
        viewerThreshold: viewer?.photoSensitivityOptIn,
        isOwner,
        reveal,
      })) {
        servedKey = moderation.blurredKey;
      }
    }

    const signedUrl = await getPhotoSignedUrl(servedKey);
    return NextResponse.redirect(signedUrl, {
      headers: {
        // Jamais réutilisable (#433) : la destination dépend d'un état qui
        // bouge — seuil du lecteur, classification de la photo. Avec l'ancien
        // `max-age=900`, un lecteur qui passait à « Aucune photo sensible », ou
        // dont une photo déjà vue venait d'être classée, se voyait rejouer
        // pendant un quart d'heure la redirection vers l'original.
        'Cache-Control': 'private, no-store',
        'X-Content-Type-Options': 'nosniff',
      },
    });
  } catch (error) {
    console.error('Photo proxy error:', error);
    return NextResponse.json({ error: 'Erreur lors de l\'accès' }, { status: 500 });
  }
}