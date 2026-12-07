'use client';

import { useEffect, useLayoutEffect, useMemo, useRef, useState, useSyncExternalStore, type ReactNode } from 'react';
import Avatar from '@/components/ui/Avatar';
import PassageQuartier from '@/components/passage/PassageQuartier';
import PorteBoite from '@/components/passage/PorteBoite';
import type { Palier } from '@/lib/passage/quartiers';
import type { VoisinScene } from '@/hooks/usePassage';
import { ALLER_QUARTIERS, NOMS_QUARTIERS, PASSAGE_VIDE, PHRASES_QUARTIERS } from '@/lib/passage/copie';
import {
  arretSuivant,
  arrets,
  borner,
  cibleCamera,
  construireDecor,
  entreeDe,
  poserRue,
  quartierA,
  silhouettes,
  voisinProche,
  RAYON_BOITE,
  VITESSE,
  X_BOITE,
  X_DEPART,
  type Ciel,
} from '@/lib/passage/scene';

/**
 * La rue du Passage (spec 014, US1, T034 ; présence T054).
 *
 * Une scène qui défile horizontalement dans son cadre : jamais de scroll de
 * page. On avance avec les flèches (appui maintenu, ou appui bref jusqu'à la
 * personne suivante), au clavier, ou en glissant. Le bouton du bas dit, en
 * phrase, ce qu'on peut faire avec la personne d'à côté.
 *
 * La marche est **locale** (FR-007) : aucune position ne part au serveur, et
 * personne ne voit les autres marcher. La boucle d'animation ne tourne que
 * pendant un mouvement, et ne fait aucune requête. En mouvement réduit, la
 * rue passe de plan fixe en plan fixe.
 */
export interface PassageSceneProps {
  ciel: Ciel;
  moiAvatar: unknown;
  voisins: readonly VoisinScene[];
  /** Les voisins présents en ce moment (canal de présence), par identifiant. */
  eveilles: ReadonlyMap<string, Palier>;
  motEnAttente: (v: VoisinScene) => boolean;
  /** Les voisins à qui tu as laissé un mot pendant cette visite : l'enveloppe est devant leur porte. */
  motsDeposes: ReadonlySet<string>;
  boiteLevee: boolean;
  /** Le voisin du panneau ouvert, s'il y en a un (la caméra cadre les deux). */
  voisinOuvert: string | null;
  panneauOuvert: boolean;
  onOuvrir: (voisinId: string, mode: 'mot' | 'direct' | 'lire') => void;
  onBoite: () => void;
  onAtelier: () => void;
  panneau?: ReactNode;
}

type Proche = { type: 'voisin'; id: string } | { type: 'boite' } | null;
const LARGEUR_PANNEAU = 382;
const BREF_MS = 230;

const RM = '(prefers-reduced-motion: reduce)';
function abonnerRM(rappel: () => void): () => void {
  const mq = typeof window !== 'undefined' ? window.matchMedia?.(RM) : undefined;
  mq?.addEventListener?.('change', rappel);
  return () => mq?.removeEventListener?.('change', rappel);
}
const lireRM = () => (typeof window !== 'undefined' && window.matchMedia?.(RM).matches) || false;

/** La préférence « mouvement réduit », suivie en direct. */
function useMouvementReduit(): boolean {
  return useSyncExternalStore(abonnerRM, lireRM, () => false);
}

const ICONE_LUNE = (
  <svg viewBox="0 0 12 12" width="15" height="15" aria-hidden="true">
    <path d="M8 1.2A5 5 0 1 0 10.8 8 4 4 0 1 1 8 1.2Z" fill="currentColor" />
  </svg>
);
const ICONE_VOLETS = (
  <svg viewBox="0 0 14 14" width="15" height="15" aria-hidden="true">
    <rect x="1" y="1.4" width="12" height="11.2" rx="1.3" fill="none" stroke="currentColor" strokeWidth="1.3" />
    <rect x="2.7" y="3" width="3.9" height="8" rx=".5" fill="currentColor" />
    <rect x="7.4" y="3" width="3.9" height="8" rx=".5" fill="currentColor" />
  </svg>
);

