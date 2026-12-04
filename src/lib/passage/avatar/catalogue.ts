/** Squelette (T018, rouge attendu) : catalogue vide. Remplacé par T019. */
export type Option = { readonly id: string; readonly nom: string };
export type Champ = { readonly cle: string; readonly groupe: string; readonly liste: string; readonly multi?: boolean; readonly max: number };
export const VERSION_CATALOGUE = 1;
export const MAX_PINS = 3;
export const OPTIONS: Readonly<Record<string, readonly Option[]>> = {};
export const CHAMPS: readonly Champ[] = [];
export type AvatarConfig = { v: number } & Record<string, number | number[] | undefined>;
