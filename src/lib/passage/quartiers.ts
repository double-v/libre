/** Squelette (T016, rouge attendu) : positions brutes, ni maille, ni mélange, ni plafond. Remplacé par T017. */
import { haversineDistance } from '@/lib/geoloc';
export const PALIERS = ['tout_pres', 'ville', 'departement', 'region', 'plus_loin'] as const;
export type Palier = (typeof PALIERS)[number];
export const MAX_VOISINS = 60;
export type Position = { lat: number; lng: number } | null | undefined;
export function palierPourDistance(km: number): Palier {
  if (km <= 10) return 'tout_pres';
  if (km <= 30) return 'ville';
  if (km <= 80) return 'departement';
  if (km <= 200) return 'region';
  return 'plus_loin';
}
export function palierEntre(a: Position, b: Position): Palier {
  if (!a || !b) return 'plus_loin';
  return palierPourDistance(haversineDistance(a.lat, a.lng, b.lat, b.lng) / 1000);
}
export function repartir<T extends { position: Position }>(moi: Position, voisins: readonly T[], alea: () => number) {
  void alea;
  return PALIERS.map((palier) => ({ palier, voisins: voisins.filter((v) => palierEntre(moi, v.position) === palier) }));
}
