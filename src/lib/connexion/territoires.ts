/**
 * La France en boîtes (spec 013, R4). Un point dans l'une d'elles est en
 * France, quel que soit le nom de pays envoyé par le client.
 *
 * Des boîtes et non des frontières : l'indice est faible, et une boîte qui
 * déborde chez un voisin ne fait que le taire. Les grandes villes proches
 * (Bruxelles, Genève, Lausanne, Luxembourg) restent dehors.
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

/** Codes ISO des territoires français, ramenés à `FR` côté connexion. */
export const CODES_OUTRE_MER: ReadonlySet<string> = new Set(['RE', 'GP', 'MQ', 'GF', 'YT', 'PM', 'BL', 'MF', 'WF', 'PF', 'NC', 'TF']);

export function enFrance(lat: number, lng: number): boolean {
  return BOITES_FRANCE.some((z) => lat >= z.sud && lat <= z.nord && lng >= z.ouest && lng <= z.est);
}
