import { NextRequest, NextResponse } from 'next/server';
import { getServerSession } from 'next-auth';
import { getDb } from '@/lib/db';
import { authOptions } from '@/lib/auth';
import { haversineDistance } from '@/lib/geoloc';
import { boundingBox, distanceBucket, type DistanceBucket } from '@/lib/discover-distance';
import { canSeePractices, hasDeclaredIntention } from '@/lib/profile-visibility';
import { veiledPhotoKeys } from '@/lib/photo-veil';
import { rateLimit, limits } from '@/lib/rate-limit';
import { visiblePourAutrui } from '@/lib/fraude/visibilite';
import { exigerAccueil } from '@/lib/passage/acces';

const PAGE_SIZE = 20;
const ONLINE_THRESHOLD_MS = 15 * 60 * 1000;
const MIN_DISTANCE_KM = 1;
const MAX_DISTANCE_KM = 500;

// Curseur composite pour les feeds triés en mémoire (issues #180, #327).
// Contrairement aux tabs paginés par curseur Prisma sur `userId`, ces feeds
// trient sur une valeur qui n'existe pas en base (distance haversine) ou que le
// curseur Prisma suivrait mal : le curseur encode donc la position dans la
// liste triée — (valeur de tri, userId), le userId départageant les ex æquo
// pour un ordre stable. Base64url pour rester opaque côté client.
function encodeCursor(value: number, userId: string): string {
  return Buffer.from(`${value}|${userId}`).toString('base64url');
}

function decodeCursor(cursor: string): { value: number; userId: string } | null {
  try {
    const decoded = Buffer.from(cursor, 'base64url').toString('utf8');
    const sep = decoded.indexOf('|');
    if (sep === -1) return null;
    const value = Number(decoded.slice(0, sep));
    const userId = decoded.slice(sep + 1);
    if (!Number.isFinite(value) || !userId) return null;
    return { value, userId };
  } catch {
    return null;
  }
}

type ProfileWithUser = {
  userId: string;
  bio: string;
  birthDate: Date | null;
  genderIdentity: string;
  orientation: string[];
  interests: string[];
  practices: string[];
  practicesVisibility: string;
  photos: string[];
  lastKnownLat: number;
  lastKnownLng: number;
  user: { id: string; displayName: string; isVerified: boolean; lastActive: Date; lastSeenAt?: Date | null };
};

interface FeedUser {
  userId: string;
  displayName: string;
  bio: string;
  birthDate: Date | null;
  /** Omis pour qui s'est tu (#517) : une clé absente dit « rien à lire »,
   *  une chaîne vide dirait « refusé ». */
  genderIdentity?: string;
  orientation?: string[];
  interests: string[];
  practices?: string[];
  photos: string[];
  isVerified: boolean;
  lastActive: Date;
  distanceKm?: number;
  distanceBucket?: DistanceBucket;
  /** Clés servies floutées à ce lecteur (#330) : l'écran pose le voile
   *  exactement là où le proxy servira le dérivé. */
  veiledPhotos?: string[];
  online: boolean;
  age: number | null;
}

