import type { Palier } from '@/lib/passage/quartiers';

/**
 * La géométrie de la rue du Passage (spec 014, US1, T034), sans React.
 *
 * Tout ce qui se calcule se calcule ici, pour être testé sans navigateur :
 * la largeur de chaque quartier, la place de chaque voisin, les arrêts du
 * mouvement réduit, la caméra, le ciel de l'heure et le décor.
 *
 * Deux règles de confidentialité tiennent à ce fichier :
 * - la place d'un voisin ne dépend que de son **rang** dans la liste du
 *   serveur, déjà mélangée dans chaque palier. Rien ici ne lit de distance ;
 *   deux voisins d'un même quartier ne se classent pas ;
 * - le décor est tiré d'une graine **fixe**, la même pour tout le monde : il ne
 *   dit rien de la membre qui regarde, et la rue garde son visage d'une visite
 *   à l'autre.
 */

/* ───────────────────────── Constantes de la rue ───────────────────────── */

/** Largeur minimale d'un quartier, en pixels du monde. */
export const LARGEUR_QUARTIER_MIN = 1100;
/** Espace réservé à chaque voisin dans un quartier : la figurine et sa marche. */
export const PAS_VOISIN = 190;
/** Ta porte et ta boîte, au tout début de la rue. */
export const X_PORTE = 92;
export const X_BOITE = 150;
/** Là où tu apparais en entrant. */
export const X_DEPART = 260;
/** Marge de la rue : on ne marche pas hors du cadre. */
export const MARGE = 60;
/** Vitesse de marche, en pixels par seconde. */
export const VITESSE = 190;
/** Hauteur du décor (façades), en pixels. */
export const HAUTEUR_FACADES = 360;
/** Distance sous laquelle un voisin est « juste à côté ». */
export const RAYON_PROCHE = 78;
/** Distance sous laquelle ta boîte est à portée. */
export const RAYON_BOITE = 120;

/** Le début d'un quartier est occupé par son panneau, le premier aussi par ta maison. */
const ENTREE_PREMIER = 480;
const ENTREE = 200;
const SORTIE = 80;

/* ───────────────────────── Hasard reproductible ───────────────────────── */

