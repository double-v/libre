import { getDb } from '@/lib/db';

/**
 * Réglages du Passage (spec 014, R9) : seuil de messages avant qu'un pouce
 * soit possible, et cooptations comptées par donneur sur 7 jours glissants.
 *
 * Lus sur le singleton `SiteConfig` (colonnes camelCase, sans @map) avec un
 * cache court : chaque entrée dans le Passage et chaque pouce passent ici, et
 * 15 s de retard sur un geste admin sont acceptables, comme pour les
 * interrupteurs. `invaliderReglagesPassage()` remet le compteur à zéro dans
 * le même processus après une écriture. Panne de lecture : les défauts, sans
 * mise en cache, pour que la panne ne dure pas 15 s de plus.
 */

export type ReglagesPassage = { seuilPouce: number; quotaCooptation: number };

export const REGLAGES_DEFAUT: Readonly<ReglagesPassage> = Object.freeze({ seuilPouce: 5, quotaCooptation: 3 });

/** Bornes incluses, partagées avec la route admin d'écriture (T060). */
export const BORNES_REGLAGES: Readonly<Record<keyof ReglagesPassage, readonly [number, number]>> = Object.freeze({
  seuilPouce: [1, 50] as const,
  quotaCooptation: [0, 20] as const,
});

const TTL_MS = 15_000;
let cache: { reglages: ReglagesPassage; expire: number } | null = null;

export function invaliderReglagesPassage(): void {
  cache = null;
}

/** Une valeur lue en base reste dans ses bornes, quoi qu'il arrive à la colonne. */
function borner(valeur: unknown, [min, max]: readonly [number, number], defaut: number): number {
  if (typeof valeur !== 'number' || !Number.isInteger(valeur)) return defaut;
  return Math.min(max, Math.max(min, valeur));
}

export async function lireReglagesPassage(): Promise<ReglagesPassage> {
  const maintenant = Date.now();
  if (cache && cache.expire > maintenant) return cache.reglages;
  try {
    const config = await getDb().siteConfig.findUnique({
      where: { id: 'singleton' },
      select: { passageSeuilPouce: true, passageQuotaCooptation: true },
    });
    const reglages: ReglagesPassage = {
      seuilPouce: borner(config?.passageSeuilPouce, BORNES_REGLAGES.seuilPouce, REGLAGES_DEFAUT.seuilPouce),
      quotaCooptation: borner(config?.passageQuotaCooptation, BORNES_REGLAGES.quotaCooptation, REGLAGES_DEFAUT.quotaCooptation),
    };
    cache = { reglages, expire: maintenant + TTL_MS };
    return reglages;
  } catch (err) {
    console.error('passage.reglages.lecture_impossible', err instanceof Error ? err.message.slice(0, 80) : 'inconnu');
    return { ...REGLAGES_DEFAUT };
  }
}
