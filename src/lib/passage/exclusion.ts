import type { Prisma } from '@/generated/client/client';

/**
 * Exclusion du Passage (spec 014, research R4) : elle reprend la colonne
 * `User.squareBannedUntil` de l'ancienne exclusion de La Place, pour éviter
 * une migration de renommage. Libellé admin : « Exclu du Passage »
 * (`PASSAGE_EXCLUSION`).
 *
 * Un membre exclu n'entre plus et n'écrit plus. Il disparaît aussi des
 * autres : sinon on lui laisserait des mots qu'il ne peut pas lire.
 */
export function estExclu(jusqua: Date | null | undefined, maintenant: Date = new Date()): boolean {
  return !!jusqua && jusqua > maintenant;
}

/** Le filtre Prisma des membres que l'exclusion n'atteint pas (ou plus). */
export function horsExclusion(maintenant: Date = new Date()): Prisma.UserWhereInput {
  return { OR: [{ squareBannedUntil: null }, { squareBannedUntil: { lte: maintenant } }] };
}
