/**
 * Lecture de `Report.passageSnapshot` pour la fiche admin (spec 014, US6).
 *
 * La colonne est un `Json` : on ne lui fait pas confiance au point de la
 * passer telle quelle à l'écran. Une entrée malformée est ignorée plutôt que
 * de casser toute la fiche — le signalement reste lisible sans sa copie.
 * `deMoi` est vu de qui signale ; la fiche est celle de la personne signalée,
 * d'où le renommage en `deQuiSignale`, qui ne se lit pas à l'envers.
 */
export type EchangePassage = { deQuiSignale: boolean; texte: string; at: string };

/** Plafond de lecture, au cas où une ligne aurait été écrite plus large. */
const MAX = 20;

export function lireEchangesPassage(json: unknown): EchangePassage[] {
  if (!Array.isArray(json)) return [];
  const sortie: EchangePassage[] = [];
  for (const e of json) {
    if (!e || typeof e !== 'object') continue;
    const { deMoi, texte, createdAt } = e as Record<string, unknown>;
    if (typeof deMoi !== 'boolean' || typeof texte !== 'string' || typeof createdAt !== 'string') continue;
    sortie.push({ deQuiSignale: deMoi, texte, at: createdAt });
  }
  return sortie.slice(-MAX);
}
