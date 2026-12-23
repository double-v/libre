import { CODES_OUTRE_MER, CODES_VOISINS, dansUneBoite, enFrance } from './territoires';

/**
 * Pays de connexion et pays de la ville (spec 013, R1 et R4). Fonctions pures.
 * Dans le doute elles rendent `null` : un pays inconnu ne lève aucun indice.
 */
export type Entetes = Headers | Record<string, string | string[] | undefined>;

const NOMS = new Intl.DisplayNames('fr', { type: 'region', fallback: 'none' });

/** Codes que `Intl` nomme sans qu'ils désignent un pays. */
const PAS_UN_PAYS: ReadonlySet<string> = new Set(['EU', 'EZ', 'UN', 'QO', 'XA', 'XB', 'ZZ']);

function codeValide(code: string): boolean {
  return /^[A-Z]{2}$/.test(code) && !PAS_UN_PAYS.has(code) && NOMS.of(code) !== undefined;
}

const ramener = (code: string) => (CODES_OUTRE_MER.has(code) ? 'FR' : code);

/** « Côte d’Ivoire », « cote d'ivoire » : le même nom. */
function normaliser(nom: string): string {
  return nom.normalize('NFD').replace(/\p{M}/gu, '').replace(/[’ʼ`]/g, "'").replace(/[\s\u00a0-]+/g, ' ').trim().toLowerCase();
}

let codesParNom: Map<string, string> | null = null;
function codeDuNom(nom: string): string | null {
  if (!codesParNom) {
    codesParNom = new Map();
    for (let i = 65; i <= 90; i++) {
      for (let j = 65; j <= 90; j++) {
        const code = String.fromCharCode(i, j);
        if (!codeValide(code)) continue;
        const cle = normaliser(NOMS.of(code)!);
        // Un ancien code (« DD », « FX ») porte parfois le nom d'un pays actuel : `Intl` rend le code en vigueur.
        const canonique = new Intl.Locale(`und-${code}`).maximize().region ?? code;
        if (!codesParNom.has(cle) || canonique === code) codesParNom.set(cle, code);
      }
    }
  }
  return codesParNom.get(normaliser(nom)) ?? null;
}

/**
 * Le pays posé par Vercel, et lui seul : tout autre en-tête ou champ du corps
 * viendrait du client. Un tableau d'en-têtes est suspect, donc ignoré.
 */
export function paysConnexion(headers: Entetes): string | null {
  const brut = headers instanceof Headers ? headers.get('x-vercel-ip-country') : headers['x-vercel-ip-country'];
  if (typeof brut !== 'string' || !codeValide(brut)) return null;
  return ramener(brut);
}

/**
 * Les coordonnées d'abord : le nom de pays vient du client, et des
 * coordonnées lyonnaises avec « Côte d'Ivoire » éviteraient sinon l'indice.
 * Un pays **voisin** est cru, lui, car les boîtes débordent. Mentir ainsi ne
 * sert à rien depuis un pays lointain : il diffère aussi du voisin.
 */
export function paysVille(position: { lat: number; lng: number } | null, nomPays?: string | null): string | null {
  if (!position) return null;
  const code = nomPays ? codeDuNom(nomPays) : null;
  if (dansUneBoite(position.lat, position.lng)) {
    if (code && CODES_VOISINS.has(code)) return code;
    return nomPays || enFrance(position.lat, position.lng) ? 'FR' : null;
  }
  return code ? ramener(code) : null;
}

export function paysDifferent(connexion: string | null, ville: string | null): boolean {
  return connexion !== null && ville !== null && connexion !== ville;
}
