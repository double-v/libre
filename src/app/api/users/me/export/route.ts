import { NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { getDb } from '@/lib/db';
import { authOptions } from '@/lib/auth';
import { rateLimit, limits } from '@/lib/rate-limit';
import { regle } from '@/lib/retention/regles';

/**
 * RGPD art. 20 — Right to data portability
 * Export all user data in a structured, machine-readable JSON format.
 */
export async function GET() {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Non autorisé' }, { status: 401 });
    }

    const rl = await rateLimit(`export:${session.user.id}`, limits.api.limit, limits.api.windowMs);
    if (!rl.success) {
      return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
    }

    const userId = session.user.id;

    // Fetch all user data
    const [user, profile, userKey, sentLikes, receivedLikes, matchesAsA, matchesAsB, conversations, encountersAsA, encountersAsB, blocksMade, blocksReceived, reportsMade, reportsReceived, verificationRequests, feedback, consents, questionAnswers] = await Promise.all([
      getDb().user.findUnique({
        where: { id: userId },
        select: {
          id: true,
          email: true,
          displayName: true,
          createdAt: true,
          isVerified: true,
          role: true,
          lastActive: true,
          // Spec 014 : son propre statut au Passage. Décide aussi si le nombre
          // de pouces reçus peut figurer (V3, plus bas).
          accueilAt: true,
        },
      }),
      getDb().profile.findUnique({
        where: { userId },
        select: {
          bio: true,
          birthDate: true,
          genderIdentity: true,
          orientation: true,
          relationshipType: true,
          interests: true,
          practices: true,
          socialLinks: true,
          photos: true,
          maxDistanceKm: true,
          ageMin: true,
          ageMax: true,
          invisibleMode: true,
          // Ville saisie à la main (#402) : privée pour les autres, mais c'est
          // à la membre — donc dans son export (art. 20).
          positionSource: true,
          cityLabel: true,
          // Parcours d'accueil (spec 005) : c'est à la membre, il voyage avec elle.
          onboardingStep: true,
          createdAt: true,
          updatedAt: true,
        },
      }),
      // E2E public key — RGPD art. 20 (portability): the user owns the key
      // material they need to read their encrypted history. Only the public
      // half is ever stored on the server, so it is safe to export.
      getDb().userKey.findUnique({
        where: { userId },
        select: { publicKey: true, keyCreatedAt: true },
      }),
      getDb().like.findMany({
        where: { likerId: userId },
        select: { likedId: true, createdAt: true },
      }),
      // Art. 15.4 — qui m'a liké, bloqué ou signalé appartient à l'autre :
      // on exporte l'existence et la date, jamais l'identifiant (#426).
      getDb().like.findMany({
        where: { likedId: userId },
        select: { createdAt: true },
      }),
      getDb().match.findMany({
        where: { userA: userId },
        select: { id: true, userB: true, createdAt: true },
      }),
      getDb().match.findMany({
        where: { userB: userId },
        select: { id: true, userA: true, createdAt: true },
      }),
      getDb().conversation.findMany({
        where: { OR: [{ userA: userId }, { userB: userId }] },
        select: { id: true, userA: true, userB: true, createdAt: true, updatedAt: true },
      }),
      getDb().encounter.findMany({
        where: { userA: userId },
        select: { id: true, userB: true, distanceM: true, happenedAt: true },
      }),
      getDb().encounter.findMany({
        where: { userB: userId },
        select: { id: true, userA: true, distanceM: true, happenedAt: true },
      }),
      // Un blocage hérité (`heriterLiens`) n'est pas un geste de ce membre.
      getDb().block.findMany({
        where: { blockerId: userId, herite: false },
        select: { blockedId: true, createdAt: true },
      }),
      // Un blocage hérité d'un ancien compte du même appareil ne vise pas ce
      // membre : l'appareil a pu changer de mains (don, revente). Ne pas le lui
      // montrer, ni lui apprendre qu'un ancien compte de cet appareil était bloqué.
      getDb().block.findMany({
        where: { blockedId: userId, herite: false },
        select: { createdAt: true },
      }),
      getDb().report.findMany({
        where: { reporterId: userId },
        select: { reportedId: true, reason: true, status: true, createdAt: true },
      }),
      getDb().report.findMany({
        where: { reportedId: userId },
        select: { reason: true, status: true, createdAt: true },
      }),
      getDb().verificationRequest.findMany({
        where: { userId },
        // `selfieUrl` : l'image envoyée est une donnée du membre, et la route des
        // photos la lui ouvre. Le code lu et l'absence de données d'appareil
        // sont des indices de modération : ils restent privés (spec 012).
        select: { status: true, createdAt: true, resolvedAt: true, selfieUrl: true },
      }),
      getDb().feedback.findMany({
        where: { userId },
        select: { category: true, message: true, status: true, createdAt: true, reply: true, repliedAt: true },
      }),
      getDb().consent.findMany({
        where: { userId },
        // L'adresse IP et le navigateur sont gardés comme preuve (art. 7.1) :
        // le membre a le droit de voir ce qui a été relevé (art. 15). Ils
        // valent `null` une fois la trace effacée par la purge.
        select: { type: true, version: true, given: true, createdAt: true, withdrawnAt: true, ipAddress: true, userAgent: true },
      }),
      // Réponses aux questions de profil (spec 009, FR-013), retirées comprises.
      getDb().profileAnswer.findMany({
        where: { userId },
        select: { questionKey: true, choices: true, text: true, status: true, createdAt: true, updatedAt: true },
      }),
    ]);

    if (!user) {
      return NextResponse.json({ error: 'Utilisateur non trouvé' }, { status: 404 });
    }

    // Le Passage (spec 014, T074). Seulement ce qui est au membre : son avatar,
    // ses propres mots, les pouces qu'il a donnés, le **nombre** de pouces
    // reçus, ses écarts. Jamais le mot d'autrui, jamais qui a donné un pouce.
    // Pour un pouce donné, ni le destinataire, ni `cooptation` (il dirait si
    // le destinataire était candidat, FR-034), ni `motif` (un indice de
    // fraude) : la rencontre et la date suffisent à le retrouver.
    //
    // Candidat : pas de nombre de pouces reçus (V3, décision du 2026-12-07).
    // Deux exports, avant et après une rencontre, rendraient vérifiable un
    // « je te mets un pouce si… » et désigneraient le donneur (P9). Le nombre
    // n'est même pas lu.
    const candidat = !user?.accueilAt;
    const [avatar, messagesEcrits, poucesDonnes, poucesRecus, ecartsFaits] = await Promise.all([
      getDb().avatar.findUnique({ where: { userId }, select: { config: true, phrase: true, updatedAt: true } }),
      getDb().passageMessage.findMany({
        where: { auteurId: userId },
        select: { rencontreId: true, texte: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
      }),
      getDb().passagePouce.findMany({
        where: { donneurId: userId },
        select: { rencontreId: true, createdAt: true },
        orderBy: { createdAt: 'asc' },
      }),
      candidat ? Promise.resolve(null) : getDb().passagePouce.count({ where: { receveurId: userId } }),
      getDb().passageEcart.findMany({
        where: { auteurId: userId, herite: false },
        select: { cibleId: true, createdAt: true },
      }),
    ]);

    const exportData = {
      exportDate: new Date().toISOString(),
      format: 'Libre_RGPD_Portability_v1',
      user,
      profile,
      questionAnswers,
      // E2E public key (the only key material the server ever sees).
      // Without it the user cannot decrypt their exported ciphertexts
      // elsewhere — this is the "key portability" piece of art. 20.
      e2e: {
        publicKey: userKey?.publicKey ?? null,
        keyCreatedAt: userKey?.keyCreatedAt ?? null,
        note: userKey
          ? 'Clé publique de chiffrement E2E. La clé privée reste dans votre navigateur (IndexedDB) et n\'est jamais exportée par le serveur.'
          : 'Aucune clé E2E enregistrée (compte créé avant l\'activation du chiffrement, ou clés jamais initialisées).',
      },
      social: {
        sentLikes,
        receivedLikes,
        matches: [...matchesAsA, ...matchesAsB],
        conversations,
      },
      encounters: {
        initiated: encountersAsA,
        received: encountersAsB,
      },
      moderation: {
        blocksMade,
        blocksReceived,
        reportsMade,
        reportsReceived,
        verificationRequests,
        feedback,
      },
      privacy: {
        consents,
      },
      passage: {
        avatar,
        messagesEcrits,
        poucesDonnes,
        ...(poucesRecus === null ? {} : { poucesRecus }),
        ecartsFaits,
        note: `Les mots du Passage ne sont pas chiffrés : ils sont conservés en clair, puis effacés ${regle('messagesPassage').jours} jours après leur envoi. Seuls tes propres mots figurent ici : ceux des autres personnes leur appartiennent. ${
          poucesRecus === null
            ? "Tant que le reste de Libre ne t'est pas ouvert, le nombre de pouces reçus n'est pas indiqué : il permettrait de deviner qui t'en a donné un."
            : 'Pour les pouces reçus, seul leur nombre est indiqué, jamais qui les a donnés.'
        }`,
      },
      // Note: messages are E2E encrypted and cannot be exported in readable form
      messageContentDisclaimer: 'Le contenu de vos messages est chiffré (colonne "content" de la table "messages") et n\'est pas encore inclus en clair dans cet export. Ce n\'est pas une impossibilité technique : depuis la mise en place du coffre de clés, le service détient de quoi les déchiffrer. C\'est une limite de l\'export, appelée à être levée. Les identifiants de conversation figurent dans la section "social" ci-dessus.',
    };

    return new NextResponse(JSON.stringify(exportData, null, 2), {
      status: 200,
      headers: {
        'Content-Type': 'application/json',
        'Content-Disposition': `attachment; filename="libre_data_export_${userId.slice(0, 8)}.json"`,
      },
    });
  } catch (error) {
    console.error('Data export error:', error);
    return NextResponse.json(
      { error: 'Erreur lors de l\'export des données' },
      { status: 500 },
    );
  }
}