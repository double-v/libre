/** Squelette (T014, rouge attendu) : tout le monde se croise. Remplacé par T015. */
export type Croiseur = { id: string; genderIdentity?: string | null; searchGenders?: readonly string[] | null };
export type Liens = { blocages: ReadonlySet<string>; ecarts: ReadonlySet<string> };
export function clePaire(de: string, vers: string): string {
  return `${de}:${vers}`;
}
export function seCroisent(a: Croiseur, b: Croiseur, liens: Liens): boolean {
  void a; void b; void liens;
  return true;
}