/** La petite porte de chaque voisin : volets clos le jour quand on se repose, fenêtre allumée quand on est là. */
function PorteVoisin({ eveil, ciel }: { eveil: boolean; ciel: Ciel }) {
  const volets = !eveil && ciel !== 'nuit';
  return (
    <svg width="120" height="150" viewBox="0 0 120 150" aria-hidden="true">
      <rect x="8" y="6" width="104" height="144" rx="4" fill="var(--passage-facade-3)" />
      <rect x="4" y="0" width="112" height="9" rx="2" fill="var(--passage-toit)" />
      <path d="M58 150 V92 a20 20 0 0 1 40 0 V150 Z" fill="var(--passage-porte)" />
      <rect x="20" y="30" width="28" height="34" rx="2.5" fill={eveil ? 'var(--passage-fenetre-allumee)' : 'var(--passage-fenetre)'} stroke="var(--passage-porte)" strokeWidth="2" />
      {volets && (
        <g data-volets="clos">
          <rect x="20" y="30" width="14" height="34" fill="var(--passage-toit)" stroke="var(--passage-porte)" strokeWidth="1.4" />
          <rect x="34" y="30" width="14" height="34" fill="var(--passage-toit)" stroke="var(--passage-porte)" strokeWidth="1.4" />
        </g>
      )}
    </svg>
  );
}

function Enveloppe({ pourToi }: { pourToi: boolean }) {
  return (
    <>
      {pourToi && <span className="ps-etiq">Pour toi</span>}
      <svg width="30" height="24" viewBox="0 0 30 24" overflow="visible" aria-hidden="true">
        <path d="M2 6 L28 4 L27 21 L3 22 Z" fill="var(--passage-fenetre-allumee)" stroke="var(--av-encre)" strokeWidth="2" strokeLinejoin="round" />
        <path d="M2 6 L15 14 L28 4" fill="none" stroke="var(--passage-porte)" strokeWidth="2" strokeLinejoin="round" />
        <circle cx="15" cy="13.5" r="4.2" fill={pourToi ? 'var(--coral)' : 'var(--av-or)'} stroke="var(--av-encre)" strokeWidth="1.4" />
      </svg>
    </>
  );
}

