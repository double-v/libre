/**
 * Indice de sociabilité du Passage (spec 014, US5, FR-038, securite.md P25).
 *
 * Trois niveaux de mots, pour qu'un modérateur lise d'un coup d'œil comment
 * un membre vit le Passage : une aide à la lecture, jamais un jugement ni une
 * clé d'accueil. Dérivé à la lecture des agrégats de la fiche, jamais stocké,
 * donc jamais désynchronisé. Importé sous `/api/admin` seulement (garde de
 * fichiers dans `city-label-never-leaks`).
 *
 * Bornes choisies pour la petite échelle de Libre (la rue calme est le cas
 * nominal) : un seul échange suivi suffit à sortir de « discret » ; il en
 * faut plusieurs, et des pouces reçus, pour « chaleureux ». Les pouces reçus
 * comptent tous, cooptation ou non : `verifies` est une mise en valeur
 * comprise dans le total, pas une part en plus.
 */
export type Sociabilite = 'discret' | 'regulier' | 'chaleureux';

export type AgregatsSociabilite = {
  rencontres: number;
  poucesRecus: { cooptation: number; verifies: number; autres: number };
  poucesDonnes: number;
};

export function sociabilite(a: AgregatsSociabilite): Sociabilite {
  const recus = a.poucesRecus.cooptation + a.poucesRecus.autres;
  if (a.rencontres >= 3 && recus >= 3) return 'chaleureux';
  if (a.rencontres >= 2 || recus >= 1 || a.poucesDonnes >= 1) return 'regulier';
  return 'discret';
}

/** Libellés de la fiche admin, accordés au mot « Sociabilité », jamais à la personne. */
export const LIBELLES_SOCIABILITE: Record<Sociabilite, string> = {
  discret: 'Discrète',
  regulier: 'Régulière',
  chaleureux: 'Chaleureuse',
};

/** Les signaux de fiabilité propres au Passage (R9), dans l'ordre de cette liste. */
export const TYPES_SIGNAL_PASSAGE = ['pouce_empreinte', 'pouces_anneau'] as const;

export function signauxDuPassage(types: readonly string[]): string[] {
  const presents = new Set(types);
  return TYPES_SIGNAL_PASSAGE.filter((t) => presents.has(t));
}
