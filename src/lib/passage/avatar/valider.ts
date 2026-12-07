/**
 * Validation stricte d'une config d'avatar (spec 014, R7, FR-010, P19).
 *
 * Liste blanche dérivée du catalogue : un objet strict (aucun champ en trop),
 * la version connue, des entiers bornés par la taille de chaque énumération,
 * des listes sans doublon et de longueur bornée, et 256 octets au plus une
 * fois sérialisé. Tout le reste est refusé, sans détail : le client n'a rien
 * à apprendre d'un refus.
 */
import { z } from 'zod';
import { CHAMPS, OPTIONS, VERSION_CATALOGUE, type AvatarConfig } from './catalogue';

export const TAILLE_MAX_OCTETS = 256;

const schema = z
  .object({
    v: z.literal(VERSION_CATALOGUE),
    ...Object.fromEntries(
      CHAMPS.map((champ) => {
        const index = z.int().min(0).max(OPTIONS[champ.liste].length - 1);
        const type = champ.multi
          ? z
              .array(index)
              .max(champ.max)
              .refine((l) => new Set(l).size === l.length, 'doublon')
          : index;
        return [champ.cle, type.optional()];
      }),
    ),
  })
  .strict();

/** Les seules clés admises. `.strict()` de zod écarte `__proto__` en silence au lieu de le refuser. */
const CLES_ADMISES = new Set(['v', ...CHAMPS.map((c) => c.cle)]);

/** Taille en octets UTF-8 de la forme JSON. `false` si JSON ne sait pas l'écrire. */
export function tailleOk(valeur: unknown): boolean {
  try {
    const json = JSON.stringify(valeur);
    return json !== undefined && new TextEncoder().encode(json).length <= TAILLE_MAX_OCTETS;
  } catch {
    return false;
  }
}

/** La config validée, ou `null`. La taille est contrôlée avant le schéma. */
export function validerAvatar(valeur: unknown): AvatarConfig | null {
  if (typeof valeur !== 'object' || valeur === null || Array.isArray(valeur)) return null;
  if (!tailleOk(valeur)) return null;
  if (Object.keys(valeur).some((cle) => !CLES_ADMISES.has(cle))) return null;
  const r = schema.safeParse(valeur);
  return r.success ? (r.data as AvatarConfig) : null;
}