export default function PassageScene(props: PassageSceneProps) {
  const { ciel, moiAvatar, voisins, eveilles, motEnAttente, motsDeposes, boiteLevee, voisinOuvert, panneauOuvert, onOuvrir, onBoite, onAtelier, panneau } = props;
  const reduit = useMouvementReduit();

  // La rue est posée une fois par liste de voisins : l'ordre reçu ne bouge plus.
  const rue = useMemo(() => poserRue(voisins), [voisins]);
  const decor = useMemo(() => construireDecor(rue.quartiers), [rue.quartiers]);
  const loin = useMemo(() => silhouettes(rue.largeur, 0.18, 300, 1.15, rue.quartiers, 1), [rue.largeur, rue.quartiers]);
  const proche = useMemo(() => silhouettes(rue.largeur, 0.42, 190, 0.95, rue.quartiers, 2), [rue.largeur, rue.quartiers]);
  const parId = useMemo(() => new Map(voisins.map((v) => [v.id, v])), [voisins]);
  const places = useMemo(() => rue.places.filter((p) => parId.has(p.voisinId)).map((p) => ({ ...p, id: p.voisinId })), [rue.places, parId]);

  const sceneRef = useRef<HTMLElement>(null);
  const mondeRef = useRef<HTMLDivElement>(null);
  const loinRef = useRef<HTMLDivElement>(null);
  const procheRef = useRef<HTMLDivElement>(null);
  const moiRef = useRef<HTMLDivElement>(null);
  const etiquetteRef = useRef<HTMLDivElement>(null);

  /** L'état de la marche : il vit hors de React, la boucle le lit et le peint à chaque image. */
  const etat = useRef({
    x: X_DEPART,
    dir: 1 as 1 | -1,
    cam: 0,
    cible: null as number | null,
    gauche: false,
    droite: false,
    tenu: 0 as -1 | 0 | 1,
    debutAppui: 0,
    glisse: null as null | { x0: number; x: number; id: number; bouge: boolean },
    boucle: 0,
    dernier: 0,
  });

  const [quartier, setQuartier] = useState(0);
  const [prochain, setProchain] = useState<Proche>(null);
  const [marche, setMarche] = useState(false);
  const [dir, setDir] = useState<1 | -1>(1);
  const [indice, setIndice] = useState<null | 'gauche' | 'droite'>(null);
  const [surTrace, setSurTrace] = useState(false);
  const [auBout, setAuBout] = useState(false);
  const [xGrossier, setXGrossier] = useState(X_DEPART);
  const [appui, setAppui] = useState<-1 | 0 | 1>(0);

  // Les valeurs lues par la boucle, rafraîchies après chaque rendu.
  const lu = useRef({ rue, places, panneauOuvert, voisinOuvert, eveilles, reduit, decor });
  useLayoutEffect(() => {
    lu.current = { rue, places, panneauOuvert, voisinOuvert, eveilles, reduit, decor };
  });

  /** Le moteur de la rue, monté une fois ; les gestes l'appellent par cette référence. */
  const moteur = useRef<null | {
    reveiller: () => void;
    versArret: (d: 1 | -1, marcher: boolean) => void;
    allerQuartier: (q: number) => void;
  }>(null);

  useEffect(() => {
    const e = etat.current;
    const largeurCadre = () => sceneRef.current?.clientWidth ?? 0;

    /** Pose les transformations du monde et des couches, puis ce qui dépend de la position. */
    const peindre = () => {
      const { rue: r, places: ps, eveilles: ev, voisinOuvert: vo, decor: d } = lu.current;
      const cadre = largeurCadre();
      if (mondeRef.current) mondeRef.current.style.transform = `translate3d(${-e.cam}px,0,0)`;
      if (loinRef.current) loinRef.current.style.transform = `translate3d(${-e.cam * 0.18}px,0,0)`;
      if (procheRef.current) procheRef.current.style.transform = `translate3d(${-e.cam * 0.42}px,0,0)`;
      if (moiRef.current) moiRef.current.style.transform = `translateX(${e.x - moiRef.current.offsetWidth / 2}px)`;

      const q = quartierA(e.x, r.quartiers);
      setQuartier(q);
      setAuBout(q === r.quartiers.length - 1 && e.x > r.largeur - 200);
      setXGrossier(Math.round(e.x / 20) * 20);
      const v = vo ? null : voisinProche(e.x, ps);
      const p: Proche = v ? { type: 'voisin', id: v.id } : Math.abs(e.x - X_BOITE) < RAYON_BOITE ? { type: 'boite' } : null;
      setProchain((avant) => {
        if (avant === null || p === null) return avant === p ? avant : p;
        if (avant.type !== p.type) return p;
        return avant.type === 'voisin' && p.type === 'voisin' && avant.id !== p.id ? p : avant;
      });
      setSurTrace(d.traces.some((t) => Math.abs(t.x - e.x) < 34));

      // L'étiquette suit la personne d'à côté, sans quitter le cadre.
      const et = etiquetteRef.current;
      if (et && v) {
        const w = et.offsetWidth;
        et.style.left = `${Math.max(12 + w / 2, Math.min(cadre - 12 - w / 2, v.x - e.cam))}px`;
      }

      // La pastille : quelqu'un est là, hors du cadre.
      let cote: null | 'gauche' | 'droite' = null;
      if (ev.size && !vo) {
        const presents = ps.filter((x) => ev.has(x.id));
        const visibles = presents.some((x) => x.x > e.cam - 20 && x.x < e.cam + cadre + 20);
        if (presents.length && !visibles) {
          const plusPres = presents.reduce((a, b) => (Math.abs(a.x - e.x) < Math.abs(b.x - e.x) ? a : b));
          cote = plusPres.x > e.x ? 'droite' : 'gauche';
        }
      }
      setIndice(cote);
    };

    const cible = () => {
      const { rue: r, places: ps, voisinOuvert: vo } = lu.current;
      const cadre = largeurCadre();
      const voisin = vo ? ps.find((p) => p.id === vo)?.x ?? null : null;
      const cote = voisin != null && window.matchMedia?.('(min-width: 900px)').matches;
      return cibleCamera({ moi: e.x, cam: e.cam, cadre, monde: r.largeur, voisin, panneau: cote ? LARGEUR_PANNEAU : 0 });
    };

    const pas = (t: number) => {
      const { rue: r, panneauOuvert: po, reduit: rm } = lu.current;
      const dt = Math.min(0.05, (t - (e.dernier || t)) / 1000);
      e.dernier = t;
      let d = 0;
      if (!po && !rm) {
        if (e.gauche || e.tenu < 0) d -= 1;
        if (e.droite || e.tenu > 0) d += 1;
      }
      if (d) {
        e.cible = null;
        e.x = borner(e.x + d * VITESSE * dt, r.largeur);
        e.dir = d as 1 | -1;
      } else if (e.cible != null && !po) {
        const ecart = e.cible - e.x;
        if (rm || Math.abs(ecart) < 2) {
          e.x = e.cible;
          e.cible = null;
        } else {
          d = Math.sign(ecart);
          e.dir = d as 1 | -1;
          e.x += d * Math.min(Math.abs(ecart), VITESSE * 1.2 * dt);
        }
      }
      const enMarche = !!d || !!e.glisse?.bouge;
      setMarche(enMarche && !rm);
      setDir(e.dir);
      const c = cible();
      e.cam = rm ? c : e.cam + (c - e.cam) * Math.min(1, dt * 7);
      // Immobile et cadré : la boucle s'endort, aucune image ne tourne pour rien.
      if (!enMarche && e.cible == null && Math.abs(c - e.cam) < 0.5) {
        e.cam = c;
        peindre();
        e.boucle = 0;
        e.dernier = 0;
        return;
      }
      peindre();
      e.boucle = requestAnimationFrame(pas);
    };

    const reveiller = () => {
      if (!e.boucle) e.boucle = requestAnimationFrame(pas);
    };

    /** Saute à l'arrêt suivant (mouvement réduit) ou y marche (appui bref). */
    const versArret = (d: 1 | -1, marcher: boolean) => {
      const { rue: r, places: ps, reduit: rm } = lu.current;
      const a = arretSuivant(e.x, arrets(ps, r.quartiers, d), d);
      if (a == null) return;
      if (rm || !marcher) {
        e.x = borner(a, r.largeur);
        e.dir = d;
        e.cam = cible();
      } else {
        e.cible = borner(a, r.largeur);
      }
      reveiller();
    };

    const allerQuartier = (q: number) => {
      e.x = entreeDe(q, lu.current.rue.quartiers);
      e.dir = 1;
      e.cible = null;
      e.cam = cible();
      reveiller();
    };

    moteur.current = { reveiller, versArret, allerQuartier };

    // Clavier : flèches tenues pour marcher ; un plan après l'autre en mouvement réduit.
    const dansUnChamp = (t: EventTarget | null) =>
      !!(t as HTMLElement | null)?.closest?.('input, textarea, select, [contenteditable="true"], [role="dialog"], dialog');
    const toucheBas = (ev: KeyboardEvent) => {
      if (ev.key !== 'ArrowLeft' && ev.key !== 'ArrowRight') return;
      if (dansUnChamp(ev.target) || lu.current.panneauOuvert) return;
      if (!sceneRef.current?.contains(document.activeElement) && document.activeElement !== document.body) return;
      ev.preventDefault();
      const d = ev.key === 'ArrowLeft' ? -1 : 1;
      if (lu.current.reduit) {
        if (!ev.repeat) versArret(d, false);
        return;
      }
      if (d < 0) e.gauche = true;
      else e.droite = true;
      reveiller();
    };
    const toucheHaut = (ev: KeyboardEvent) => {
      if (ev.key === 'ArrowLeft') e.gauche = false;
      if (ev.key === 'ArrowRight') e.droite = false;
    };
    const flou = () => {
      e.gauche = e.droite = false;
      e.tenu = 0;
      setAppui(0);
    };
    // Glisser au doigt dans la rue (le début est posé par `onPointerDown` de la scène).
    const glisse = (ev: PointerEvent) => {
      const g = e.glisse;
      if (!g || g.id !== ev.pointerId || lu.current.panneauOuvert) return;
      const dx = ev.clientX - g.x;
      g.x = ev.clientX;
      if (Math.abs(ev.clientX - g.x0) > 6) g.bouge = true;
      if (!g.bouge || lu.current.reduit) return;
      e.x = borner(e.x - dx * 1.1, lu.current.rue.largeur);
      if (dx) e.dir = dx < 0 ? 1 : -1;
      reveiller();
    };
    const glisseFin = (ev: PointerEvent) => {
      const g = e.glisse;
      if (!g || g.id !== ev.pointerId) return;
      const total = ev.clientX - g.x0;
      e.glisse = null;
      if (lu.current.reduit && Math.abs(total) > 40) versArret(total < 0 ? 1 : -1, false);
      reveiller();
    };

    window.addEventListener('keydown', toucheBas);
    window.addEventListener('keyup', toucheHaut);
    window.addEventListener('blur', flou);
    window.addEventListener('pointermove', glisse);
    window.addEventListener('pointerup', glisseFin);
    window.addEventListener('pointercancel', glisseFin);
    const ro = typeof ResizeObserver !== 'undefined' ? new ResizeObserver(() => reveiller()) : null;
    if (ro && sceneRef.current) ro.observe(sceneRef.current);
    reveiller();
    return () => {
      cancelAnimationFrame(e.boucle);
      e.boucle = 0;
      moteur.current = null;
      window.removeEventListener('keydown', toucheBas);
      window.removeEventListener('keyup', toucheHaut);
      window.removeEventListener('blur', flou);
      window.removeEventListener('pointermove', glisse);
      window.removeEventListener('pointerup', glisseFin);
      window.removeEventListener('pointercancel', glisseFin);
      ro?.disconnect();
    };
  }, []);

  // Panneau, présence, rue ou étiquette qui change : on recadre et on repeint à l'image suivante.
  useEffect(() => {
    moteur.current?.reveiller();
  }, [panneauOuvert, voisinOuvert, rue, eveilles, prochain, reduit]);

  // Les flèches à l'écran : appui maintenu pour marcher, appui bref jusqu'à la personne suivante.
  const sens = (el: HTMLElement): 1 | -1 => (el.dataset.sens === '-1' ? -1 : 1);
  const flecheBas = (ev: React.PointerEvent<HTMLButtonElement>) => {
    if (ev.button !== 0 && ev.pointerType === 'mouse') return;
    const d = sens(ev.currentTarget);
    ev.preventDefault();
    ev.currentTarget.setPointerCapture?.(ev.pointerId);
    setAppui(d);
    if (reduit) {
      moteur.current?.versArret(d, false);
      return;
    }
    const e = etat.current;
    e.tenu = d;
    e.debutAppui = performance.now();
    moteur.current?.reveiller();
  };
  const flecheHaut = (ev: React.SyntheticEvent<HTMLButtonElement>) => {
    const d = sens(ev.currentTarget);
    setAppui(0);
    const e = etat.current;
    if (e.tenu !== d) return;
    e.tenu = 0;
    if (performance.now() - e.debutAppui < BREF_MS) moteur.current?.versArret(d, true);
  };
  // Activation au clavier d'un bouton (Entrée, Espace) : on va jusqu'à l'arrêt suivant.
  const flecheClic = (ev: React.MouseEvent<HTMLButtonElement>) => {
    if (ev.detail === 0) moteur.current?.versArret(sens(ev.currentTarget), !reduit);
  };
  const glisseDebut = (ev: React.PointerEvent) => {
    if ((ev.target as HTMLElement).closest('button, a, input, textarea, [role="dialog"]')) return;
    etat.current.glisse = { x0: ev.clientX, x: ev.clientX, id: ev.pointerId, bouge: false };
  };

  const voisinProcheV = prochain?.type === 'voisin' ? parId.get(prochain.id) ?? null : null;
  const procheEveil = voisinProcheV ? eveilles.has(voisinProcheV.id) : false;
  const procheMot = voisinProcheV ? motEnAttente(voisinProcheV) : false;

  // Ce que dit la région vivante : la personne d'à côté, sinon le quartier. Un texte qui change est annoncé.
  const palierCourant = rue.quartiers[quartier]?.palier ?? 'tout_pres';
  const nomQuartier = NOMS_QUARTIERS[palierCourant];
  const annonce =
    prochain?.type === 'boite'
      ? boiteLevee
        ? 'Un mot t’attend dans ta boîte, devant ta porte.'
        : 'Ta porte est juste là : ta boîte à mots et l’atelier de ton avatar.'
      : voisinProcheV
        ? procheEveil
          ? `${voisinProcheV.pseudo} est là en ce moment, juste à côté de toi.`
          : `${voisinProcheV.pseudo} se repose ici.`
        : PHRASES_QUARTIERS[palierCourant];

  const indiceMarche = voisins.length === 0
    ? PASSAGE_VIDE
    : auBout
      ? 'Tu es au bout du Passage. Reviens sur tes pas quand tu veux.'
      : surTrace
        ? 'Une trace à la craie : quelqu’un est passé par ici.'
        : 'Avance pour croiser du monde.';

  let action: ReactNode = null;
  if (prochain?.type === 'boite') {
    action = (
      <button type="button" onClick={onBoite} className="ps-apparait inline-flex min-h-[52px] max-w-full items-center justify-center rounded-full bg-coral px-4 py-1.5 text-center text-[15px] font-semibold leading-tight text-white shadow-pop hover:bg-terracotta focus-visible:shadow-focus focus-visible:outline-none">
        {boiteLevee ? 'Ouvrir ta boîte à mots' : 'Entrer chez toi'}
      </button>
    );
  } else if (voisinProcheV) {
    const mode = procheMot ? 'lire' : procheEveil ? 'direct' : 'mot';
    const libelle = procheMot ? 'Lire le mot qui t’attend' : procheEveil ? `Dire bonjour à ${voisinProcheV.pseudo}` : `Laisser un mot à ${voisinProcheV.pseudo}`;
    action = (
      <button
        type="button"
        onClick={() => onOuvrir(voisinProcheV.id, mode)}
        className="ps-apparait inline-flex min-h-[52px] max-w-full items-center justify-center rounded-full bg-coral px-4 py-1.5 text-center text-[15px] font-semibold leading-tight text-white shadow-pop hover:bg-terracotta focus-visible:shadow-focus focus-visible:outline-none"
      >
        {libelle}
      </button>
    );
  } else {
    action = <div className="ps-hud rounded-full px-3.5 py-2 text-center text-sm leading-snug">{indiceMarche}</div>;
  }

  const flecheClasse = 'ps-hud ps-fleche grid h-[60px] w-[60px] flex-none place-items-center rounded-full text-coral shadow-soft focus-visible:shadow-focus focus-visible:outline-none';

  return (
    <section
      ref={sceneRef}
      className="ps-scene"
      data-ciel={ciel}
      tabIndex={0}
      aria-roledescription="scène"
      aria-label="Le Passage. Utilise les flèches gauche et droite pour reculer ou avancer."
      aria-describedby="passage-aide"
      onPointerDown={glisseDebut}
      data-testid="passage-scene"
    >
      <div className="pointer-events-none absolute inset-0" aria-hidden="true">
        <div className="ps-astre" />
        {[[6, 10, 2.5, 2.6], [17, 26, 2, 3.1], [29, 8, 3, 2.2], [41, 30, 2, 3.4], [52, 14, 2.5, 2.8], [63, 6, 2, 3], [72, 28, 2.5, 2.4], [90, 34, 2, 3.2]].map(([l, t, s, d], i) => (
          <span key={i} className="ps-etoile" style={{ left: `${l}%`, top: `${t}%`, width: s, height: s, ['--dur' as string]: `${d}s` }} />
        ))}
        {[[8, 9, 52, 15], [44, 19, 36, 12], [66, 7, 44, 13]].map(([l, t, w, h], i) => (
          <span key={i} className="ps-nuage" style={{ left: `${l}%`, top: `${t}%`, width: w, height: h }} />
        ))}
      </div>
      <div ref={loinRef} className="ps-couche" aria-hidden="true">
        <Silhouettes {...loin} hauteur={300} teinte="var(--passage-silhouette-loin)" />
      </div>
      <div ref={procheRef} className="ps-couche" aria-hidden="true">
        <Silhouettes {...proche} hauteur={190} teinte="var(--passage-silhouette-proche)" />
      </div>

      <div ref={mondeRef} className="ps-monde" style={{ width: rue.largeur }} aria-hidden="true">
        {rue.quartiers.map((q, i) => (
          <PassageQuartier
            key={q.palier}
            quartier={q}
            premier={i === 0}
            batiments={decor.batiments.filter((b) => b.x >= q.debut && b.x < q.fin)}
            arbres={decor.arbres.filter((a) => a.x >= q.debut && a.x < q.fin)}
            lampes={decor.lampes.filter((l) => l.x >= q.debut && l.x < q.fin)}
            traces={decor.traces.filter((t) => t.x >= q.debut && t.x < q.fin)}
          />
        ))}
        <PorteBoite levee={boiteLevee} />
        {places.map((p) => {
          const v = parId.get(p.id)!;
          const eveil = eveilles.has(v.id);
          const pourToi = motEnAttente(v);
          const dirV = eveil && Math.abs(p.x - xGrossier) < 170 ? (xGrossier < p.x ? -1 : 1) : p.dir;
          return (
            <div key={v.id} data-voisin={v.id} data-eveil={eveil ? 'true' : 'false'}>
              <div className="ps-porte-voisin" style={{ left: p.x - 60 }}>
                <PorteVoisin eveil={eveil} ciel={ciel} />
              </div>
              <div className={`ps-membre${eveil ? ' ps-eveil' : ''}${dirV < 0 ? ' ps-gauche' : ''}`} style={{ transform: `translateX(calc(${p.x}px - 50%))` }}>
                <div className="ps-flip">
                  <Avatar config={v.avatar} pose={eveil ? 'debout' : 'sommeil'} delai={p.delai} />
                </div>
                {!eveil && <span className="ps-songe">{ciel === 'jour' ? ICONE_VOLETS : ICONE_LUNE}</span>}
              </div>
              {(pourToi || motsDeposes.has(v.id)) && (
                <div className={`ps-mot${pourToi ? ' ps-mot-pour-toi' : ''}`} style={{ left: p.x + 36 }} data-mot={pourToi ? 'pour-toi' : 'depose'}>
                  <Enveloppe pourToi={pourToi} />
                </div>
              )}
            </div>
          );
        })}
        <div ref={moiRef} className={`ps-membre ps-moi${dir < 0 ? ' ps-gauche' : ''}`} data-testid="passage-moi">
          <span className="ps-repere" aria-hidden="true">
            <svg viewBox="0 0 24 24" width="13" height="13"><path fill="currentColor" d="M12 21s-7.5-4.6-9.6-9.1C1 8.8 2.8 5 6.4 5c2.1 0 3.5 1.2 4.3 2.5h2.6C14.1 6.2 15.5 5 17.6 5 21.2 5 23 8.8 21.6 11.9 19.5 16.4 12 21 12 21z" /></svg>
          </span>
          <div className="ps-flip">
            <Avatar config={moiAvatar} pose={marche ? 'marche' : 'debout'} delai={-1.3} />
          </div>
        </div>
      </div>

      {/* HUD : le quartier et ses points */}
      <div className={`ps-hud absolute left-3 top-3 z-20 rounded-[18px] pb-0.5 pl-3.5 pr-1.5 pt-2 ${panneauOuvert ? 'max-[759px]:invisible' : ''}`}>
        <div className="pr-2 font-head text-lg font-bold leading-tight" data-testid="passage-quartier">{nomQuartier}</div>
        <div className="-ml-3 flex" role="group" aria-label="Quartiers">
          {rue.quartiers.map((q, i) => (
            <button
              key={q.palier}
              type="button"
              onClick={() => moteur.current?.allerQuartier(i)}
              aria-label={ALLER_QUARTIERS[q.palier]}
              aria-current={i === quartier ? 'true' : undefined}
              className="grid h-11 w-11 place-items-center rounded-xl focus-visible:shadow-focus focus-visible:outline-none"
            >
              <span className={`block h-[9px] rounded-full transition-all ${i === quartier ? 'w-6 bg-coral' : 'w-[9px] bg-muted/40'}`} />
            </button>
          ))}
        </div>
      </div>

      <button
        type="button"
        onClick={onAtelier}
        className={`ps-hud absolute right-3 top-3 z-20 inline-flex min-h-12 items-center gap-2 rounded-full py-1 pl-1 pr-3.5 text-sm font-medium hover:border-coral focus-visible:shadow-focus focus-visible:outline-none max-[439px]:pr-1 ${panneauOuvert ? 'max-[759px]:invisible' : ''}`}
      >
        <span className="grid h-10 w-10 place-items-center overflow-hidden rounded-full bg-sand" aria-hidden="true">
          <Avatar config={moiAvatar} cadre="portrait" fige className="h-10 w-10" />
        </span>
        {/* Sous 440 px, le libellé recouvrait le dernier point des quartiers
            (mesuré en E2E, Q12) : le portrait seul reste, le nom accessible aussi. */}
        <span className="max-[439px]:sr-only">Mon avatar</span>
      </button>

      {indice && !panneauOuvert && (
        <div
          className={`ps-hud absolute top-[94px] z-[19] flex max-w-[200px] items-center gap-2 rounded-2xl px-3 py-2 text-[13px] leading-snug ${indice === 'droite' ? 'right-3' : 'left-3 flex-row-reverse text-right'}`}
          data-testid="passage-indice-eveil"
        >
          <span className="ps-lueur-eveil h-2.5 w-2.5 flex-none rounded-full bg-gold" aria-hidden="true" />
          <span>Quelqu’un est là, plus loin</span>
          <span className="flex-none font-semibold text-coral" aria-hidden="true">{indice === 'droite' ? '→' : '←'}</span>
        </div>
      )}

      {voisinProcheV && !panneauOuvert && (
        <div ref={etiquetteRef} className="ps-etiquette ps-hud rounded-2xl bg-surface px-3 py-2.5 shadow-pop" style={{ bottom: 'calc(var(--ps-pieds) + var(--ps-av) * 0.98 + 10px)' }} aria-hidden="true">
          <div className="flex flex-wrap items-center gap-2 font-head text-[17px] font-bold leading-tight">
            {voisinProcheV.pseudo}
            {procheEveil ? (
              <span className="inline-flex items-center gap-1.5 rounded-full bg-gold/25 px-2 py-1 font-sans text-xs font-medium text-coral-dark dark:text-gold">
                <i className="h-[7px] w-[7px] rounded-full bg-gold" />Là en ce moment
              </span>
            ) : (
              <span className="inline-flex items-center gap-1 rounded-full bg-fill-subtle px-2 py-1 font-sans text-xs font-medium text-muted">Se repose</span>
            )}
          </div>
          {voisinProcheV.phrase && <p className="mt-1 text-[13.5px] leading-snug text-muted">« {voisinProcheV.phrase} »</p>}
          {procheMot && <p className="mt-1 text-[12.5px] italic text-muted">Un mot t’attend à ses pieds.</p>}
        </div>
      )}

      <div className="pointer-events-none absolute inset-x-0 bottom-3 z-[22] flex items-center justify-between gap-2.5 px-3">
        <button
          type="button"
          aria-label="Reculer"
          className={`pointer-events-auto ${flecheClasse}`}
          data-appui={appui === -1 ? 'true' : 'false'}
          data-sens="-1"
          onPointerDown={flecheBas}
          onPointerUp={flecheHaut}
          onPointerCancel={flecheHaut}
          onLostPointerCapture={flecheHaut}
          onClick={flecheClic}
        >
          <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M15 5l-7 7 7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
        <div className={`pointer-events-auto flex min-w-0 flex-1 justify-center ${panneauOuvert ? 'invisible' : ''}`} data-testid="passage-action">{action}</div>
        <button
          type="button"
          aria-label="Avancer"
          className={`pointer-events-auto ${flecheClasse}`}
          data-appui={appui === 1 ? 'true' : 'false'}
          data-sens="1"
          onPointerDown={flecheBas}
          onPointerUp={flecheHaut}
          onPointerCancel={flecheHaut}
          onLostPointerCapture={flecheHaut}
          onClick={flecheClic}
        >
          <svg viewBox="0 0 24 24" width="26" height="26" aria-hidden="true"><path d="M9 5l7 7-7 7" fill="none" stroke="currentColor" strokeWidth="2.6" strokeLinecap="round" strokeLinejoin="round" /></svg>
        </button>
      </div>

      <p className="sr-only" aria-live="polite">{annonce}</p>
      {panneau}
    </section>
  );
}

function Silhouettes({ largeur, formes, hauteur, teinte }: { largeur: number; formes: ReturnType<typeof silhouettes>['formes']; hauteur: number; teinte: string }) {
  return (
    <svg width={largeur} height={hauteur} viewBox={`0 0 ${largeur} ${hauteur}`} fill={teinte}>
      {formes.map((f, i) =>
        f.t === 'rect' ? <rect key={i} x={f.x} y={f.y} width={f.w} height={f.h} rx={2} /> : f.t === 'cercle' ? <circle key={i} cx={f.cx} cy={f.cy} r={f.r} /> : <path key={i} d={f.d} />,
      )}
    </svg>
  );
}
