/**
 * Jeton de présence du Passage (spec 014, R6) — squelette, à implémenter (T049).
 */

export const DUREE_JETON_MS = 2 * 60 * 60 * 1000;

export function emettreJeton(userId: string, maintenant: number = Date.now()): string | null {
  void maintenant;
  return Buffer.from(userId).toString('base64url');
}

export function lireJeton(jeton: string, maintenant: number = Date.now()): string | null {
  void maintenant;
  return Buffer.from(jeton, 'base64url').toString();
}
