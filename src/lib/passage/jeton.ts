/**
 * Jeton de présence du Passage (spec 014, R6, securite.md P13/P14).
 *
 * Le canal `presence-passage` publie le `user_id` de chaque abonné à tous les
 * autres : on n'y met donc jamais l'identifiant du membre, mais ce jeton. Il
 * est chiffré (AES-256-GCM) plutôt que seulement signé, pour que l'uuid n'y
 * figure sous aucune forme ; l'IV aléatoire rend deux visites du même membre
 * impossibles à relier ; le tag GCM le rend infalsifiable ; l'expiration
 * chiffrée avec l'uuid le rend périssable. Rien n'est stocké : la clé dérive
 * de `NEXTAUTH_SECRET`, sans secret on n'émet ni ne lit rien.
 */
import { createCipheriv, createDecipheriv, hkdfSync, randomBytes } from 'node:crypto';

export const DUREE_JETON_MS = 2 * 60 * 60 * 1000;

const ALGO = 'aes-256-gcm';
const IV = 12;
const UUID = 16;
const EXPIRATION = 8;
const TAG = 16;
const OCTETS = IV + UUID + EXPIRATION + TAG;
/** Longueur base64url sans bourrage : toute autre longueur est refusée sans déchiffrer. */
const LONGUEUR = Math.ceil((OCTETS * 8) / 6);
/** Lie le chiffré à cet usage : un chiffré d'un autre usage du même secret ne s'y substitue pas. */
const AAD = Buffer.from('libre:passage-jeton:v1');

const RE_UUID = /^[0-9a-f]{8}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{4}-[0-9a-f]{12}$/i;

function cle(): Buffer | null {
  const secret = process.env.NEXTAUTH_SECRET;
  if (!secret) return null;
  return Buffer.from(hkdfSync('sha256', secret, 'libre', 'libre:passage-jeton', 32));
}

function versUuid(octets: Buffer): string {
  const hex = octets.toString('hex');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}

export function emettreJeton(userId: string, maintenant: number = Date.now()): string | null {
  const k = cle();
  if (!k || !RE_UUID.test(userId)) return null;
  const clair = Buffer.alloc(UUID + EXPIRATION);
  Buffer.from(userId.replace(/-/g, ''), 'hex').copy(clair, 0);
  clair.writeBigUInt64BE(BigInt(Math.floor(maintenant + DUREE_JETON_MS)), UUID);
  const iv = randomBytes(IV);
  const chiffreur = createCipheriv(ALGO, k, iv, { authTagLength: TAG });
  chiffreur.setAAD(AAD);
  const chiffre = Buffer.concat([chiffreur.update(clair), chiffreur.final()]);
  return Buffer.concat([iv, chiffre, chiffreur.getAuthTag()]).toString('base64url');
}

export function lireJeton(jeton: string, maintenant: number = Date.now()): string | null {
  if (typeof jeton !== 'string' || jeton.length !== LONGUEUR) return null;
  const k = cle();
  if (!k) return null;
  const brut = Buffer.from(jeton, 'base64url');
  // Le décodeur ignore les caractères hors alphabet et les bits de bourrage du
  // dernier caractère : seule la forme canonique est acceptée, sinon plusieurs
  // écritures d'un même jeton passeraient.
  if (brut.length !== OCTETS || brut.toString('base64url') !== jeton) return null;
  try {
    const dechiffreur = createDecipheriv(ALGO, k, brut.subarray(0, IV), { authTagLength: TAG });
    dechiffreur.setAAD(AAD);
    dechiffreur.setAuthTag(brut.subarray(OCTETS - TAG));
    const clair = Buffer.concat([dechiffreur.update(brut.subarray(IV, OCTETS - TAG)), dechiffreur.final()]);
    const expiration = Number(clair.readBigUInt64BE(UUID));
    // Expiré à l'échéance pile ; une échéance au-delà de la durée de vie ne
    // vient pas de ce serveur à cet instant (horloge du futur) : refusée aussi.
    if (expiration <= maintenant || expiration > maintenant + DUREE_JETON_MS) return null;
    return versUuid(clair.subarray(0, UUID));
  } catch {
    return null;
  }
}
