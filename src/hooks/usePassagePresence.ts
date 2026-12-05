'use client';

import type { Palier } from '@/lib/passage/quartiers';

/** Squelette, à implémenter (T054). */
export function usePassagePresence(actif: boolean): { eveilles: ReadonlyMap<string, Palier> } {
  void actif;
  return { eveilles: new Map() };
}
