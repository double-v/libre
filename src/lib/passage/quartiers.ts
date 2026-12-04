/**
 * Quartiers du Passage (spec 014, R5) — logique pure.
 *
 * Le Passage ne montre jamais de distance : seulement un palier (Tout près,
 * Dans ta ville, Ton département, Ta région, Plus loin). Deux parades contre
 * la trilatération (P11, P12) :
 *
 * - **maille de 0,1°** (≈ 8 à 11 km) : les deux positions sont ramenées au
 *   centre de leur maille avant le calcul. Un attaquant qui déplace sa propre
 *   position n'apprend rien tant qu'il reste dans sa maille, et les paliers
 *   larges multiplient l'incertitude ;
 * - **ordre aléatoire** dans chaque palier, rebrassé à chaque visite : l'ordre
 *   ne classe pas les voisins par distance.
 *
 * Pas de PostGIS : ~110 actifs, un seul `findMany`, puis ce calcul en mémoire.
 */
import { haversineDistance } from '@/lib/geoloc';

export const PALIERS = ['tout_pres', 'ville', 'departement', 'region', 'plus_loin'] as const;
export type Palier = (typeof PALIERS)[number];

/** Bornes hautes incluses, en km. Au-delà de la dernière : `plus_loin`. */
const BORNES_KM: readonly [Palier, number][] = [
  ['tout_pres', 10],
  ['ville', 30],
  ['departement', 80],
  ['region', 200],
];

/** Échantillon par visite : un écran vivant, pas un annuaire. */
export const MAX_VOISINS = 60;

/** Mailles par degré : 10, soit une maille de 0,1°. */
const MAILLES_PAR_DEGRE = 10;

export type Position = { lat: number; lng: number } | null | undefined;

export function palierPourDistance(km: number): Palier {
  for (const [palier, borne] of BORNES_KM) if (km <= borne) return palier;
  return 'plus_loin';
}

/**
 * Centre de la maille [k × 0,1 ; (k + 1) × 0,1[. Le petit epsilon range
 * 48,80 (stocké 48,7999…) dans la maille de 48,8, comme on l'écrit.
 * Une position absente, non finie ou hors bornes vaut absente.
 */
function centreDeMaille(p: Position): { lat: number; lng: number } | null {
  if (!p || !Number.isFinite(p.lat) || !Number.isFinite(p.lng)) return null;
  if (Math.abs(p.lat) > 90 || Math.abs(p.lng) > 180) return null;
  const centre = (x: number) => (Math.floor(x * MAILLES_PAR_DEGRE + 1e-9) + 0.5) / MAILLES_PAR_DEGRE;
  return { lat: centre(p.lat), lng: centre(p.lng) };
}

export function palierEntre(a: Position, b: Position): Palier {
  const ca = centreDeMaille(a);
  const cb = centreDeMaille(b);
  if (!ca || !cb) return 'plus_loin';
  return palierPourDistance(haversineDistance(ca.lat, ca.lng, cb.lat, cb.lng) / 1000);
}

/** Tirage uniforme dans [0, 1[ par le générateur cryptographique. */
function aleaSur(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
}

/** Fisher–Yates, sur une copie. */
function melanger<T>(liste: readonly T[], alea: () => number): T[] {
  const out = [...liste];
  for (let i = out.length - 1; i > 0; i--) {
    const j = Math.floor(alea() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

export type Quartier<V> = { palier: Palier; voisins: V[] };

/**
 * Range les voisins par palier, mélange chaque palier et garde au plus
 * `MAX_VOISINS` voisins, paliers proches d'abord. La position est retirée de
 * chaque voisin : rien d'autre que le palier ne sort d'ici. Les cinq paliers
 * sont toujours présents, dans l'ordre, éventuellement vides.
 *
 * `alea` sert aux tests (graine) ; en production, le générateur crypto.
 */
export function repartir<T extends { position: Position }>(
  moi: Position,
  voisins: readonly T[],
  alea: () => number = aleaSur,
): Quartier<Omit<T, 'position'>>[] {
  const groupes = new Map<Palier, Omit<T, 'position'>[]>(PALIERS.map((p) => [p, []]));
  for (const { position, ...reste } of voisins) {
    groupes.get(palierEntre(moi, position))!.push(reste);
  }
  let place = MAX_VOISINS;
  return PALIERS.map((palier) => {
    const pris = melanger(groupes.get(palier)!, alea).slice(0, place);
    place -= pris.length;
    return { palier, voisins: pris };
  });
}