/** Un générateur pseudo-aléatoire à graine (mulberry32) : le même décor pour tout le monde. */
export function graine(n: number): () => number {
  let a = n | 0;
  return () => {
    a = (a + 0x6d2b79f5) | 0;
    let t = Math.imul(a ^ (a >>> 15), 1 | a);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const GRAINE_DECOR = 2026;

/* ───────────────────────── Quartiers et places ───────────────────────── */

export type QuartierRue = { palier: Palier; debut: number; fin: number };
export type Place = { voisinId: string; x: number; palier: Palier; dir: 1 | -1; delai: number };
export type Rue = { quartiers: QuartierRue[]; largeur: number; places: Place[] };

/** Les quatre quartiers toujours dessinés ; « Plus loin » ne s'ajoute que s'il est habité. */
const QUARTIERS_FIXES: readonly Palier[] = ['tout_pres', 'ville', 'departement', 'region'];

/**
 * Pose la rue : un quartier par palier, assez large pour ses habitants, et
 * chacun à sa place, dans l'ordre reçu. Le léger décalage de chaque place vient
 * de la graine du décor et du rang, jamais de la personne.
 */
export function poserRue(voisins: readonly { id: string; palier: Palier }[]): Rue {
  const parPalier = new Map<Palier, string[]>();
  for (const v of voisins) parPalier.set(v.palier, [...(parPalier.get(v.palier) ?? []), v.id]);

  const paliers = parPalier.get('plus_loin')?.length ? [...QUARTIERS_FIXES, 'plus_loin' as const] : QUARTIERS_FIXES;
  const alea = graine(GRAINE_DECOR + 7);
  const quartiers: QuartierRue[] = [];
  const places: Place[] = [];
  let x = 0;
  paliers.forEach((palier, q) => {
    const ids = parPalier.get(palier) ?? [];
    const entree = q === 0 ? ENTREE_PREMIER : ENTREE;
    const largeur = Math.max(LARGEUR_QUARTIER_MIN, entree + SORTIE + ids.length * PAS_VOISIN);
    const debut = x;
    const fin = x + largeur;
    const pas = (largeur - entree - SORTIE) / Math.max(1, ids.length);
    ids.forEach((voisinId, i) => {
      const jeu = (alea() - 0.5) * pas * 0.3;
      places.push({
        voisinId,
        palier,
        x: Math.round(debut + entree + pas * (i + 0.5) + jeu),
        dir: alea() < 0.5 ? 1 : -1,
        delai: -Math.round(alea() * 600) / 100,
      });
    });
    quartiers.push({ palier, debut, fin });
    x = fin;
  });
  return { quartiers, largeur: x, places };
}

/** L'indice du quartier sous `x`. */
export function quartierA(x: number, quartiers: readonly QuartierRue[]): number {
  const i = quartiers.findIndex((q) => x < q.fin);
  return i < 0 ? quartiers.length - 1 : i;
}

/** Garde une position dans la rue. */
export function borner(x: number, largeur: number): number {
  return Math.max(MARGE, Math.min(largeur - MARGE, x));
}

/** L'endroit où l'on arrive dans un quartier par ses points. */
export function entreeDe(q: number, quartiers: readonly QuartierRue[]): number {
  const qu = quartiers[q];
  if (!qu) return X_DEPART;
  // Au-delà du premier, on arrive juste après le panneau du quartier, sans le cacher.
  return q === 0 ? X_DEPART : qu.debut + 230;
}

/**
 * Les arrêts du mouvement réduit et de l'appui bref : à côté de chaque voisin
 * (du côté d'où l'on vient), devant ta boîte et à l'entrée de chaque quartier.
 */
export function arrets(places: readonly Pick<Place, 'x'>[], quartiers: readonly QuartierRue[], dir: 1 | -1): number[] {
  const a = places.map((p) => p.x - 56 * dir);
  a.push(X_BOITE + 110);
  quartiers.forEach((_, q) => a.push(entreeDe(q, quartiers)));
  return a.sort((x, y) => x - y);
}

/** L'arrêt suivant dans une direction, ou `null` au bout de la rue. */
export function arretSuivant(x: number, liste: readonly number[], dir: 1 | -1): number | null {
  if (dir > 0) return liste.find((v) => v > x + 8) ?? null;
  for (let i = liste.length - 1; i >= 0; i--) if (liste[i] < x - 8) return liste[i];
  return null;
}

/**
 * La caméra à zone morte : elle ne suit que si tu sors du tiers central. Avec
 * un panneau ouvert sur un grand écran, elle cadre les deux personnes à gauche
 * du panneau.
 */
export function cibleCamera(o: {
  moi: number;
  cam: number;
  cadre: number;
  monde: number;
  voisin?: number | null;
  panneau?: number;
}): number {
  const { moi, cadre, monde } = o;
  const max = Math.max(0, monde - cadre);
  if (o.voisin != null && o.panneau) {
    const utile = cadre - o.panneau;
    return Math.max(0, Math.min(max, (moi + o.voisin) / 2 - utile / 2));
  }
  let c = o.cam;
  const sx = moi - c;
  if (sx < cadre * 0.3) c = moi - cadre * 0.3;
  if (sx > cadre * 0.64) c = moi - cadre * 0.64;
  return Math.max(0, Math.min(max, c));
}

/** Le voisin le plus proche à portée de main, ou `null`. */
export function voisinProche<T extends { x: number }>(moi: number, places: readonly T[]): T | null {
  let meilleur: T | null = null;
  let d = RAYON_PROCHE;
  for (const p of places) {
    const e = Math.abs(p.x - moi);
    if (e < d) {
      d = e;
      meilleur = p;
    }
  }
  return meilleur;
}

/* ───────────────────────── Le ciel de l'heure ───────────────────────── */

export type Ciel = 'jour' | 'soir' | 'nuit';

/** Le ciel selon l'heure locale : le soir de 18 h à 22 h et à l'aube, la nuit de 22 h à 6 h. */
export function cielDeLHeure(heure: number): Ciel {
  if (heure >= 22 || heure < 6) return 'nuit';
  if (heure >= 18 || heure < 8) return 'soir';
  return 'jour';
}

/* ───────────────────────── Le décor ───────────────────────── */

export type Fenetre = { x: number; y: number; w: number; h: number; allumee: boolean };
export type Batiment = {
  forme: 'boutique' | 'immeuble' | 'maison';
  x: number;
  y: number;
  w: number;
  h: number;
  teinte: 1 | 2 | 3;
  fenetres: Fenetre[];
  porte: { x: number; w: number; h: number };
};
export type Arbre = { forme: 'rond' | 'sapin'; x: number; h: number; r: number };
export type Trace = { x: number; bas: number; forme: number; rotation: number };
export type Lampe = { x: number };
export type Decor = { batiments: Batiment[]; arbres: Arbre[]; lampes: Lampe[]; traces: Trace[] };

/** Les tracés des traces à la craie : cœur, spirale, étoile, vague, sourire, flèche. */
export const FORMES_TRACES = Object.freeze([
  'M0 6 C-6 -2 -14 6 0 16 C14 6 6 -2 0 6 Z',
  'M0 0 m-1 0 a1 1 0 1 1 2 0 a3 3 0 1 1 -6 0 a5 5 0 1 1 10 0 a7 7 0 1 1 -14 0',
  'M0 -9 L2.6 -2.8 L9 -2.8 L3.8 1.2 L5.8 8 L0 4 L-5.8 8 L-3.8 1.2 L-9 -2.8 L-2.6 -2.8 Z',
  'M-8 0 Q-4 -8 0 0 Q4 8 8 0 Q12 -8 16 0',
  'M0 0 m-7 0 a7 7 0 1 0 14 0 a7 7 0 1 0 -14 0 M-3 -1 v.5 M3 -1 v.5 M-3.5 3 q3.5 3 7 0',
  'M-10 0 H8 M3 -5 L8 0 L3 5',
]);

/**
 * Le décor de la rue, quartier par quartier : boutiques serrées tout près,
 * immeubles en ville, maisons et jardins dans le département, champs et sapins
 * dans la région. Tout vient de la graine fixe.
 */
export function construireDecor(quartiers: readonly QuartierRue[]): Decor {
  const alea = graine(GRAINE_DECOR);
  const r = (a: number, b: number) => a + alea() * (b - a);
  const teinte = () => (1 + Math.floor(alea() * 3)) as 1 | 2 | 3;
  const H = HAUTEUR_FACADES;
  const batiments: Batiment[] = [];
  const arbres: Arbre[] = [];
  const lampes: Lampe[] = [];
  const traces: Trace[] = [];

  quartiers.forEach((q, i) => {
    const debut = i === 0 ? 190 : q.debut + 40;
    const fin = q.fin - 40;
    let x = debut;
    if (q.palier === 'tout_pres') {
      while (x < fin - 150) {
        const w = Math.round(r(150, 210));
        const h = Math.round(r(228, 300));
        const fenetres: Fenetre[] = [];
        for (let ry = H - h + 20; ry < H - 160; ry += 54) {
          for (let k = 0; k < 3; k++) fenetres.push({ x: Math.round(x + 24 + (k * (w - 40)) / 3), y: Math.round(ry), w: 26, h: 34, allumee: alea() < 0.55 });
        }
        fenetres.push({ x: x + 14, y: H - 78, w: Math.round(w * 0.55), h: 70, allumee: alea() < 0.55 });
        batiments.push({ forme: 'boutique', x, y: H - h, w, h, teinte: teinte(), fenetres, porte: { x: Math.round(x + w * 0.66), w: Math.round(w * 0.24), h: 76 } });
        x += w + Math.round(r(0, 4));
      }
    } else if (q.palier === 'ville') {
      x += 80;
      while (x < fin - 120) {
        const w = Math.round(r(110, 150));
        const h = Math.round(r(270, 350));
        const cols = Math.floor((w - 16) / 32);
        const fenetres: Fenetre[] = [];
        for (let ry = H - h + 16; ry < H - 80; ry += 46) for (let k = 0; k < cols; k++) fenetres.push({ x: x + 12 + k * 32, y: Math.round(ry), w: 22, h: 30, allumee: alea() < 0.5 });
        batiments.push({ forme: 'immeuble', x, y: H - h, w, h, teinte: teinte(), fenetres, porte: { x: Math.round(x + w / 2 - 15), w: 30, h: 62 } });
        const ecart = Math.round(r(50, 110));
        if (ecart > 70) arbres.push({ forme: 'rond', x: Math.round(x + w + ecart / 2), h: 56, r: 26 });
        x += w + ecart;
      }
    } else if (q.palier === 'departement') {
      x += 100;
      while (x < fin - 110) {
        const w = Math.round(r(96, 132));
        const h = Math.round(r(76, 96));
        batiments.push({
          forme: 'maison', x, y: H - h, w, h, teinte: teinte(),
          fenetres: [{ x: x + 14, y: H - h + 18, w: 26, h: 26, allumee: alea() < 0.5 }],
          porte: { x: x + w - 38, w: 24, h: 52 },
        });
        const ecart = Math.round(r(90, 170));
        if (alea() < 0.6) arbres.push({ forme: 'rond', x: Math.round(x + w + ecart / 2), h: 70, r: 24 });
        x += w + ecart;
      }
    } else {
      x += 40;
      while (x < fin - 40) {
        arbres.push({ forme: 'sapin', x: Math.round(x + 22), h: Math.round(r(70, 110)), r: 22 });
        x += Math.round(r(70, 160));
      }
    }
    // Des lampadaires en ville et tout près, plus espacés ensuite ; aucun en campagne.
    if (q.palier === 'tout_pres' || q.palier === 'ville' || q.palier === 'departement') {
      const pas = q.palier === 'departement' ? 640 : 380;
      for (let lx = q.debut + (i === 0 ? 300 : 160); lx < q.fin - 80; lx += pas) lampes.push({ x: lx });
    }
    // Les traces à la craie : quelqu'un est passé par ici.
    const nb = Math.max(2, Math.round((q.fin - q.debut) / 450));
    for (let k = 0; k < nb; k++) {
      traces.push({
        x: Math.round(r(q.debut + (i === 0 ? 300 : 60), q.fin - 60)),
        bas: Math.round(r(40, 60)),
        forme: Math.floor(alea() * FORMES_TRACES.length),
        rotation: Math.round(r(-25, 25)),
      });
    }
  });
  return { batiments, arbres, lampes, traces };
}

export type Silhouette =
  | { t: 'rect'; x: number; y: number; w: number; h: number }
  | { t: 'cercle'; cx: number; cy: number; r: number }
  | { t: 'chemin'; d: string };

/**
 * Les silhouettes d'une couche lointaine (parallaxe) : immeubles et arbres
 * ronds près de chez soi, maisons et sapins plus loin.
 */
export function silhouettes(largeurMonde: number, facteur: number, hauteur: number, densite: number, quartiers: readonly QuartierRue[], decalage: number): { largeur: number; formes: Silhouette[] } {
  const alea = graine(GRAINE_DECOR + decalage);
  const r = (a: number, b: number) => a + alea() * (b - a);
  const largeur = Math.ceil(largeurMonde * facteur + 1600);
  const formes: Silhouette[] = [];
  let x = 0;
  while (x < largeur) {
    const q = quartierA(x / facteur, quartiers);
    const choix = alea();
    const t = q <= 1 ? (choix < 0.75 ? 'b' : 't') : q === 2 ? (choix < 0.5 ? 'h' : choix < 0.75 ? 't' : 'p') : choix < 0.66 ? 'p' : 't';
    let w = 0;
    if (t === 'b') {
      w = r(34, 76) * densite;
      const h = r(0.45, 1) * hauteur * (q === 0 ? 0.8 : 1);
      formes.push({ t: 'rect', x, y: hauteur - h, w, h });
    } else if (t === 't') {
      w = r(22, 34) * densite;
      const h = r(0.3, 0.45) * hauteur;
      formes.push({ t: 'cercle', cx: x + w / 2, cy: hauteur - h, r: w / 2 }, { t: 'rect', x: x + w / 2 - w * 0.11, y: hauteur - h, w: w * 0.22, h });
    } else if (t === 'p') {
      w = r(20, 30) * densite;
      const h = r(0.32, 0.5) * hauteur;
      formes.push({ t: 'chemin', d: `M${x.toFixed(1)} ${(hauteur - h * 0.25).toFixed(1)}L${(x + w / 2).toFixed(1)} ${(hauteur - h).toFixed(1)}L${(x + w).toFixed(1)} ${(hauteur - h * 0.25).toFixed(1)}Z` });
      formes.push({ t: 'rect', x: x + w / 2 - w * 0.09, y: hauteur - h * 0.27, w: w * 0.18, h: h * 0.27 });
    } else {
      w = r(36, 54) * densite;
      const h = r(0.22, 0.3) * hauteur;
      formes.push({ t: 'rect', x, y: hauteur - h * 0.6, w, h: h * 0.6 });
      formes.push({ t: 'chemin', d: `M${(x - 2).toFixed(1)} ${(hauteur - h * 0.6).toFixed(1)}L${(x + w / 2).toFixed(1)} ${(hauteur - h).toFixed(1)}L${(x + w + 2).toFixed(1)} ${(hauteur - h * 0.6).toFixed(1)}Z` });
    }
    x += w + (t === 'b' ? r(4, 22) : r(18, 120));
  }
  return { largeur, formes };
}
