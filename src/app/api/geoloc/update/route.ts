import { NextResponse, after } from 'next/server';
import { getServerSession } from 'next-auth';
import { getDb } from '@/lib/db';
import { authOptions } from '@/lib/auth';
import { geolocUpdateSchema } from '@/lib/validators';
import { haversineDistance, roundDistance, isWithinRadius } from '@/lib/geoloc';
import { rateLimit, limits } from '@/lib/rate-limit';
import { estVisible } from '@/lib/fraude/visibilite';
import { exigerAccueil } from '@/lib/passage/acces';
import { paysVille } from '@/lib/connexion/pays';
import { reevaluerPays } from '@/lib/connexion/indices';

const CROSSING_RADIUS_M = 500;
const CROSSING_COOLDOWN_H = 24;

export async function POST(request: Request) {
  try {
    const session = await getServerSession(authOptions);
    if (!session?.user?.id) {
      return NextResponse.json({ error: 'Unauthorized' }, { status: 401 });
    }

    const rl = await rateLimit(`geoloc:${session.user.id}`, limits.geoloc.limit, limits.geoloc.windowMs);
    if (!rl.success) {
      return NextResponse.json({ error: 'rate_limited' }, { status: 429 });
    }

    const body = await request.json();
    const parsed = geolocUpdateSchema.safeParse(body);

    if (!parsed.success) {
      return NextResponse.json(
        { error: 'Validation failed', details: parsed.error.flatten().fieldErrors },
        { status: 400 },
      );
    }

    const { latitude, longitude } = parsed.data;
    const userId = session.user.id;

    // Round coordinates to 2 decimal places (~1km precision) before storing.
    // This prevents exact-location doxxing while keeping enough precision
    // for a dating app's nearby feature. (issue #153)
    const safeLat = Math.round(latitude * 100) / 100;
    const safeLng = Math.round(longitude * 100) / 100;

    // Check invisible mode — don't store geoloc if user is invisible (#153)
    const existingProfile = await getDb().profile.findUnique({ where: { userId } });
    if (existingProfile?.invisibleMode) {
      return NextResponse.json({ throttled: true, invisible: true });
    }

    // Throttle: don't update geoloc more than once per 10 minutes (#153).
    // Uniquement sur lastGeolocAt : retomber sur updatedAt jetait en silence
    // la toute première position d'un profil édité < 10 min avant (onboarding,
    // filtres de Découvrir), avec un 200 que le client ne distinguait pas (#400).
    const lastGeolocAt = existingProfile?.lastGeolocAt;
    if (lastGeolocAt) {
      const sinceLastUpdate = Date.now() - new Date(lastGeolocAt).getTime();
      if (sinceLastUpdate < 10 * 60 * 1000) {
        return NextResponse.json({ throttled: true });
      }
    }

    const pays = paysVille({ lat: safeLat, lng: safeLng });
    await getDb().profile.upsert({
      where: { userId },
      // « La dernière source qui parle » (spec 004) : l'appareil reprend la
      // main sur une ville saisie à la main, et le libellé privé s'efface.
      update: { lastKnownLat: safeLat, lastKnownLng: safeLng, lastGeolocAt: new Date(), positionSource: 'device', cityLabel: null, paysVille: pays },
      create: {
        userId,
        lastKnownLat: safeLat,
        lastKnownLng: safeLng,
        lastGeolocAt: new Date(),
        positionSource: 'device',
        cityLabel: null,
        paysVille: pays,
      },
    });
    after(() => reevaluerPays(userId));

    // Spec 014 (sas) : un candidat enregistre sa position (le Passage en tire
    // ses quartiers), mais ne croise personne : aucun croisement créé, aucun
    // identifiant renvoyé. Fermé aussi si la base ne répond pas.
    if (await exigerAccueil(userId)) {
      return NextResponse.json({ crossings: [] }, { status: 200 });
    }

    // Fetch all other users with non-default positions
    const otherProfiles = await getDb().profile.findMany({
      where: {
        userId: { not: userId },
        lastKnownLat: { not: 0 },
        lastKnownLng: { not: 0 },
      },
      include: { user: true },
    });

    // Check for blocks involving the current user
    const blocks = await getDb().block.findMany({
      where: {
        OR: [
          { blockerId: userId },
          { blockedId: userId },
        ],
      },
      select: { blockerId: true, blockedId: true },
    });

    const blockedIds = new Set<string>();
    for (const b of blocks) {
      blockedIds.add(b.blockerId === userId ? b.blockedId : b.blockerId);
    }

    const crossings: string[] = [];
    const cutoff = new Date(Date.now() - CROSSING_COOLDOWN_H * 60 * 60 * 1000);

    // Step 1: filter candidates locally (in-app, no extra query per profile)
    const candidates: { otherUserId: string; distanceM: number }[] = [];
    for (const otherProfile of otherProfiles) {
      const otherUserId = otherProfile.userId;

      // Ni banni, ni en retrait (spec 006) : pas de croisement enregistré.
      if (!estVisible(otherProfile.user)) continue;

      // Skip invisible users — they are not visible to others
      if (otherProfile.invisibleMode) continue;

      // Skip blocked users
      if (blockedIds.has(otherUserId)) continue;

      // Check proximity
      const distanceM = haversineDistance(
        latitude,
        longitude,
        otherProfile.lastKnownLat,
        otherProfile.lastKnownLng,
      );

      if (!isWithinRadius(latitude, longitude, otherProfile.lastKnownLat, otherProfile.lastKnownLng, CROSSING_RADIUS_M / 1000)) {
        continue;
      }

      candidates.push({ otherUserId, distanceM });
    }

    // Step 2: one findMany to fetch all existing encounters in the cooldown window
    // for the (userId, candidates) pairs — replaces N findFirst calls
    if (candidates.length > 0) {
      const candidateIds = candidates.map((c) => c.otherUserId);
      const existingEncounters = await getDb().encounter.findMany({
        where: {
          OR: [
            { userA: userId, userB: { in: candidateIds }, happenedAt: { gte: cutoff } },
            { userB: userId, userA: { in: candidateIds }, happenedAt: { gte: cutoff } },
          ],
        },
        select: { userA: true, userB: true },
      });

      // Build a set of "other user ids" that already have a recent encounter
      const alreadyEncountered = new Set<string>();
      for (const e of existingEncounters) {
        alreadyEncountered.add(e.userA === userId ? e.userB : e.userA);
      }

      // Step 3: one createMany for the new encounters — replaces N create calls
      const newEncounters = candidates
        .filter((c) => !alreadyEncountered.has(c.otherUserId))
        .map((c) => ({
          userA: userId,
          userB: c.otherUserId,
          latitude: safeLat,
          longitude: safeLng,
          distanceM: roundDistance(c.distanceM),
        }));

      if (newEncounters.length > 0) {
        await getDb().encounter.createMany({
          data: newEncounters,
        });
      }

      for (const c of candidates) {
        if (!alreadyEncountered.has(c.otherUserId)) {
          crossings.push(c.otherUserId);
        }
      }
    }

    return NextResponse.json({ crossings }, { status: 200 });
  } catch (error) {
    console.error('Geoloc update error:', error);
    return NextResponse.json(
      { error: 'Une erreur est survenue, veuillez réessayer' },
      { status: 500 },
    );
  }
}