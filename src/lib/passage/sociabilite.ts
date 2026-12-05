/** Squelette, à implémenter (T059). */
export type Sociabilite = 'discret' | 'regulier' | 'chaleureux';
export function sociabilite(a: { rencontres: number; poucesRecus: { cooptation: number; verifies: number; autres: number }; poucesDonnes: number }): Sociabilite {
  void a;
  return 'discret';
}
export function signauxDuPassage(types: readonly string[]): string[] {
  void types;
  return [];
}
