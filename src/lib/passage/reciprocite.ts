/**
 * Réciprocité du Passage (spec 014, R4, FR-003) — fonction pure.
 *
 * `searchGenders` n'était appliqué nulle part côté serveur : Découvrir ne
 * filtre que par un paramètre d'URL. Le Passage la construit ici, sans
 * toucher à Découvrir (changement de comportement noté à part, #519).
 *
 * Règles :
 * - chacun doit figurer dans ce que l'autre cherche ;
 * - `searchGenders` vide = « tout le monde », comme les filtres actuels ;
 * - `genderIdentity` vide : on ne figure que chez qui cherche tout le monde
 *   (sens fermé, comme toute donnée sensible) ; chercher la valeur vide ne
 *   suffit pas à la voir ;
 * - un blocage ou un écart, dans un sens ou dans l'autre, sépare la paire ;
 * - on ne se croise jamais soi-même.
 */

/** Ce que la réciprocité lit d'un membre : rien de plus. */
export type Croiseur = {
  id: string;
  genderIdentity?: string | null;
  searchGenders?: readonly string[] | null;
};

/**
 * Blocages et écarts « Ne plus croiser », en clés orientées `clePaire(de, vers)`.
 * Le lecteur les charge en une requête et les passe pour tous ses voisins.
 */
export type Liens = { blocages: ReadonlySet<string>; ecarts: ReadonlySet<string> };

/** Clé orientée d'un lien. JSON : aucune collision possible entre `a:b`+`c` et `a`+`b:c`. */
export function clePaire(de: string, vers: string): string {
  return JSON.stringify([de, vers]);
}

/** `qui` accepte-t-il de croiser `autre` ? */
function cherche(qui: Croiseur, autre: Croiseur): boolean {
  const recherche = qui.searchGenders ?? [];
  if (recherche.length === 0) return true;
  const identite = (autre.genderIdentity ?? '').trim();
  return identite !== '' && recherche.includes(identite);
}

function lies(a: string, b: string, liens: Liens): boolean {
  const ab = clePaire(a, b);
  const ba = clePaire(b, a);
  return liens.blocages.has(ab) || liens.blocages.has(ba) || liens.ecarts.has(ab) || liens.ecarts.has(ba);
}

export function seCroisent(a: Croiseur, b: Croiseur, liens: Liens): boolean {
  if (a.id === b.id) return false;
  if (lies(a.id, b.id, liens)) return false;
  return cherche(a, b) && cherche(b, a);
}