export async function GET(request: NextRequest) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }
    // Spec 014 (sas) : fermé aux candidats, et fermé si la base ne répond pas.
    const refusAccueil = await exigerAccueil(session.user.id);
    if (refusAccueil) return refusAccueil;

    const rl = await rateLimit(`discover:${session.user.id}`, limits.discover.limit, limits.discover.windowMs);
    if (!rl.success) {
      return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
    }

    const userId = session.user.id;
    const { searchParams } = request.nextUrl;
    const tab = searchParams.get('tab') || 'all';
    const cursor = searchParams.get('cursor') || undefined;
    const genderFilter = searchParams.get('gender')?.split(',').filter(Boolean) || [];
    const orientationFilter = searchParams.get('orientation')?.split(',').filter(Boolean) || [];
    const ageMinFilter = parseInt(searchParams.get('ageMin') || '18', 10);
    const ageMaxFilter = parseInt(searchParams.get('ageMax') || '99', 10);
    const interestsFilter = searchParams.get('interests')?.split(',').filter(Boolean) || [];
    const relationshipTypeFilter = searchParams.get('relationshipType')?.split(',').filter(Boolean) || [];

    // Filtre de distance (#327). Paramètre absent = « partout » : on ne retombe
    // pas sur la valeur persistée, parce que « aucun filtre » est un état
    // légitime que le client doit pouvoir exprimer.
    const rawDistance = searchParams.get('distance');
    const parsedDistance = rawDistance !== null ? Number(rawDistance) : NaN;
    const distanceFilterKm = Number.isFinite(parsedDistance)
      ? Math.min(MAX_DISTANCE_KM, Math.max(MIN_DISTANCE_KM, Math.round(parsedDistance)))
      : null;

    // Push filters into the Prisma where clause (issue #147 — previously these
    // were applied client-side after fetch, which broke pagination: the DB
    // returned PAGE_SIZE+1 rows, the JS filter eliminated most, and the user
    // got a sparse feed instead of a full page).
    const now = Date.now();
    const ageMaxBirthDate = new Date(now - ageMaxFilter * 365.25 * 24 * 60 * 60 * 1000);
    const ageMinBirthDate = new Date(now - ageMinFilter * 365.25 * 24 * 60 * 60 * 1000);

    // Profil de la lectrice : position (onglet « À proximité ») et intention.
    // Lu avant le filtre, qui en dépend.
    const myProfile = await getDb().profile.findUnique({ where: { userId } });

    // Intention en miroir (spec 008, research R3) : sans intention déclarée, le
    // filtre est ignoré — sinon filtrer « sérieux » révélerait l'intention
    // voilée de chaque profil renvoyé. Pas d'erreur : rien ne se bloque.
    const intentionFilter = hasDeclaredIntention(myProfile?.relationshipType) ? relationshipTypeFilter : [];

    const filterWhere = {
      ...(genderFilter.length > 0 ? { genderIdentity: { in: genderFilter } } : {}),
      ...(orientationFilter.length > 0 ? { orientation: { hasSome: orientationFilter } } : {}),
      ...(interestsFilter.length > 0 ? { interests: { hasSome: interestsFilter } } : {}),
      // Strict comme l'orientation : un profil qui n'a rien déclaré sort du
      // feed dès que le filtre est actif (#409).
      ...(intentionFilter.length > 0 ? { relationshipType: { hasSome: intentionFilter } } : {}),
      // Un profil sans date de naissance reste visible (#345) : en SQL, NULL ne
      // satisfait aucun intervalle, et bouger le curseur d'un cran effaçait en
      // silence tous les profils incomplets — la majorité au lancement.
      ...(ageMinFilter > 18 || ageMaxFilter < 99
        ? { OR: [{ birthDate: { gte: ageMaxBirthDate, lte: ageMinBirthDate } }, { birthDate: null }] }
        : {}),
    };

    const hasGeoloc = !!myProfile && !(myProfile.lastKnownLat === 0 && myProfile.lastKnownLng === 0);

    // Get blocked user IDs
    const blocks = await getDb().block.findMany({
      where: { OR: [{ blockerId: userId }, { blockedId: userId }] },
      select: { blockerId: true, blockedId: true },
    });
    const blockedIds = new Set<string>();
    for (const b of blocks) {
      blockedIds.add(b.blockerId === userId ? b.blockedId : b.blockerId);
    }

    // Get already-liked user IDs
    const likes = await getDb().like.findMany({
      where: { likerId: userId },
      select: { likedId: true },
    });
    const likedIds = new Set(likes.map((l) => l.likedId));

    // Matches du lecteur : seule clé qui ouvre les champs réservés (#328).
    // Un match implique un like, donc ces profils sont en pratique déjà hors
    // du feed — la règle est appliquée quand même, pour ne pas dépendre d'une
    // exclusion qui pourrait changer.
    const matches = await getDb().match.findMany({
      where: { OR: [{ userA: userId }, { userB: userId }] },
      select: { userA: true, userB: true },
    });
    const matchedIds = new Set(matches.map((m) => (m.userA === userId ? m.userB : m.userA)));

    const excludeIds = [...blockedIds, ...likedIds];

    // Build base where clause: exclude self, banned, invisible, blocked, already-liked
    // + push DB-side filters (issue #147: gender, orientation, age, interests
    // are now in the Prisma where clause, not filtered client-side).
    const baseWhere = {
      user: {
        id: { not: userId },
        // Ni banni, ni en retrait (spec 006).
        ...visiblePourAutrui,
      },
      invisibleMode: false,
      userId: { notIn: excludeIds },
      ...filterWhere,
    };

    // Préfiltre géographique poussé dans SQL : la bounding box borne ce que la
    // base remonte, la haversine exacte affine ensuite en mémoire (cf.
    // `discover-distance`). Sans elle, filtrer par distance obligerait à
    // charger tous les profils géolocalisés à chaque page.
    const geoWhere = (km: number) => {
      const box = boundingBox(myProfile!.lastKnownLat, myProfile!.lastKnownLng, km);
      return {
        lastKnownLat: { not: 0, gte: box.latMin, lte: box.latMax },
        lastKnownLng: { not: 0, gte: box.lngMin, lte: box.lngMax },
      };
    };

    const profileInclude = {
      user: { select: { id: true, displayName: true, isVerified: true, lastActive: true, lastSeenAt: true } },
    } as const;

    const onlineThreshold = new Date(now - ONLINE_THRESHOLD_MS);

    /** Distance exacte en km entre le viewer et un profil — null si l'un des
     *  deux n'a pas de géoloc, auquel cas on n'affiche rien plutôt qu'un zéro
     *  trompeur. */
    const distanceKmTo = (p: ProfileWithUser): number | null => {
      if (!hasGeoloc || (p.lastKnownLat === 0 && p.lastKnownLng === 0)) return null;
      return haversineDistance(
        myProfile!.lastKnownLat, myProfile!.lastKnownLng,
        p.lastKnownLat, p.lastKnownLng,
      ) / 1000;
    };

    /**
     * Sérialisation d'un profil pour le feed.
     *
     * `exactDistanceKm` n'est passé que par le segment « À proximité », où
     * l'utilisateur a explicitement demandé de la géo. Partout ailleurs, seule
     * une tranche large sort de l'API (#327) : c'est le serveur qui arrondit,
     * pas l'affichage — un kilométrage précis dans le JSON resterait lisible
     * dans l'onglet réseau et rendrait la garde anti-trilatération décorative.
     */
    const toFeedUser = (p: ProfileWithUser, exactDistanceKm?: number): FeedUser => {
      const km = exactDistanceKm ?? distanceKmTo(p);
      return {
        userId: p.userId,
        displayName: p.user.displayName,
        bio: p.bio,
        birthDate: p.birthDate,
        // Omission, pas une valeur vide : la fiche d'autrui ne livre pas le
        // silence d'un membre au JSON (une chaîne vide dirait « refusé »,
        // une clé absente « rien à lire » — #517, le patron de la fiche
        // publique). Les cartes n'affichent de toute façon jamais le champ.
        ...(p.genderIdentity ? { genderIdentity: p.genderIdentity } : {}),
        ...(p.orientation.length > 0 ? { orientation: p.orientation } : {}),
        interests: p.interests,
        // Pratiques : réservées aux matches par défaut (#328). Clé omise, pas
        // tableau vide — « tu n'y as pas accès » et « cette personne n'en a
        // renseigné aucune » ne sont pas la même information.
        ...(canSeePractices({
          visibility: p.practicesVisibility,
          isSelf: false,
          isMatched: matchedIds.has(p.userId),
        })
          ? { practices: p.practices }
          : {}),
        photos: p.photos,
        isVerified: p.user.isVerified,
        lastActive: p.user.lastActive,
        online: p.user.lastActive >= onlineThreshold,
        ...(exactDistanceKm !== undefined
          ? { distanceKm: exactDistanceKm < 1 ? 1 : Math.round(exactDistanceKm) }
          : km !== null
            ? { distanceBucket: distanceBucket(km) }
            : {}),
        age: p.birthDate
          ? Math.floor((Date.now() - p.birthDate.getTime()) / (365.25 * 24 * 60 * 60 * 1000))
          : null,
      };
    };

    let profiles: FeedUser[] = [];

    // Pagination des feeds triés en mémoire (« À proximité », et « Pour toi »
    // filtré par distance) : quand elle est renseignée (non-null), elle prime
    // sur la pagination générique par curseur userId.
    let inMemoryPagination: { nextCursor: string | null } | null = null;

    /**
     * Découpe une liste déjà triée avec le curseur composite (#180) : ne garde
     * que ce qui vient strictement APRÈS la position encodée, puis coupe à
     * PAGE_SIZE. Curseur absent/illisible → page 1 (dégradation douce).
     */
    function paginateSorted<T extends { sortValue: number; userId: string }>(
      sorted: T[],
      direction: 'asc' | 'desc',
    ): { items: T[]; nextCursor: string | null } {
      const decoded = cursor ? decodeCursor(cursor) : null;
      const after = decoded
        ? sorted.filter((item) =>
            direction === 'asc'
              ? item.sortValue > decoded.value ||
                (item.sortValue === decoded.value && item.userId > decoded.userId)
              : item.sortValue < decoded.value ||
                (item.sortValue === decoded.value && item.userId > decoded.userId),
          )
        : sorted;

      // On lit PAGE_SIZE+1 pour savoir s'il reste une page suivante.
      const pagePlus = after.slice(0, PAGE_SIZE + 1);
      const items = pagePlus.slice(0, PAGE_SIZE);
      const last = items[items.length - 1];
      return {
        items,
        nextCursor: pagePlus.length > PAGE_SIZE && last
          ? encodeCursor(last.sortValue, last.userId)
          : null,
      };
    }

    if (tab === 'online') {
      const dbProfiles = await getDb().profile.findMany({
        where: {
          ...baseWhere,
          user: { ...baseWhere.user, lastActive: { gte: onlineThreshold } },
        },
        include: profileInclude,
        take: PAGE_SIZE + 1,
        ...(cursor ? { skip: 1, cursor: { userId: cursor } } : {}),
        orderBy: { user: { lastActive: 'desc' } },
      });

      profiles = dbProfiles.map((p) => toFeedUser(p));
    } else if (tab === 'nearby') {
      if (!myProfile || !hasGeoloc) {
        return NextResponse.json({ users: [], nextCursor: null, reason: 'geoloc_required' });
      }
      // Un seul contrôle de distance dans l'app : pas de filtre = « partout »,
      // ici aussi. Le segment trie par distance croissante, donc « partout » ne
      // noie personne — les plus proches restent en tête. Les comptes qui
      // avaient réglé un rayon serré le retrouvent : la migration a recopié
      // `maxDistanceKm` dans `searchDistanceKm` quand il n'était pas au défaut.
      // « Partout » veut dire sans plafond (#344) : un rayon caché de 500 km
      // excluait sans un mot le premier inscrit outre-mer ou frontalier.
      const maxDist = distanceFilterKm ?? Infinity;
      const candidates = await getDb().profile.findMany({
        where: {
          ...baseWhere,
          ...(distanceFilterKm !== null
            ? geoWhere(distanceFilterKm)
            : { lastKnownLat: { not: 0 }, lastKnownLng: { not: 0 } }),
        },
        include: profileInclude,
      });

      const withDistance = candidates
        .map((p) => ({ profile: p, distanceKm: distanceKmTo(p) ?? Infinity }))
        .filter(({ distanceKm }) => Number.isFinite(distanceKm) && distanceKm <= maxDist)
        // Tri stable : distance croissante puis userId, pour que le curseur
        // (distance, userId) découpe la liste sans doublon ni trou (issue #180).
        .sort((a, b) =>
          a.distanceKm - b.distanceKm ||
          (a.profile.userId < b.profile.userId ? -1 : a.profile.userId > b.profile.userId ? 1 : 0),
        )
        .map((item) => ({ ...item, sortValue: item.distanceKm, userId: item.profile.userId }));

      const page = paginateSorted(withDistance, 'asc');
      inMemoryPagination = { nextCursor: page.nextCursor };
      profiles = page.items.map(({ profile: p, distanceKm }) => toFeedUser(p, distanceKm));
    } else {
      // tab === 'all' — « Pour toi », avec ou sans filtre de distance.
      //
      // Les visages d'abord (spec 005, FR-022) : un profil avec photo passe
      // avant un profil sans, puis l'activité récente départage. Personne
      // n'est masqué. Prisma ne trie pas sur la longueur d'un tableau, et la
      // distance n'existe pas en base : on charge donc les candidats du
      // `where` (bornés par la bbox quand il y a un filtre), on trie en
      // mémoire et on pagine avec le curseur composite (sortValue, userId)
      // déjà utilisé par « À proximité » (#180, #327). Un filtrage post-fetch
      // rendrait des pages creuses (#147) ; ici la page est découpée après le
      // tri complet.
      //
      // Limite connue : au-delà de quelques milliers de profils, remplacer par
      // une colonne `hasPhoto` maintenue par les routes photos et un
      // `orderBy` Prisma.
      const withDistance = distanceFilterKm !== null && hasGeoloc;
      const candidates = await getDb().profile.findMany({
        where: withDistance ? { ...baseWhere, ...geoWhere(distanceFilterKm) } : baseWhere,
        include: profileInclude,
      });

      // sortValue reste un nombre pour que le curseur composite fonctionne
      // tel quel : la photo pèse plus que n'importe quelle date.
      const PHOTO_WEIGHT = 2 ** 53;
      const sorted = candidates
        .map((p) => ({ profile: p, distanceKm: withDistance ? (distanceKmTo(p) ?? Infinity) : 0 }))
        .filter(({ distanceKm }) => !withDistance || distanceKm <= distanceFilterKm)
        .map((item) => ({
          ...item,
          // #498 : le jour de visite compte, `lastActive` ne bouge qu'à une écriture.
          sortValue: (item.profile.photos.length > 0 ? PHOTO_WEIGHT : 0)
            + Math.max(item.profile.user.lastSeenAt?.getTime() ?? 0, item.profile.user.lastActive.getTime()),
          userId: item.profile.userId,
        }))
        .sort((a, b) =>
          b.sortValue - a.sortValue ||
          (a.userId < b.userId ? -1 : a.userId > b.userId ? 1 : 0),
        );

      const page = paginateSorted(sorted, 'desc');
      inMemoryPagination = { nextCursor: page.nextCursor };
      profiles = page.items.map(({ profile: p }) => toFeedUser(p));
    }

    // Pagination: we fetched PAGE_SIZE+1, if we have more than PAGE_SIZE there's a next page
    // (issue #147: filters are now in the DB query, so profiles is already filtered).
    // Pour les feeds triés en mémoire (#180, #327), le découpage est déjà fait
    // dans la branche : on prend leur curseur composite.
    const users = profiles.slice(0, PAGE_SIZE);
    const nextCursor = inMemoryPagination
      ? inMemoryPagination.nextCursor
      : profiles.length > PAGE_SIZE && users.length > 0
        ? users[users.length - 1].userId
        : null;

    // Voile des photos sensibles (#330) : une seule requête pour tout le lot —
    // vingt profils × six photos feraient un N+1 sur le chemin le plus chaud.
    // On calcule ici plutôt que dans `toFeedUser`, qui est synchrone.
    const veiled = new Set(
      await veiledPhotoKeys({
        keys: users.flatMap((u) => u.photos),
        viewerThreshold: myProfile?.photoSensitivityOptIn,
        isOwner: false,
      }),
    );
    for (const u of users) {
      u.veiledPhotos = u.photos.filter((k) => veiled.has(k));
    }

    // issue #137: distinguish "geoloc active but nobody nearby" from other empty tabs,
    // so the frontend doesn't show a generic empty state when geoloc is the real blocker.
    // #327 étend la distinction au feed « Pour toi » : vidé par le filtre de
    // distance, ou filtre posé sans géoloc — auquel cas le filtre ne peut pas
    // s'appliquer et le feed part sans lui, ce que l'UI doit pouvoir dire.
    if (tab === 'nearby' && users.length === 0) {
      return NextResponse.json({ users, nextCursor, reason: 'empty_feed' });
    }
    if (tab !== 'nearby' && distanceFilterKm !== null && !hasGeoloc) {
      return NextResponse.json({ users, nextCursor, reason: 'geoloc_required' });
    }
    if (tab !== 'nearby' && distanceFilterKm !== null && users.length === 0) {
      return NextResponse.json({ users, nextCursor, reason: 'empty_feed' });
    }

    return NextResponse.json({ users, nextCursor });
  } catch (error) {
    console.error('Discover error:', error);
    return NextResponse.json(
      { error: 'Une erreur est survenue, veuillez réessayer' },
      { status: 500 },
    );
  }
}
