'use client';

import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { subscribeUserChannel } from '@/lib/pusher-client';
import { UNREAD_CHANGED_EVENT } from '@/hooks/useUnread';
import { PALIERS, type Palier } from '@/lib/passage/quartiers';
import { lireRefus, phraseDuRefus } from '@/lib/passage/copie';

/**
 * L'état du Passage côté membre (spec 014, US1, T036).
 *
 * Le Passage se charge en **une seule requête** (`GET /api/passage`, FR-005),
 * puis ne parle au serveur que sur un geste : ouvrir une rencontre, écrire,
 * écarter, signaler, donner son pouce. Il n'interroge jamais le serveur de
 * lui-même : pas de `setInterval`, pas de sondage (Q13). Ce qui arrive pendant
 * la visite passe par l'événement `passage` du canal privé du membre, qui ne
 * porte que `{ rencontreId }`, jamais de texte ni de nom.
 *
 * L'ordre des voisins est celui du serveur (aléatoire dans chaque palier) et
 * il ne change plus pendant la visite : une rue qui se réordonne sous les pas
 * dirait qui vient d'arriver.
 */

export type VoisinScene = {
  id: string;
  pseudo: string;
  avatar: unknown;
  phrase: string | null;
  palier: Palier;
  rencontreId: string | null;
};

export type MessagePassage = { id: string; deMoi: boolean; texte: string; createdAt: string };

export type RencontreOuverte = {
  voisinId: string;
  rencontreId: string | null;
  messages: MessagePassage[];
  peutDonnerPouce: boolean;
  pouceDonne: boolean;
  chargement: boolean;
  /** Phrase d'un refus de lecture (la rencontre s'est fermée entre-temps). */
  refus: string | null;
};

export type MoiPassage = { avatar: unknown; phrase: string | null; candidat: boolean; parcours: boolean };

export type EtatPassage = 'chargement' | 'pret' | 'exclu' | 'erreur';

export type Resultat = { ok: true } | { ok: false; phrase: string };

type VoisinBrut = { id?: unknown; pseudo?: unknown; avatar?: unknown; phrase?: unknown; rencontreId?: unknown };
type EntreeBrute = {
  moi?: { avatar?: unknown; phrase?: unknown; candidat?: unknown; parcours?: unknown };
  quartiers?: { palier?: unknown; voisins?: VoisinBrut[] }[];
  rencontresNonLues?: unknown;
  reglages?: { seuilPouce?: unknown };
};

const SEUIL_PAR_DEFAUT = 5;

/** Aplatit les quartiers en gardant l'ordre du serveur ; tout voisin malformé est ignoré. */
export function aplatir(quartiers: EntreeBrute['quartiers']): VoisinScene[] {
  const sortie: VoisinScene[] = [];
  for (const q of quartiers ?? []) {
    if (!PALIERS.includes(q?.palier as Palier)) continue;
    for (const v of q.voisins ?? []) {
      if (typeof v?.id !== 'string' || typeof v.pseudo !== 'string') continue;
      sortie.push({
        id: v.id,
        pseudo: v.pseudo,
        avatar: v.avatar,
        phrase: typeof v.phrase === 'string' && v.phrase.trim() ? v.phrase : null,
        palier: q.palier as Palier,
        rencontreId: typeof v.rencontreId === 'string' ? v.rencontreId : null,
      });
    }
  }
  return sortie;
}

function idsNonLus(valeur: unknown): Set<string> {
  return new Set(Array.isArray(valeur) ? valeur.filter((x): x is string => typeof x === 'string') : []);
}

/** Le pouce s'ouvre comme le serveur le décide : seuil atteint, les deux côtés ont écrit, pas encore donné. */
export function pouceOuvert(messages: readonly MessagePassage[], seuil: number, pouceDonne: boolean): boolean {
  return !pouceDonne && messages.length >= seuil && messages.some((m) => m.deMoi) && messages.some((m) => !m.deMoi);
}

function signalerNonLu() {
  if (typeof window !== 'undefined') window.dispatchEvent(new Event(UNREAD_CHANGED_EVENT));
}

