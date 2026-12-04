/** Squelette (T018, rouge attendu) : un seul avatar, avec un pin's. Remplacé par T019. */
import type { AvatarConfig } from './catalogue';
export function tirerAvatar(alea?: () => number): AvatarConfig { void alea; return { v: 1, mo: 0, pn: [0] }; }
