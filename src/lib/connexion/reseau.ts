import { CATEGORIES_B64, DEBUTS_B64, FINS_B64, GENEREE_LE } from './table-reseaux.generated';

/**
 * Nature du réseau d'une adresse (spec 013, R3) : recherche dans une table
 * embarquée, sans appel réseau. L'adresse ne sert qu'en mémoire, le temps de
 * la recherche. IPv6, adresse invalide ou absente de la table : `null`.
 */
export type CategorieReseau = 'hebergement' | 'vpn' | 'relais';

const CATEGORIES: Readonly<Record<number, CategorieReseau>> = { 1: 'hebergement', 2: 'vpn', 3: 'relais' };

export const TABLE_RESEAUX_DATE: string = GENEREE_LE;

export interface TableReseaux {
  debuts: Uint32Array;
  fins: Uint32Array;
  categories: Uint8Array;
}

function octets(b64: string): Uint8Array<ArrayBuffer> {
  // Copie : le tampon de `Buffer` est partagé et pas toujours aligné sur 4 octets.
  return Uint8Array.from(Buffer.from(b64, 'base64'));
}

let table: TableReseaux | null = null;
/** Décodée une seule fois par instance, à la première recherche. */
export function lireTable(): TableReseaux {
  table ??= {
    debuts: new Uint32Array(octets(DEBUTS_B64).buffer),
    fins: new Uint32Array(octets(FINS_B64).buffer),
    categories: octets(CATEGORIES_B64),
  };
  return table;
}

/** IPv4 stricte en entier : sans zéro de tête, que certains lisent en octal. */
function ipv4(ip: string): number | null {
  const m = /^(?:::ffff:)?(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})$/i.exec(ip);
  if (!m) return null;
  let n = 0;
  for (const o of m.slice(1)) {
    if ((o.length > 1 && o.startsWith('0')) || Number(o) > 255) return null;
    n = n * 256 + Number(o);
  }
  return n;
}

export function categorieReseau(ip: string): CategorieReseau | null {
  const n = ipv4(ip);
  if (n === null) return null;
  const { debuts, fins, categories } = lireTable();
  // Dernière plage dont le début est inférieur ou égal à l'adresse.
  let bas = 0;
  let haut = debuts.length;
  while (bas < haut) {
    const milieu = (bas + haut) >>> 1;
    if (debuts[milieu] <= n) bas = milieu + 1;
    else haut = milieu;
  }
  const i = bas - 1;
  return i >= 0 && n <= fins[i] ? CATEGORIES[categories[i]] ?? null : null;
}