export function usePassage(userId?: string | null) {
  const [etat, setEtat] = useState<EtatPassage>('chargement');
  const [moi, setMoi] = useState<MoiPassage | null>(null);
  const [voisins, setVoisins] = useState<VoisinScene[]>([]);
  const [nonLues, setNonLues] = useState<ReadonlySet<string>>(new Set());
  const [seuilPouce, setSeuilPouce] = useState(SEUIL_PAR_DEFAUT);
  const [rencontre, setRencontre] = useState<RencontreOuverte | null>(null);

  // Les gestes asynchrones lisent l'état courant par ces refs, pas par une fermeture périmée.
  const rencontreRef = useRef<RencontreOuverte | null>(null);
  const voisinsRef = useRef<VoisinScene[]>([]);
  const seuilRef = useRef(SEUIL_PAR_DEFAUT);
  useEffect(() => { rencontreRef.current = rencontre; }, [rencontre]);
  useEffect(() => { voisinsRef.current = voisins; }, [voisins]);
  useEffect(() => { seuilRef.current = seuilPouce; }, [seuilPouce]);

  const lireEntree = useCallback(async (): Promise<EntreeBrute | 'exclu' | null> => {
    try {
      const res = await fetch('/api/passage', { cache: 'no-store' });
      if (res.status === 403) {
        const refus = await lireRefus(res);
        return refus.code === 'exclu' ? 'exclu' : null;
      }
      if (!res.ok) return null;
      return (await res.json()) as EntreeBrute;
    } catch {
      return null;
    }
  }, []);

  // L'entrée : une requête, une fois.
  useEffect(() => {
    let vivant = true;
    void (async () => {
      const e = await lireEntree();
      if (!vivant) return;
      if (e === 'exclu') { setEtat('exclu'); return; }
      if (!e) { setEtat('erreur'); return; }
      setMoi({
        avatar: e.moi?.avatar,
        phrase: typeof e.moi?.phrase === 'string' ? e.moi.phrase : null,
        candidat: e.moi?.candidat === true,
        parcours: e.moi?.parcours === true,
      });
      setVoisins(aplatir(e.quartiers));
      setNonLues(idsNonLus(e.rencontresNonLues));
      const seuil = Number(e.reglages?.seuilPouce);
      if (Number.isInteger(seuil) && seuil > 0) setSeuilPouce(seuil);
      setEtat('pret');
    })();
    return () => { vivant = false; };
  }, [lireEntree]);

  const chargerRencontre = useCallback(async (voisinId: string, rencontreId: string) => {
    try {
      const res = await fetch(`/api/passage/rencontres/${encodeURIComponent(rencontreId)}`, { cache: 'no-store' });
      if (rencontreRef.current?.voisinId !== voisinId) return; // refermée ou remplacée entre-temps
      if (!res.ok) {
        const refus = await lireRefus(res);
        setRencontre((r) => (r && r.voisinId === voisinId ? { ...r, chargement: false, refus: phraseDuRefus(refus) } : r));
        return;
      }
      const corps = (await res.json()) as { messages?: MessagePassage[]; peutDonnerPouce?: unknown; pouceDonne?: unknown };
      setRencontre((r) =>
        r && r.voisinId === voisinId
          ? {
              ...r,
              rencontreId,
              messages: Array.isArray(corps.messages) ? corps.messages : [],
              peutDonnerPouce: corps.peutDonnerPouce === true,
              pouceDonne: corps.pouceDonne === true,
              chargement: false,
              refus: null,
            }
          : r,
      );
      // La lecture a marqué la rencontre comme lue côté serveur.
      setNonLues((n) => {
        if (!n.has(rencontreId)) return n;
        const suivant = new Set(n);
        suivant.delete(rencontreId);
        return suivant;
      });
      signalerNonLu();
    } catch {
      setRencontre((r) => (r && r.voisinId === voisinId ? { ...r, chargement: false, refus: phraseDuRefus(null) } : r));
    }
  }, []);

  const ouvrir = useCallback(
    (voisinId: string) => {
      const v = voisinsRef.current.find((x) => x.id === voisinId);
      if (!v) return;
      const suivante: RencontreOuverte = {
        voisinId,
        rencontreId: v.rencontreId,
        messages: [],
        peutDonnerPouce: false,
        pouceDonne: false,
        chargement: v.rencontreId !== null,
        refus: null,
      };
      rencontreRef.current = suivante;
      setRencontre(suivante);
      if (v.rencontreId) void chargerRencontre(voisinId, v.rencontreId);
    },
    [chargerRencontre],
  );

  const fermer = useCallback(() => {
    rencontreRef.current = null;
    setRencontre(null);
  }, []);

  const envoyer = useCallback(async (texte: string): Promise<Resultat> => {
    const r = rencontreRef.current;
    const propre = texte.trim();
    if (!r || !propre) return { ok: false, phrase: phraseDuRefus(null) };
    try {
      const res = await fetch('/api/passage/messages', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ voisinId: r.voisinId, texte: propre }),
      });
      if (!res.ok) return { ok: false, phrase: phraseDuRefus(await lireRefus(res)) };
      const corps = (await res.json()) as { rencontreId: string; message: MessagePassage };
      setVoisins((vs) => vs.map((v) => (v.id === r.voisinId ? { ...v, rencontreId: corps.rencontreId } : v)));
      setRencontre((cur) => {
        if (!cur || cur.voisinId !== r.voisinId) return cur;
        const messages = [...cur.messages, corps.message];
        return { ...cur, rencontreId: corps.rencontreId, messages, peutDonnerPouce: pouceOuvert(messages, seuilRef.current, cur.pouceDonne) };
      });
      return { ok: true };
    } catch {
      return { ok: false, phrase: phraseDuRefus(null) };
    }
  }, []);

  const ecarter = useCallback(async (voisinId: string): Promise<Resultat> => {
    try {
      const res = await fetch('/api/passage/ecarts', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ voisinId }),
      });
      if (!res.ok) return { ok: false, phrase: phraseDuRefus(await lireRefus(res)) };
      const parti = voisinsRef.current.find((v) => v.id === voisinId);
      setVoisins((vs) => vs.filter((v) => v.id !== voisinId));
      if (parti?.rencontreId) {
        const rid = parti.rencontreId;
        setNonLues((n) => {
          if (!n.has(rid)) return n;
          const suivant = new Set(n);
          suivant.delete(rid);
          return suivant;
        });
        signalerNonLu();
      }
      if (rencontreRef.current?.voisinId === voisinId) {
        rencontreRef.current = null;
        setRencontre(null);
      }
      return { ok: true };
    } catch {
      return { ok: false, phrase: phraseDuRefus(null) };
    }
  }, []);

  /**
   * Signaler depuis le panneau. Avec une rencontre, la route du Passage joint
   * les derniers échanges ; sans échange (un avatar ou un pseudo choquant),
   * c'est la route de modération commune, ouverte aux candidats.
   */
  const signaler = useCallback(async (motif: string, description: string): Promise<Resultat> => {
    const r = rencontreRef.current;
    if (!r) return { ok: false, phrase: phraseDuRefus(null) };
    const [url, corps] = r.rencontreId
      ? ['/api/passage/signalements', { rencontreId: r.rencontreId, motif, description }]
      : ['/api/moderation/report', { reportedId: r.voisinId, reason: motif, description }];
    try {
      const res = await fetch(url, { method: 'POST', headers: { 'Content-Type': 'application/json' }, body: JSON.stringify(corps) });
      if (!res.ok) return { ok: false, phrase: phraseDuRefus(await lireRefus(res)) };
      return { ok: true };
    } catch {
      return { ok: false, phrase: phraseDuRefus(null) };
    }
  }, []);

  const donnerPouce = useCallback(async (): Promise<Resultat> => {
    const r = rencontreRef.current;
    if (!r?.rencontreId) return { ok: false, phrase: phraseDuRefus(null) };
    const rid = r.rencontreId;
    try {
      const res = await fetch('/api/passage/pouces', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ rencontreId: rid }),
      });
      const refus = res.ok ? null : await lireRefus(res);
      // `deja_donne` : l'état voulu est atteint, on le montre comme tel.
      if (res.ok || refus?.code === 'deja_donne') {
        setRencontre((cur) => (cur && cur.rencontreId === rid ? { ...cur, pouceDonne: true, peutDonnerPouce: false } : cur));
        return { ok: true };
      }
      return { ok: false, phrase: phraseDuRefus(refus) };
    } catch {
      return { ok: false, phrase: phraseDuRefus(null) };
    }
  }, []);

  /** Après l'atelier : l'avatar et la phrase enregistrés remplacent ceux de l'entrée. */
  const majMoi = useCallback((avatar: unknown, phrase: string | null) => {
    setMoi((m) => (m ? { ...m, avatar, phrase } : m));
  }, []);

  // Le direct : un mot arrivé pendant la visite.
  useEffect(() => {
    if (!userId || etat !== 'pret') return;
    const handle = subscribeUserChannel(userId);
    if (!handle) return; // sans temps réel, la boîte se met à jour à la prochaine visite
    let vivant = true;

    const onPassage = async (data: unknown) => {
      const rid = (data as { rencontreId?: unknown } | null)?.rencontreId;
      if (typeof rid !== 'string') return;
      const ouverte = rencontreRef.current;
      if (ouverte && ouverte.rencontreId === rid) {
        void chargerRencontre(ouverte.voisinId, rid);
        return;
      }
      setNonLues((n) => (n.has(rid) ? n : new Set(n).add(rid)));
      if (voisinsRef.current.some((v) => v.rencontreId === rid)) return;

      // Premier mot d'un voisin : la rencontre vient de naître. On relit
      // l'entrée pour savoir de qui, sans réordonner la rue : seuls les
      // identifiants de rencontre sont repris.
      const e = await lireEntree();
      if (!vivant || !e || e === 'exclu') return;
      const parId = new Map(aplatir(e.quartiers).map((v) => [v.id, v.rencontreId]));
      setVoisins((vs) => vs.map((v) => (parId.has(v.id) ? { ...v, rencontreId: parId.get(v.id) ?? v.rencontreId } : v)));
      const cible = rencontreRef.current;
      if (cible && cible.rencontreId === null && parId.get(cible.voisinId) === rid) {
        setRencontre((cur) => (cur && cur.voisinId === cible.voisinId ? { ...cur, rencontreId: rid, chargement: true } : cur));
        void chargerRencontre(cible.voisinId, rid);
      }
    };

    handle.channel.bind('passage', onPassage);
    return () => {
      vivant = false;
      handle.channel.unbind('passage', onPassage);
      handle.release();
    };
  }, [userId, etat, chargerRencontre, lireEntree]);

  const motEnAttente = useCallback((v: Pick<VoisinScene, 'rencontreId'>) => v.rencontreId !== null && nonLues.has(v.rencontreId), [nonLues]);

  // Un mot dont l'auteur n'est pas dans la rue servie (au-delà des voisins renvoyés).
  const motHorsRue = useMemo(() => {
    const connues = new Set(voisins.map((v) => v.rencontreId).filter(Boolean));
    return [...nonLues].some((id) => !connues.has(id));
  }, [voisins, nonLues]);

  return useMemo(
    () => ({
      etat,
      moi,
      voisins,
      seuilPouce,
      /** La boîte a le drapeau levé : au moins une rencontre non lue. Jamais un nombre. */
      boiteLevee: nonLues.size > 0,
      motEnAttente,
      motHorsRue,
      rencontre,
      ouvrir,
      fermer,
      envoyer,
      ecarter,
      signaler,
      donnerPouce,
      majMoi,
    }),
    [etat, moi, voisins, seuilPouce, nonLues, motEnAttente, motHorsRue, rencontre, ouvrir, fermer, envoyer, ecarter, signaler, donnerPouce, majMoi],
  );
}
