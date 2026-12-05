'use client';

import { useEffect, useState } from 'react';
import { subscribeChannel } from '@/lib/pusher-client';
import { CANAL_PRESENCE_PASSAGE } from '@/lib/passage/canal';
import { PALIERS, type Palier } from '@/lib/passage/quartiers';

type Membre = { id?: unknown };
type Membres = { me?: Membre; each?: (cb: (m: Membre) => void) => void };

const VIDE: ReadonlyMap<string, Palier> = new Map();

function jetonDe(m: unknown): string | null {
  const id = (m as Membre | null | undefined)?.id;
  return typeof id === 'string' && id.length > 0 ? id : null;
}

/**
 * Qui se promène en ce moment (spec 014, US4, R6) : voisinId → palier.
 *
 * Le canal `presence-passage` ne livre que des jetons opaques ; chacun est
 * résolu **une fois** par `GET /api/passage/croiser`, et seuls les voisins
 * que le serveur reconnaît s'éveillent. Une 404 (incompatible, bloqué, forgé,
 * soi-même) est indiscernable d'une panne, et les deux n'éveillent rien. Pas
 * de sondage ni d'événement client (#152) : seuls les arrivées et départs du
 * canal font bouger l'état. Un voisin ouvert dans deux onglets a deux jetons :
 * il reste éveillé tant qu'il en reste un. Sans Pusher, rien ne s'abonne et le
 * Passage asynchrone reste entier.
 */
export function usePassagePresence(actif: boolean): { eveilles: ReadonlyMap<string, Palier> } {
  const [eveilles, setEveilles] = useState<ReadonlyMap<string, Palier>>(VIDE);

  useEffect(() => {
    if (!actif) return;
    const handle = subscribeChannel(CANAL_PRESENCE_PASSAGE);
    if (!handle) return;

    let vivant = true;
    /** Jetons présents dans le canal, résolus ou non. */
    const presents = new Set<string>();
    /** Jetons résolus en voisin. */
    const resolus = new Map<string, { voisinId: string; palier: Palier }>();

    const publier = () => {
      if (!vivant) return;
      const suivant = new Map<string, Palier>();
      for (const { voisinId, palier } of resolus.values()) suivant.set(voisinId, palier);
      setEveilles(suivant);
    };

    const resoudre = async (jeton: string) => {
      try {
        const res = await fetch(`/api/passage/croiser?jeton=${encodeURIComponent(jeton)}`, { cache: 'no-store' });
        if (!res.ok) return;
        const corps = (await res.json()) as { voisinId?: unknown; palier?: unknown };
        if (typeof corps?.voisinId !== 'string' || !PALIERS.includes(corps.palier as Palier)) return;
        // Parti pendant la résolution, ou démonté : on n'éveille personne.
        if (!vivant || !presents.has(jeton)) return;
        resolus.set(jeton, { voisinId: corps.voisinId, palier: corps.palier as Palier });
        publier();
      } catch {
        // Repli silencieux : le direct est un confort, l'asynchrone reste.
      }
    };

    const arrivee = (m: unknown, moi?: string | null) => {
      const jeton = jetonDe(m);
      if (!jeton || jeton === moi || presents.has(jeton)) return;
      presents.add(jeton);
      void resoudre(jeton);
    };

    const onAbonne = (data: unknown) => {
      const membres = data as Membres | null | undefined;
      if (typeof membres?.each !== 'function') return;
      const moi = jetonDe(membres.me);
      membres.each((m) => arrivee(m, moi));
    };
    const onArrivee = (m: unknown) => arrivee(m);
    const onDepart = (m: unknown) => {
      const jeton = jetonDe(m);
      if (!jeton) return;
      presents.delete(jeton);
      if (resolus.delete(jeton)) publier();
    };

    handle.channel.bind('pusher:subscription_succeeded', onAbonne);
    handle.channel.bind('pusher:member_added', onArrivee);
    handle.channel.bind('pusher:member_removed', onDepart);
    return () => {
      vivant = false;
      handle.channel.unbind('pusher:subscription_succeeded', onAbonne);
      handle.channel.unbind('pusher:member_added', onArrivee);
      handle.channel.unbind('pusher:member_removed', onDepart);
      handle.release();
      setEveilles(VIDE);
    };
  }, [actif]);

  return { eveilles };
}
