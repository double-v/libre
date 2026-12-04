/** Squelette (T018, rouge attendu) : tout passe. Remplacé par T019. */
import type { AvatarConfig } from './catalogue';
export const TAILLE_MAX_OCTETS = 256;
export function tailleOk(x: unknown): boolean { void x; return true; }
export function validerAvatar(x: unknown): AvatarConfig | null { return x as AvatarConfig; }
