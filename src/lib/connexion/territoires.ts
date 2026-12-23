/**
 * La France en boîtes (spec 013, R4). Un point dans l'une d'elles est en
 * France, quel que soit le nom de pays envoyé par le client.
 *
 * Des boîtes et non des frontières : elles débordent chez les voisins. Classer
 * « FR » une personne de Gand ou de Bâle lui vaudrait un indice à tort à chaque
 * connexion depuis chez elle. D'où `ZONES_FRONTIERE`, où les coordonnées seules
 * ne concluent pas, et `CODES_VOISINS`, que `paysVille` croit dans une boîte.
 *
 * Le remplissage SQL de la migration `20261223150000_indices_connexion`
 * reprend ces boîtes ; `tests/integration/indices-013.test.ts` vérifie
 * l'accord. Une boîte modifiée ici ne modifie jamais cette migration.
 */
export interface Boite {
  nom: string;
  sud: number;
  nord: number;
  ouest: number;
  est: number;
}

const b = (nom: string, sud: number, nord: number, ouest: number, est: number): Boite => ({ nom, sud, nord, ouest, est });

export const BOITES_FRANCE: readonly Boite[] = [
  b('Nord et Pas-de-Calais', 49.9, 51.15, 1.4, 4.25),
  b('Pointe des Ardennes', 49.7, 50.2, 4.2, 4.95),
  b('Moitié nord', 47.4, 50.1, -5.3, 5.9),
  b('Lorraine et Alsace', 47.4, 49.55, 5.8, 8.3),
  b('Franche-Comté', 46.7, 47.5, -4, 6.7),
  b('Centre-ouest et Jura', 45, 46.75, -3, 6.1),
  b('Chablais', 46.1, 46.45, 6.2, 6.85),
  b('Savoie et Rhône', 43.9, 46.17, -2, 7.05),
  b('Sud', 42.95, 45, -1.85, 7.15),
  b('Alpes-Maritimes', 43.4, 44.4, 6.9, 7.55),
  b('Pyrénées', 42.6, 43.1, -0.7, 3.25),
  b('Roussillon et Cerdagne', 42.3, 42.7, 1.7, 3.25),
  b('Corse', 41.3, 43.1, 8.5, 9.6),
  b('Guadeloupe', 15.8, 16.6, -61.9, -60.9),
  b('Martinique', 14.35, 14.95, -61.3, -60.75),
  b('Guyane', 2, 5.9, -54.7, -51.5),
  b('La Réunion', -21.5, -20.8, 55.1, 55.95),
  b('Mayotte', -13.1, -12.55, 44.95, 45.4),
  b('Saint-Pierre-et-Miquelon', 46.7, 47.2, -56.5, -56.1),
  b('Saint-Barthélemy', 17.85, 18, -62.95, -62.75),
  b('Saint-Martin', 18, 18.15, -63.2, -62.95),
  b('Wallis-et-Futuna', -14.45, -13.15, -178.25, -176.05),
  b('Polynésie française', -28, -7.7, -155, -134),
  b('Nouvelle-Calédonie', -23, -19.3, 163, 168.5),
  b('Kerguelen', -50.2, -48.4, 68.4, 70.7),
  b('Crozet', -46.6, -45.9, 50, 52.5),
  b('Saint-Paul et Amsterdam', -38.9, -37.7, 77.4, 77.7),
];

/** Parties des boîtes qui débordent chez un voisin : sans nom de pays, on s'abstient. */
export const ZONES_FRONTIERE: readonly Boite[] = [
  b('Belgique, Tournai à Gand', 50.4, 51.15, 3.2, 4.25),
  b('Belgique, Ypres', 50.73, 51.15, 2.6, 3.3),
  b('Belgique, Chimay', 49.95, 50.2, 4.2, 4.6),
  b('Belgique, Bouillon', 49.72, 50.1, 4.97, 5.9),
  b('Belgique, Arlon', 49.57, 50.1, 5.4, 5.9),
  b('Luxembourg, Esch', 49.48, 49.55, 5.93, 6.4),
  b('Allemagne, Sarre', 49.2, 49.55, 6.55, 8.3),
  b('Allemagne, Palatinat', 49.07, 49.2, 7.7, 8.3),
  b('Allemagne, Rastatt', 48.75, 48.93, 8.05, 8.3),
  b('Allemagne, Kehl', 48.5, 48.75, 7.8, 8.3),
  b('Allemagne, Fribourg', 47.4, 48.5, 7.6, 8.3),
  b('Suisse, Bâle', 47.4, 47.585, 7.3, 8.3),
  b('Suisse, Porrentruy', 47.4, 47.5, 6.95, 7.3),
  b('Suisse, Val-de-Travers', 46.7, 46.95, 6.45, 6.7),
  b('Suisse, Vallorbe', 46.7, 46.8, 6.35, 6.7),
  b('Suisse, Nyon', 46.21, 46.45, 6.08, 6.45),
  b('Suisse, sud de Genève', 46.13, 46.2, 6.05, 6.2),
  b('Italie, Courmayeur', 45.6, 45.85, 6.9, 7.05),
  b('Italie, Suse', 44.85, 45.2, 6.68, 7.15),
  b('Italie, Piémont', 44.2, 45, 6.95, 7.15),
  b('Italie, Coni', 44.15, 44.4, 7, 7.55),
  b('Monaco', 43.72, 43.75, 7.4, 7.44),
  b('Espagne, Navarre', 42.95, 43.35, -1.85, -1.4),
  b('Espagne, Val d’Aran', 42.6, 42.78, -0.7, 0.9),
  b('Andorre', 42.6, 42.66, 1.4, 1.75),
  b('Espagne, Cerdagne', 42.3, 42.45, 1.7, 2.1),
  b('Espagne, La Jonquera', 42.3, 42.425, 2.1, 3.25),
  b('Jersey et Guernesey', 49.1, 49.8, -2.75, -1.95),
  b('Cornouailles', 49.85, 50.15, -5.3, -4),
  b('Sint Maarten', 18, 18.045, -63.2, -62.95),
  b('Suriname', 2, 5.9, -54.7, -54.04),
  b('Brésil, Oiapoque', 2, 3.87, -51.85, -51.5),
];

export const CODES_VOISINS: ReadonlySet<string> = new Set(['BE', 'LU', 'DE', 'CH', 'IT', 'MC', 'ES', 'AD', 'GB', 'JE', 'GG', 'SX', 'SR', 'BR']);

/** Codes ISO des territoires français, ramenés à `FR` côté connexion. */
export const CODES_OUTRE_MER: ReadonlySet<string> = new Set(['RE', 'GP', 'MQ', 'GF', 'YT', 'PM', 'BL', 'MF', 'WF', 'PF', 'NC', 'TF']);

const dans = (zones: readonly Boite[], lat: number, lng: number) =>
  zones.some((z) => lat >= z.sud && lat <= z.nord && lng >= z.ouest && lng <= z.est);

/** Dans une boîte, débordements compris. */
export function dansUneBoite(lat: number, lng: number): boolean {
  return dans(BOITES_FRANCE, lat, lng);
}

/** Sûrement en France, sur la seule foi des coordonnées. */
export function enFrance(lat: number, lng: number): boolean {
  return dansUneBoite(lat, lng) && !dans(ZONES_FRONTIERE, lat, lng);
}
