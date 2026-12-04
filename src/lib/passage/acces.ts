/** Squelette (T008, rouge attendu) : remplacé par T009. */
export type Ouverture = { raison: string; exige?: string };
export const OUVERTES_AUX_CANDIDATS: Readonly<Record<string, Ouverture>> = {};
export function ouvertureDe(chemin: string): Ouverture | null {
  void chemin;
  return null;
}
