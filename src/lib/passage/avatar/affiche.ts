/**
 * Rendu « Affiche » des avatars du Passage (spec 014, R7, FR-011) : la
 * géométrie, sans React ni DOM.
 *
 * Porté du prototype adulte validé (`getlibre/014-avatars-adultes`,
 * `moteur.js`), **direction Affiche seulement** : des aplats sans contour ni
 * visage, un profil de nez, une ombre d'un seul côté. Figurine, Croquis et
 * Découpage sont écartés. Le module rend un arbre de formes (`Noeud`) que
 * `Avatar.tsx` transforme en éléments React : aucune chaîne HTML, aucun
 * `innerHTML`.
 *
 * Seuls des index de catalogue entrent ici, traduits par `traitsDe()` après la
 * même liste blanche que le serveur. Les couleurs ne sont que des `var(--av-*)`
 * et des `var(--passage-*)` : aucune valeur en dur (FR-044).
 *
 * Écarts voulus avec le prototype :
 * - les taches de rousseur forment un semis sous la ligne des yeux, sur la
 *   pommette et le nez. Alignées à hauteur des yeux, elles passaient pour des
 *   yeux clos ;
 * - le perron prend les tokens `--passage-perron*`, lisibles de nuit, et sa
 *   lueur de porte ;
 * - le pin's cœur prend `--av-t-corail` plutôt que `--coral`, qui change avec
 *   le thème de la personne qui regarde.
 */
import { CHAMPS, OPTIONS } from './catalogue';
import { validerAvatar } from './valider';

// ── Traits : la config traduite en identifiants ────────────────────────────

export type Traits = {
  mo: string; ta: string; ag: string; mb: string; pe: number; ch: string; cc: string; ye: string; bo: string; pi: string;
  mq: string[]; mc: string; pd: string[]; ha: string; ba: string; c1: string; c2: string; c3: string; mf: string;
  co: string; lu: string; ac: string[]; pn: string[]; al: string; ob: string;
};

/**
 * Le rendu d'une config inconnue ou corrompue. La peau est imaginaire (menthe)
 * : il n'y a pas de teinte réelle par défaut (FR-012), et l'on ne fait passer
 * personne pour quelqu'un d'autre.
 */
export const TRAITS_PAR_DEFAUT: Readonly<Traits> = Object.freeze({
  mo: 'mediane', ta: 'moyenne', ag: 'jeunesse', mb: 'pied', pe: 12, ch: 'raides', cc: 'brun', ye: 'points', bo: 'sourire',
  pi: 'aucune', mq: [], mc: 'corail', pd: [], ha: 'pull', ba: 'pantalon', c1: 'corail', c2: 'nuit', c3: 'miel', mf: 'uni',
  co: 'aucune', lu: 'aucune', ac: [], pn: [], al: 'libre', ob: 'aucun',
});

/** Les traits d'une config, ou ceux par défaut si elle ne passe pas la liste blanche. Ne lève jamais. */
export function traitsDe(config: unknown): Traits {
  const c = validerAvatar(config);
  if (!c) return { ...TRAITS_PAR_DEFAUT, mq: [], pd: [], ac: [], pn: [] };
  const t: Record<string, unknown> = {};
  for (const champ of CHAMPS) {
    const liste = OPTIONS[champ.liste];
    const v = c[champ.cle];
    if (champ.multi) t[champ.cle] = ((v as number[] | undefined) ?? []).map((i) => liste[i].id);
    else if (champ.cle === 'pe') t.pe = (v as number | undefined) ?? 0;
    else t[champ.cle] = liste[(v as number | undefined) ?? 0].id;
  }
  return t as Traits;
}

// ── Arbre de formes ─────────────────────────────────────────────────────────

export type Noeud =
  | { t: 'path'; d: string; fill?: string; stroke?: string; sw?: number; op?: number; rond?: boolean; part?: string }
  | { t: 'circle'; cx: number; cy: number; r: number; fill?: string; stroke?: string; sw?: number; op?: number; part?: string }
  | { t: 'ellipse'; cx: number; cy: number; rx: number; ry: number; fill: string; part?: string }
  | { t: 'rect'; x: number; y: number; w: number; h: number; rx: number; fill: string; stroke: string; sw: number }
  | { t: 'line'; x1: number; y1: number; x2: number; y2: number; stroke: string; sw: number; op: number }
  | { t: 'g'; cls?: string; origine?: [number, number]; transform?: string; part?: string; enfants: Noeud[] };

export type Pose = 'debout' | 'marche' | 'perron' | 'sommeil';
export type Cadre = 'pied' | 'portrait';
/** Identifiants des `<defs>` propres à chaque SVG (dégradé d'ombre, motifs, lueur). */
export type Ids = { ombre: string; rayures: string; pois: string; lueur: string };

export type Dessin = { viewBox: string; noeuds: Noeud[] };

type Pt = [number, number];

// ── Géométrie (reprise du prototype) ───────────────────────────────────────

const f = (n: number) => Math.round(n * 10) / 10;
const pt = (p: Pt) => `${f(p[0])} ${f(p[1])}`;

/** Courbe lisse passant par les points (Catmull-Rom) : la base des formes organiques. */
function lisse(pts: Pt[], ferme = true): string {
  const n = pts.length;
  if (n < 2) return '';
  const get = (i: number) => (ferme ? pts[(i + n) % n] : pts[Math.max(0, Math.min(n - 1, i))]);
  let d = `M${pt(pts[0])}`;
  for (let i = 0; i < (ferme ? n : n - 1); i++) {
    const p0 = get(i - 1), p1 = get(i), p2 = get(i + 1), p3 = get(i + 2);
    d += `C${pt([p1[0] + (p2[0] - p0[0]) / 6, p1[1] + (p2[1] - p0[1]) / 6])} ${pt([p2[0] - (p3[0] - p1[0]) / 6, p2[1] - (p3[1] - p1[1]) / 6])} ${pt(p2)}`;
  }
  return d + (ferme ? 'Z' : '');
}
const poly = (pts: Pt[]) => 'M' + pts.map(pt).join('L') + 'Z';
const ell = (x: number, y: number, rx: number, ry: number) =>
  `M${f(x - rx)} ${f(y)}a${f(rx)} ${f(ry)} 0 1 0 ${f(2 * rx)} 0a${f(rx)} ${f(ry)} 0 1 0 ${f(-2 * rx)} 0Z`;
function rr(x: number, y: number, w: number, h: number, r: number): string {
  r = Math.min(r, w / 2, h / 2);
  return `M${f(x + r)} ${f(y)}H${f(x + w - r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + w)} ${f(y + r)}V${f(y + h - r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + w - r)} ${f(y + h)}H${f(x + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x)} ${f(y + h - r)}V${f(y + r)}A${f(r)} ${f(r)} 0 0 1 ${f(x + r)} ${f(y)}Z`;
}
function ellPts(cx: number, cy: number, rx: number, ry: number, rot = 0, n = 14): Pt[] {
  const c = Math.cos((rot * Math.PI) / 180), s = Math.sin((rot * Math.PI) / 180);
  return Array.from({ length: n }, (_, i) => {
    const a = (i / n) * 2 * Math.PI, x = Math.cos(a) * rx, y = Math.sin(a) * ry;
    return [cx + x * c - y * s, cy + x * s + y * c] as Pt;
  });
}
/** Membre : un tube autour d'une ligne brisée, largeur variable, bouts ronds ou francs. */
function membre(pts: Pt[], ws: number[], plat = false): string {
  const n = pts.length, G: Pt[] = [], D: Pt[] = [];
  for (let i = 0; i < n; i++) {
    const a = pts[Math.max(0, i - 1)], b = pts[Math.min(n - 1, i + 1)];
    let dx = b[0] - a[0], dy = b[1] - a[1];
    const l = Math.hypot(dx, dy) || 1;
    dx /= l; dy /= l;
    let r = ws[i] / 2;
    if (i > 0 && i < n - 1) {
      const u = [pts[i][0] - pts[i - 1][0], pts[i][1] - pts[i - 1][1]], v = [pts[i + 1][0] - pts[i][0], pts[i + 1][1] - pts[i][1]];
      const cos = (u[0] * v[0] + u[1] * v[1]) / (Math.hypot(u[0], u[1]) * Math.hypot(v[0], v[1]) || 1);
      r /= Math.max(0.62, Math.sqrt((1 + cos) / 2));
    }
    G.push([pts[i][0] - dy * r, pts[i][1] + dx * r]);
    D.push([pts[i][0] + dy * r, pts[i][1] - dx * r]);
  }
  const r0 = ws[0] / 2, rn = ws[n - 1] / 2;
  let d = `M${pt(G[0])}` + G.slice(1).map((p) => `L${pt(p)}`).join('');
  d += plat ? `L${pt(D[n - 1])}` : `A${f(rn)} ${f(rn)} 0 0 0 ${pt(D[n - 1])}`;
  d += D.slice(0, n - 1).reverse().map((p) => `L${pt(p)}`).join('');
  return d + (plat ? 'Z' : `A${f(r0)} ${f(r0)} 0 0 0 ${pt(G[0])}Z`);
}

// ── Couleurs : des tokens seulement ─────────────────────────────────────────

const V = (n: string) => `var(${n})`;
const peauV = (i: number) => V(`--av-peau-${i + 1}`);
const chV = (c: string) => V(`--av-ch-${c}`);
const txV = (c: string) => V(`--av-t-${c}`);
const mqV = (c: string) => V(`--av-mq-${c}`);
const fonce = (c: string, k = 80) => `color-mix(in srgb, ${c} ${k}%, var(--av-fonce))`;
const clair = (c: string, k = 70) => `color-mix(in srgb, ${c} ${k}%, var(--av-clair))`;

/** Pose et cadre déduits. `portrait` : tête et épaules, jamais endormi (vignettes). */
export type Options = { pose?: Pose; cadre?: Cadre; ids: Ids };

// ── Le dessin ──────────────────────────────────────────────────────────────

export function dessiner(a: Traits, { pose = 'debout', cadre = 'pied', ids }: Options): Dessin {
  /** Le pinceau de l'Affiche : aplat seul, filet presque invisible, le côté du fond plus sombre. */
  const P = (d: string, c: string, o: { arriere?: boolean; ombre?: boolean; op?: number } = {}): Noeud[] => {
    if (!d) return [];
    const n: Noeud[] = [{ t: 'path', d, fill: o.arriere ? fonce(c) : c, stroke: 'var(--av-filet)', sw: 0.6, op: o.op }];
    if (o.ombre) n.push({ t: 'path', d, fill: `url(#${ids.ombre})` });
    return n;
  };
  const trait = (d: string, w: number, op: number, c: string): Noeud => ({ t: 'path', d, fill: 'none', stroke: c, sw: f(w), op, rond: true });
  const has = (l: 'mq' | 'pd' | 'ac', x: string) => a[l].includes(x);
  const g = (enfants: Noeud[], cls?: string, origine?: [number, number], transform?: string, part?: string): Noeud => ({ t: 'g', cls, origine, transform, part, enfants });

  const G = 196, cx = 50;
  const H = ({ petite: 146, moyenne: 160, grande: 174 } as Record<string, number>)[a.ta] - (a.ag === 'grand' ? 4 : 0);
  const s = H / 160;
  const Mo = ({
    fine: { sw: 19, hw: 16, lt: 4.2, v: 0 }, mediane: { sw: 22, hw: 19, lt: 5, v: 1 },
    ronde: { sw: 24, hw: 27, lt: 6.2, v: 6 }, forte: { sw: 29, hw: 24, lt: 6.8, v: 3 },
  } as Record<string, { sw: number; hw: number; lt: number; v: number }>)[a.mo];
  const sw = Mo.sw * s, hw = Mo.hw * s, lt = Mo.lt * s, ven = Mo.v * s;
  const hh = H / 7.3;
  const rx = hh * 0.39, ry = hh * 0.5;
  const fauteuil = a.mb === 'fauteuil', canne = a.mb === 'canne', prothese = a.mb === 'prothese';
  const assis = fauteuil || pose === 'perron' || pose === 'sommeil';
  const vieux = a.ag === 'grand';
  const peau = peauV(a.pe), poil = chV(a.cc), c1 = txV(a.c1), c2 = txV(a.c2), c3 = txV(a.c3);
  const sombreP = a.pe < 4;

  /* squelette */
  const hip0 = G - H * 0.49, sh0 = G - H + hh * 1.42, T = hip0 - sh0;
  const cuisse = H * 0.235;
  let hipX = cx, hipY = hip0;
  if (assis) { hipX = cx - 8; hipY = fauteuil ? G - 44 : G - 38; }
  const shY = hipY - T, shX = hipX + (vieux ? 1.4 : 0) + (assis ? 1.2 : 0);
  const hx = shX + (vieux ? 2.4 : 0.6), hy = shY - hh * 0.42 - ry;
  const p = (u: number, v: number): Pt => [hx + u * rx, hy + v * ry];
  const al = assis ? 'assis' : a.al;
  const salop = a.ha === 'salopette', robe = a.ha === 'robe', manteau = a.ha === 'manteau';
  const bas = salop ? 'pantalon' : robe ? 'aucun' : a.ba;

  /* ── jambes ── */
  const jambesPts: Pt[][] = [0, 1].map((i) => {
    const x = hipX + (i ? 1 : -1) * hw * 0.2;
    if (!assis) return [[x, hipY], [x + (i ? 0.8 : -0.3), hipY + cuisse], [x + (i ? 1.2 : -0.2), G - 3]];
    const kx = hipX + cuisse + (fauteuil ? 4 : 2) + (i ? 2 : -1.5), ky = hipY - 2 + (i ? 0 : -1.5);
    return [[x + 2, hipY - (i ? 0 : 1)], [kx, ky], [kx + 3, fauteuil ? G - 10 : G - 3]];
  });
  const chaussure = ([ax, ay]: Pt, arr: boolean) => {
    const by = ay + 3;
    const d = `M${f(ax - 2.4)} ${f(by)}L${f(ax - 2.4)} ${f(by - 3.6)}Q${f(ax - 2)} ${f(by - 5.6)} ${f(ax + 1)} ${f(by - 5)}Q${f(ax + 6.6)} ${f(by - 3)} ${f(ax + 6.8)} ${f(by)}Z`;
    return P(d, 'var(--av-chaussure)', { arriere: arr });
  };
  const jambe = (i: number): Noeud => {
    const pts = jambesPts[i], arr = i === 0;
    const n: Noeud[] = [];
    const proth = prothese && i === 1;
    const wSkin = [lt * 1.4, lt * 1.02, lt * 0.78];
    if (proth) {
      n.push(...P(membre([pts[0], pts[1]], [wSkin[0], wSkin[1]]), peau, { arriere: arr }));
      const k = pts[1], an = pts[2], m: Pt = [k[0] + (an[0] - k[0]) * 0.32, k[1] + (an[1] - k[1]) * 0.32];
      n.push(...P(membre([k, m], [lt * 1.15, lt * 0.8]), 'var(--av-socket)'));
      n.push({ t: 'path', d: `M${pt(m)}L${pt(an)}`, stroke: 'var(--av-metal)', sw: f(Math.max(1.6, lt * 0.36)), rond: true });
    } else n.push(...P(membre(pts, wSkin), peau, { arriere: arr }));
    const wPant = [lt * 1.62, lt * 1.2, lt * 0.98];
    if (bas === 'pantalon') {
      if (proth) {
        const k = pts[1], an = pts[2];
        n.push(...P(membre([pts[0], k, [k[0] + (an[0] - k[0]) * 0.18, k[1] + (an[1] - k[1]) * 0.18]], [wPant[0], wPant[1], wPant[1]], true), c2, { arriere: arr }));
      } else n.push(...P(membre(pts, wPant, true), c2, { arriere: arr }));
    }
    if (bas === 'short') {
      const k = pts[1], h0 = pts[0];
      n.push(...P(membre([h0, [h0[0] + (k[0] - h0[0]) * 0.62, h0[1] + (k[1] - h0[1]) * 0.62]], [wPant[0] * 1.06, wPant[0]], true), c2, { arriere: arr }));
    }
    n.push(...chaussure(pts[2], arr));
    return g(n, !assis ? `c-jambe c-j${i}` : undefined, pts[0]);
  };

  /* ── jupe, robe et manteau sous la taille ── */
  const kneeF = jambesPts[1][1];
  const sousTaille = (coul: string, longue: boolean, ev: number): Noeud[] => {
    if (!assis) {
      const yb = longue ? G - 6 : hipY + cuisse * (manteau ? 1.08 : 0.95);
      const e = (longue ? 9 : 5) + ev;
      return P(lisse([[hipX - hw / 2 - 0.5, hipY - 4], [hipX + hw / 2 + ven * 0.6 + 0.6, hipY - 4], [hipX + hw / 2 + ven * 0.4 + e * 0.6, (hipY + yb) / 2],
        [hipX + hw / 2 + ven * 0.3 + e, yb], [hipX + 1, yb + 1.2], [hipX - hw / 2 - e * 0.85, yb], [hipX - hw / 2 - e * 0.45, (hipY + yb) / 2]]), coul);
    }
    const yb = longue ? G - 6 : kneeF[1] + lt * 1.4 + (manteau ? 3 : 1);
    return P(lisse([[hipX - hw / 2 - 1.5, hipY - 5], [hipX + hw / 2, hipY - 6], [kneeF[0] + 1, kneeF[1] - lt * 0.85], [kneeF[0] + 4.5, kneeF[1] + 1],
      [kneeF[0] + (longue ? 6 : 4.5), yb], [kneeF[0] - (longue ? 9 : 6), yb], [hipX - hw / 2 - 2, hipY + 6]]), coul);
  };
  const jupe: Noeud[] = robe ? sousTaille(c1, false, 3) : manteau ? sousTaille(c1, false, 1)
    : bas === 'jupe' ? sousTaille(c2, false, 0) : bas === 'jupelongue' ? sousTaille(c2, true, 0) : [];

  /* ── torse ── */
  const hem = a.ha === 'tunique' ? hipY + cuisse * 0.42 : manteau || robe ? hipY + 2 : hipY + 2.5;
  const ev = a.ha === 'tunique' ? 3 : 0;
  const torseD = lisse([[shX - sw / 2 + 2.5, shY - 0.8], [shX - 2.4, shY - 2], [shX + 2.4, shY - 2], [shX + sw / 2 - 2.5, shY - 0.8], [shX + sw / 2 + 0.4, shY + 3],
    [shX + sw / 2 + ven * 0.25, shY + T * 0.45], [hipX + hw / 2 + ven, hipY - T * 0.18], [hipX + hw / 2 + ven * 0.4 + ev, hem], [hipX, hem + 0.8], [hipX - hw / 2 - ev * 0.7, hem],
    [hipX - hw / 2 - 0.5, hipY - T * 0.3], [shX - sw / 2 - 0.4, shY + 3]]);
  const cou = P(membre([[hx - 0.4, hy + ry * 0.55], [shX + 0.3, shY + 0.5]], [rx * 0.66, rx * 0.8]), peau);
  /* détails de vêtement */
  const det: Noeud[] = [];
  const encre = fonce(c1, 62);
  if (a.ha === 'chemise') {
    det.push(...P(poly([[shX - 3.4, shY - 1.8], [shX - 0.2, shY + 3.4], [shX - 5, shY + 2]]), clair(c1, 55)), ...P(poly([[shX + 3.4, shY - 1.8], [shX + 0.2, shY + 3.4], [shX + 5, shY + 2]]), clair(c1, 55)));
    det.push(trait(`M${f(shX + 0.3)} ${f(shY + 3.5)}L${f(hipX + 0.6)} ${f(hipY)}`, 0.7, 0.5, encre));
  }
  if (a.ha === 'veste' || manteau) {
    det.push(...P(poly([[shX - 2.8, shY - 1.8], [shX + 2.8, shY - 1.8], [shX + 0.6, shY + T * 0.5]]), txV(a.c2 === a.c1 ? 'creme' : a.c2)));
    det.push(trait(`M${f(shX - 2.8)} ${f(shY - 1.6)}L${f(shX + 0.6)} ${f(shY + T * 0.5)}L${f(shX + 3)} ${f(shY - 1.6)}`, 0.8, 0.6, encre));
    if (manteau) for (const k of [0.62, 0.8]) det.push({ t: 'circle', cx: f(shX + 1.6), cy: f(shY + T * k), r: 0.9, fill: encre, op: 0.7 });
  }
  if (a.ha === 'sweat') {
    det.push(...P(membre([[shX - sw * 0.38, shY + 1.5], [shX - 1, shY - 0.6], [shX + sw * 0.3, shY + 1]], [3.4, 3.2, 3]), fonce(c1, 90)));
    det.push(trait(`M${f(shX - sw * 0.18)} ${f(hipY - T * 0.28)}H${f(shX + sw * 0.28)}`, 0.8, 0.5, encre));
  }
  if (a.ha === 'pull') det.push(...P(membre([[hipX - hw / 2 + 0.6, hem - 1.2], [hipX + hw / 2 + ven * 0.4 - 0.4, hem - 1.2]], [2.4, 2.4], true), fonce(c1, 88)));
  if (a.ha === 'tshirt') det.push(trait(`M${f(shX - 2.6)} ${f(shY - 1.6)}Q${f(shX)} ${f(shY + 1.6)} ${f(shX + 2.6)} ${f(shY - 1.6)}`, 0.8, 0.6, encre));
  if (a.ha === 'tunique') det.push(trait(`M${f(hipX + hw * 0.36)} ${f(hem)}l-.4 -${f(cuisse * 0.22)}`, 0.8, 0.5, encre));
  if (salop) {
    det.push(...P(poly([[shX - sw * 0.22, shY + T * 0.34], [shX + sw * 0.26, shY + T * 0.34], [hipX + hw * 0.3, hipY + 2.5], [hipX - hw * 0.3, hipY + 2.5]]), c2));
    det.push(trait(`M${f(shX - sw * 0.2)} ${f(shY + T * 0.35)}L${f(shX - sw * 0.3)} ${f(shY)}M${f(shX + sw * 0.24)} ${f(shY + T * 0.35)}L${f(shX + sw * 0.3)} ${f(shY)}`, 1.6, 0.95, c2));
  }
  /* accessoires du torse */
  const devant: Noeud[] = [];
  if (has('ac', 'collier')) {
    devant.push({ t: 'path', d: `M${f(shX - 3.6)} ${f(shY - 1)}Q${f(shX)} ${f(shY + 5)} ${f(shX + 3.6)} ${f(shY - 1)}`, fill: 'none', stroke: 'var(--av-or)', sw: 0.9 });
    devant.push({ t: 'circle', cx: f(shX + 0.3), cy: f(shY + 3.2), r: 1.1, fill: 'var(--av-or)' });
  }
  if (has('ac', 'sacoche')) {
    devant.push({ t: 'path', d: `M${f(shX - sw * 0.34)} ${f(shY + 0.5)}L${f(hipX + hw * 0.4)} ${f(hipY - 5)}`, stroke: fonce(c3, 85), sw: 1.5, rond: true });
    devant.push(...P(rr(hipX + hw * 0.18, hipY - 7, 10, 8, 2.2), c3));
  }
  a.pn.slice(0, 3).forEach((id, k) => devant.push(...pin(id, shX - sw * 0.22 + k * 3.4, shY + T * 0.26)));
  const echarpe: Noeud[] = [];
  if (has('ac', 'echarpe')) {
    echarpe.push(...P(membre([[shX - sw * 0.36, shY - 0.4], [shX, shY + 1], [shX + sw * 0.36, shY - 0.2]], [4.6, 4.6, 4.6]), c3));
    echarpe.push(g(P(membre([[shX + 2, shY + 1], [shX + 3.4, shY + 15]], [4, 3.6], true), c3), 'c-echarpe', [shX + 2, shY + 1]));
  }

  /* ── bras ── */
  const U = H * 0.19, F = H * 0.165;
  const SF: Pt = [shX + sw / 2 - lt * 0.55, shY + 2.6], SB: Pt = [shX - sw / 2 + lt * 0.55, shY + 2.6];
  const brasPts = (i: number): Pt[] => {
    const S = i ? SF : SB, sg = i ? 1 : -1;
    if (fauteuil) return i ? [S, [S[0] + 3, S[1] + U * 0.9], [S[0] + 12, S[1] + U + 3]] : [S, [S[0] - 3, S[1] + U * 0.9], [S[0] + 3, S[1] + U + 5]];
    if (assis) return i ? [S, [S[0] + 2, S[1] + U * 0.95], [S[0] + 12, hipY - 4]] : [S, [S[0] - 1, S[1] + U * 0.95], [S[0] + 9, hipY - 5]];
    if (canne && i) return [S, [S[0] + 3, S[1] + U * 0.95], [S[0] + 9, S[1] + U + F * 0.8]];
    if (al === 'poches') return [S, [S[0] + sg * 3.2, S[1] + U * 0.95], [S[0] - sg * 0.6, hipY + 2.5]];
    if (al === 'croises') return i ? [S, [S[0] + 1.8, S[1] + U * 0.86], [shX - sw * 0.2, S[1] + U * 0.6]] : [S, [S[0] - 1.4, S[1] + U * 0.84], [shX + sw * 0.32, S[1] + U * 0.68]];
    if (al === 'hanche' && i) return [S, [S[0] + 8.5, S[1] + U * 0.72], [hipX + hw / 2 + ven * 0.6 + 0.5, hipY - 3.5]];
    if (al === 'dos') return i ? [S, [S[0] - 1.2, S[1] + U * 0.95], [shX - sw * 0.42, hipY + 1]] : [S, [S[0] - 3, S[1] + U * 0.92], [shX - sw * 0.3, hipY]];
    return i ? [S, [S[0] + 1.6, S[1] + U], [S[0] + 2.6, S[1] + U + F]] : [S, [S[0] - 1.2, S[1] + U], [S[0] - 0.4, S[1] + U + F]];
  };
  const manche = robe ? 0.2 : a.ha === 'tshirt' ? 0.45 : 1;
  const mainVisible = (i: number) => !(al === 'poches' || al === 'dos' || al === 'croises' || (al === 'hanche' && i === 1));
  const brasSVG = (i: number, partie: 'tout' | 'haut' | 'bas' = 'tout'): Noeud[] => {
    const pts = brasPts(i), arr = i === 0 && al !== 'croises';
    const wA = [lt * 1.08, lt * 0.92, lt * 0.74];
    const n: Noeud[] = [];
    const seg1 = partie === 'haut' ? [pts[0], pts[1]] : partie === 'bas' ? [pts[1], pts[2]] : pts;
    const w1 = partie === 'haut' ? [wA[0], wA[1]] : partie === 'bas' ? [wA[1], wA[2]] : wA;
    n.push(...P(membre(seg1, w1), peau, { arriere: arr }));
    if (manche > 0 && partie !== 'bas') {
      if (manche === 1) n.push(...P(membre(partie === 'haut' ? seg1 : pts, (partie === 'haut' ? [wA[0], wA[1]] : wA).map((w) => w * 1.16 + 0.4), true), c1, { arriere: arr }));
      else {
        const S = pts[0], E = pts[1], m: Pt = [S[0] + (E[0] - S[0]) * manche * 1.4, S[1] + (E[1] - S[1]) * manche * 1.4];
        n.push(...P(membre([S, m], [wA[0] * 1.3, wA[0] * 1.2], true), c1, { arriere: arr }));
      }
    } else if (manche === 1 && partie === 'bas') n.push(...P(membre(seg1, w1.map((w) => w * 1.16 + 0.4), true), c1, { arriere: arr }));
    if (partie !== 'haut' && mainVisible(i)) { const m = pts[2]; n.push(...P(ell(m[0] + 0.3, m[1] + 0.8, lt * 0.5, lt * 0.66), peau, { arriere: arr })); }
    return n;
  };
  const balance = !assis && !canne && al === 'libre';
  const grpBras = (i: number, contenu: Noeud[]) => g(contenu, balance ? `c-bras c-b${i}` : undefined, brasPts(i)[0]);

  /* objets tenus */
  const objet = (m: Pt | null, devantPoitrine = false): Noeud[] => {
    if (devantPoitrine || !m) return [...P(rr(shX - 3, shY + T * 0.3, 10, 7, 0.8), c3), { t: 'path', d: `M${f(shX - 2.4)} ${f(shY + T * 0.3 + 6)}h8.8`, stroke: 'var(--av-t-creme)', sw: 1 }];
    const [x, y] = m;
    switch (a.ob) {
      case 'livre': return [...P(rr(x - 1.5, y - 2, 4.6, 8.4, 0.6), c3), { t: 'path', d: `M${f(x + 2.6)} ${f(y - 1.2)}v6.8`, stroke: 'var(--av-t-creme)', sw: 1 }];
      case 'tasse': return [...P(rr(x - 1, y - 4.6, 4.4, 4.8, 1.2), 'var(--av-t-creme)'),
        { t: 'path', d: `M${f(x + 3.4)} ${f(y - 3.6)}q2 .2 1.6 1.8q-.4 1.2 -1.6 .8`, fill: 'none', stroke: 'var(--av-t-creme)', sw: 0.9 }];
      case 'fleurs': return [
        { t: 'path', d: `M${f(x)} ${f(y)}L${f(x - 1.6)} ${f(y - 9)}M${f(x)} ${f(y)}L${f(x + 1)} ${f(y - 10)}M${f(x)} ${f(y)}L${f(x + 3.4)} ${f(y - 8)}`, stroke: 'var(--av-t-sauge)', sw: 0.9 },
        ...([[-1.6, -9.6, 'var(--av-t-corail)'], [1, -10.8, 'var(--av-t-miel)'], [3.6, -8.6, 'var(--av-t-rose)']] as const).flatMap(([dx, dy, c]) => P(ell(x + dx, y + dy, 1.5, 1.5), c)),
        ...P(poly([[x - 2.2, y - 4.4], [x + 3, y - 4.4], [x + 0.6, y + 1.6]]), c3),
      ];
      case 'parapluie': return [...P(membre([[x + 0.3, y - 1], [x + 1.6, y + 14], [x + 2.6, G - 3]], [1.6, 3.8, 0.8]), c3),
        { t: 'path', d: `M${f(x + 0.3)} ${f(y - 0.5)}q0 -3.2 -2.6 -3`, fill: 'none', stroke: 'var(--av-bois)', sw: 1.3, rond: true }];
    }
    return [];
  };
  let objAvant: Noeud[] = [], objArriere: Noeud[] = [], objPoitrine: Noeud[] = [];
  if (a.ob !== 'aucun' && !(a.ob === 'parapluie' && (canne || assis))) {
    if (al === 'croises' && a.ob === 'livre') objPoitrine = objet(null, true);
    else if (!assis && !canne && al === 'libre') objAvant = objet(brasPts(1)[2]);
    else if (!assis && (al === 'libre' || al === 'hanche')) objArriere = objet(brasPts(0)[2]);
    else if (assis && !fauteuil) objAvant = objet(brasPts(1)[2]);
  }
  const canneSVG: Noeud[] = [];
  if (canne && !assis) {
    const m = brasPts(1)[2];
    canneSVG.push({ t: 'path', d: `M${f(m[0])} ${f(m[1] - 1)}L${f(m[0] + 3)} ${f(G)}`, stroke: 'var(--av-bois)', sw: 1.9, rond: true });
    canneSVG.push({ t: 'path', d: `M${f(m[0])} ${f(m[1] - 1)}q-.2 -3 -3.4 -2.6`, fill: 'none', stroke: 'var(--av-bois)', sw: 1.9, rond: true });
  }

  /* ── tête : profil de nez seulement, l'ombre d'un seul côté ── */
  const teteD = lisse([p(-0.1, -1), p(-0.72, -0.72), p(-1, -0.12), p(-0.85, 0.5), p(-0.35, 0.9), p(0.22, 1.01), p(0.72, 0.82), p(0.96, 0.46), p(1.2, 0.1), p(0.98, -0.28), p(0.66, -0.82)]);
  const H2 = cheveux(a.ch, p, rx, ry, hx, hy, shY, H);
  const pc = ([d, o]: Meche) => P(d, poil, o);
  const tete: Noeud[] = [...P(teteD, peau, { ombre: true })];
  /* particularités de peau */
  if (has('pd', 'vitiligo')) {
    tete.push({ t: 'path', d: lisse([p(0.3, -0.75), p(0.75, -0.6), p(0.7, -0.25), p(0.35, -0.2), p(0.2, -0.45)]), fill: 'var(--av-vitiligo)', op: 0.95 });
    tete.push({ t: 'path', d: lisse([p(-0.2, 0.55), p(0.15, 0.6), p(0.2, 0.85), p(-0.15, 0.85)]), fill: 'var(--av-vitiligo)', op: 0.95 });
  }
  if (has('pd', 'rousseur')) {
    // Semis sous la ligne des yeux (v > 0,25), sur la pommette et l'arête du nez,
    // tailles inégales et jamais deux points côte à côte : rien ne lit des yeux clos.
    const coul = sombreP ? 'var(--av-rousseur-fonce)' : 'var(--av-rousseur)';
    const semis: [number, number, number][] = [[0.34, 0.3, 1], [0.52, 0.38, 0.75], [0.7, 0.3, 0.85], [0.44, 0.5, 0.65], [0.62, 0.52, 0.9], [0.82, 0.42, 0.6], [0.28, 0.44, 0.7]];
    tete.push(g(semis.map(([u, v, k]) => ({ t: 'circle', cx: f(p(u, v)[0]), cy: f(p(u, v)[1]), r: f((rx * 0.04 + 0.12) * k * 10) / 10, fill: coul, op: sombreP ? 0.32 : 0.4 })), undefined, undefined, undefined, 'rousseur'));
  }
  if (has('pd', 'cicatrice')) tete.push(trait(`M${pt(p(0.15, -0.55))}L${pt(p(0.32, -0.28))}`, 0.8, 0.55, sombreP ? 'var(--av-cicatrice-fonce)' : 'var(--av-cicatrice)'));
  if (has('pd', 'grain')) tete.push({ t: 'circle', cx: f(p(0.7, 0.62)[0]), cy: f(p(0.7, 0.62)[1]), r: 0.55, fill: 'var(--av-grain)', op: 0.75 });
  /* l'Affiche ne dessine pas de visage ; elle garde un indice de lèvres */
  if (has('mq', 'levres')) tete.push({ t: 'path', d: ell(p(1.0, 0.5)[0], p(1.0, 0.5)[1], rx * 0.14, ry * 0.07), fill: mqV(a.mc) });
  /* pilosité */
  tete.push(...pilosite(a.pi, p, poil, P));
  if (H2.front) tete.push(...H2.front.flatMap(pc));
  /* oreille : appareil et boucles */
  const or = p(-0.4, 0.14);
  if (has('ac', 'auditif')) tete.push({ t: 'path', d: `M${f(or[0] - 1.2)} ${f(or[1] - 2.4)}q-1.8 1 -1 3.6`, fill: 'none', stroke: c3, sw: 1.8, rond: true });
  if (has('ac', 'boucles')) tete.push({ t: 'circle', cx: f(or[0] + 0.2), cy: f(or[1] + ry * 0.3), r: f(rx * 0.13 + 0.3), fill: 'var(--av-or)' });
  /* lunettes */
  if (a.lu !== 'aucune') {
    const ey = hy - ry * 0.04, Lx = [hx + rx * 0.14, hx + rx * 0.68], rl = rx * 0.27;
    const mont = 'var(--av-encre)';
    const verre = a.lu === 'soleil' ? mont : 'var(--av-verre)';
    tete.push({ t: 'path', d: `M${f(Lx[0] - rl)} ${f(ey - 0.4)}L${f(or[0] + 0.4)} ${f(or[1] - 1)}M${f(Lx[0] + rl)} ${f(ey - 0.3)}L${f(Lx[1] - rl * 0.85)} ${f(ey - 0.3)}`, fill: 'none', stroke: mont, sw: 0.8 });
    Lx.forEach((x, i) => {
      if (a.lu === 'rondes') tete.push({ t: 'circle', cx: f(x), cy: f(ey), r: f(rl * (i ? 0.85 : 1)), fill: verre, stroke: mont, sw: 0.8 });
      else tete.push({ t: 'rect', x: f(x - rl * 1.1), y: f(ey - rl * 0.75), w: f(rl * 2.2 * (i ? 0.85 : 1)), h: f(rl * 1.5), rx: f(a.lu === 'soleil' ? rl * 0.7 : rl * 0.3), fill: verre, stroke: mont, sw: 0.8 });
    });
  }
  tete.push(...coiffe(a.co, p, rx, ry, c3, P));

  /* ── assise : perron ou fauteuil ── */
  const dossier: Noeud[] = [];
  const roue: Noeud[] = [];
  if (assis && !fauteuil) {
    // La marche devant la porte, aux tokens lisibles de nuit, et la lueur qui éclaire ses abords.
    dossier.push({ t: 'ellipse', cx: f(hipX - 3), cy: G - 14, rx: 44, ry: 30, fill: `url(#${ids.lueur})`, part: 'perron-lueur' });
    dossier.push({ t: 'rect', x: f(hipX - 26), y: G - 36, w: 46, h: 36, rx: 3, fill: 'var(--passage-perron)', stroke: 'var(--passage-perron-bord)', sw: 1.4 });
    dossier.push({ t: 'path', d: `M${f(hipX - 23)} ${f(G - 32)}H${f(hipX + 16)}`, stroke: 'var(--passage-perron-arete)', sw: 1.2, rond: true, part: 'perron' });
  }
  if (fauteuil) {
    const fc = 'var(--av-fauteuil)', wx = hipX - 1, wy = G - 21, kn = jambesPts[1][1];
    dossier.push({ t: 'path', d: `M${f(hipX - 8)} ${f(hipY + 3)}L${f(hipX - 10)} ${f(hipY - T * 0.62)}l-3.4 .6`, fill: 'none', stroke: fc, sw: 2.6, rond: true });
    const rayons: Noeud[] = [];
    for (let i = 0; i < 6; i++) {
      const an = (i * Math.PI) / 3;
      rayons.push({ t: 'line', x1: f(wx), y1: f(wy), x2: f(wx + Math.cos(an) * 19), y2: f(wy + Math.sin(an) * 19), stroke: fc, sw: 0.9, op: 0.6 });
    }
    roue.push({ t: 'path', d: `M${f(hipX - 9)} ${f(hipY + 3)}H${f(kn[0] - 2)}L${f(kn[0] + 4)} ${f(G - 7)}h5`, fill: 'none', stroke: fc, sw: 2.4, rond: true });
    roue.push({ t: 'circle', cx: f(kn[0] + 3), cy: G - 3, r: 3, fill: fc });
    roue.push(g(rayons, 'c-roue', [wx, wy]));
    roue.push({ t: 'circle', cx: f(wx), cy: f(wy), r: 21, fill: 'none', stroke: fc, sw: 2.8 });
    roue.push({ t: 'circle', cx: f(wx), cy: f(wy), r: 17.4, fill: 'none', stroke: c3, sw: 1.4 });
    roue.push({ t: 'circle', cx: f(wx), cy: f(wy), r: 2.2, fill: c3 });
  }

  /* ── assemblage ── */
  const dort = pose === 'sommeil' && cadre !== 'portrait';
  const pivot: [number, number] = [hx, hy + ry * 0.9];
  const teteG = g([g([...(H2.dos ?? []).flatMap(pc), ...tete], undefined, undefined, dort ? `rotate(13 ${f(pivot[0])} ${f(pivot[1])})` : undefined)], 'c-tete', pivot);
  const brasArr: Noeud[] = al === 'croises' ? [] : [grpBras(0, al === 'dos' ? [...brasSVG(0), ...brasSVG(1, 'bas')] : brasSVG(0)), ...objArriere];
  const brasAv = al === 'dos' ? grpBras(1, brasSVG(1, 'haut')) : grpBras(1, brasSVG(1));
  const ombreSol: Noeud = { t: 'ellipse', cx: f(cx + (assis ? 0 : 1)), cy: G + 0.6, rx: f(fauteuil ? 26 : assis ? 24 : 15 + sw * 0.2), ry: 2.4, fill: 'var(--av-ombre-sol)' };
  const torse: Noeud[] = [...cou, ...P(torseD, c1, { ombre: true })];
  if (a.mf !== 'uni') torse.push({ t: 'path', d: torseD, fill: `url(#${a.mf === 'rayures' ? ids.rayures : ids.pois})` });
  const haut = g([...brasArr, g([...torse, ...det, ...devant]), ...objPoitrine, ...(al === 'croises' ? [grpBras(0, brasSVG(0))] : []), teteG, ...echarpe, ...canneSVG, brasAv, ...objAvant], 'c-haut');
  const corps = g([jambe(0), jambe(1), ...jupe, ...roue, haut], 'c-corps', [cx, G]);

  let viewBox = '-15 0 130 200';
  if (cadre === 'portrait') {
    const t = hh * 2.25;
    viewBox = `${f(hx - t * 0.5)} ${f(hy - t * 0.36)} ${f(t)} ${f(t)}`;
  }
  return { viewBox, noeuds: [ombreSol, ...dossier, corps] };
}

// ── Cheveux, pilosité, couvre-chefs, pin's (organiques, repris du prototype) ─

type Meche = [string, { op?: number }];
type Pinceau = (d: string, c: string, o?: { arriere?: boolean; ombre?: boolean; op?: number }) => Noeud[];

function cheveux(t: string, p: (u: number, v: number) => Pt, rx: number, ry: number, hx: number, hy: number, shY: number, H: number): { front?: Meche[]; dos?: Meche[] } {
  const cap = (e: number, fr: number) => lisse([p(-0.62, 0.42), p(-1.05, 0.35), p(-1.12 - e, -0.25), p(-0.78 - e * 0.6, -0.98 - e * 0.6), p(0.12, -1.12 - e), p(0.82 + e * 0.3, -0.78 - e * 0.3), p(0.99, -0.36 + fr), p(0.55, -0.42 + fr), p(0.1, -0.5), p(-0.3, -0.2), p(-0.45, 0.15)]);
  const cote = (bas: number) => lisse([p(-0.55, bas + 0.06), p(-1.12, bas), p(-1.24, 0.2), p(-1.12, -0.55), p(-0.62, -1.12), p(0.18, -1.16), p(0.86, -0.78), p(0.99, -0.32), p(0.5, -0.46), p(0.06, -0.5), p(-0.14, 0.05), p(-0.2, bas - 0.1)]);
  const long = (yb: number, vague: boolean) => {
    const pts: Pt[] = [p(-1.15, -0.5), p(-1.32, 0.5)];
    const n = 5;
    for (let i = 1; i <= n; i++) {
      const y = hy + 0.5 * ry + ((yb - hy - 0.5 * ry) * i) / n;
      pts.push([hx - rx * (1.38 + (vague && i % 2 ? 0.22 : 0)) - i * 0.3, y]);
    }
    pts.push([hx - rx * 0.2, yb + 1], [hx + rx * 0.05, yb - 4], p(0.0, 0.7));
    return lisse(pts);
  };
  const bosses = (pts: [number, number][], r: number): Meche[] => pts.map(([u, v]) => [ell(p(u, v)[0], p(u, v)[1], r, r), {}]);
  const meche = (k: number, n: number, yb: number, w: number): Meche => {
    const x0 = -1.02 + k * (1.2 / n);
    const a = p(x0, -0.55), b: Pt = [hx + rx * (x0 - 0.35), (hy + yb) / 2], c: Pt = [hx + rx * (x0 - 0.28) + (k % 2 ? 1 : -1), yb + (k % 2) * 3];
    return [membre([a, b, c], [w, w, w * 0.85]), {}];
  };
  const yLong = shY + H * 0.13;
  const de = (n: number) => Array.from({ length: n }, (_, k) => k);
  switch (t) {
    case 'ras': return { front: [[cap(0.02, 0), { op: 0.5 }]] };
    case 'calvitie': return { front: [[lisse([p(-0.62, 0.42), p(-1.06, 0.35), p(-1.12, -0.25), p(-0.86, -0.72), p(-0.55, -0.6), p(-0.62, -0.1), p(-0.45, 0.2)]), {}]] };
    case 'nu': return {};
    case 'raides': return { front: [[cap(0.1, 0.14), {}]] };
    case 'frises': return { front: [[cap(0.1, 0.04), {}], ...bosses([[-1.1, -0.3], [-0.95, -0.78], [-0.48, -1.1], [0.1, -1.16], [0.6, -0.95], [0.9, -0.55]], rx * 0.3)] };
    case 'crepus': return { front: [[cap(0.2, 0), {}]] };
    case 'afro': return { dos: [[ell(p(-0.32, -0.42)[0], p(-0.32, -0.42)[1], rx * 1.9, ry * 1.18), {}]], front: [[cap(0.2, 0), {}]] };
    case 'locks': return { dos: de(5).map((k) => meche(k, 5, shY + 7, rx * 0.34)), front: [[cap(0.12, 0.04), {}]] };
    case 'tresses': return { dos: de(6).map((k) => meche(k, 6, yLong + 6, rx * 0.26)), front: [[cap(0.06, 0), {}]] };
    case 'nattes': return { front: [[cap(0.04, 0), {}]], dos: [[membre([p(-0.9, 0.2), [hx - rx * 1.3, shY + 2]], [rx * 0.3, rx * 0.22]), {}]] };
    case 'carre': return { front: [[cote(0.98), {}]] };
    case 'longs': return { dos: [[long(yLong, false), {}]], front: [[cote(1.02), {}]] };
    case 'ondules': return { dos: [[long(yLong, true), {}]], front: [[cote(1.02), {}]] };
    case 'boucles': return {
      dos: [[long(yLong - 2, false), {}], ...([[-1.5, 0.3], [-1.6, 1.1], [-1.45, 1.9], [-0.9, 2.3], [-1.2, 2.9]] as const).map(([u, v]): Meche => [ell(p(u, v)[0], Math.min(p(u, v)[1], yLong), rx * 0.42, rx * 0.42), {}])],
      front: [[cote(1.02), {}], ...bosses([[-1.1, -0.5], [-0.6, -1.05], [0.1, -1.12], [0.7, -0.85]], rx * 0.28)],
    };
    case 'queue': return { dos: [[lisse([p(-0.8, -0.8), p(-1.45, -0.62), p(-1.72, 0.3), [hx - rx * 1.75, shY + 5], [hx - rx * 1.4, shY + 2], p(-1.12, 0.45), p(-0.95, -0.15)]), {}]], front: [[cap(0.08, 0), {}]] };
    case 'chignon': return { dos: [[ell(p(-0.72, -0.98)[0], p(-0.72, -0.98)[1], rx * 0.6, rx * 0.56), {}]], front: [[cap(0.05, 0), {}]] };
    case 'banane': return { front: [[lisse([p(-0.62, 0.42), p(-1.05, 0.35), p(-1.14, -0.3), p(-0.85, -1.05), p(-0.1, -1.38), p(0.75, -1.32), p(1.12, -0.9), p(0.98, -0.48), p(0.55, -0.48), p(0.1, -0.5), p(-0.3, -0.2), p(-0.45, 0.15)]), {}]] };
    case 'crete': return { front: [[cap(0.0, 0), { op: 0.45 }], [lisse([p(0.7, -0.84), p(0.42, -1.55), p(-0.3, -1.62), p(-0.92, -1.02), p(-0.4, -0.98), p(0.2, -1.04)]), {}]] };
  }
  return {};
}

function pilosite(t: string, p: (u: number, v: number) => Pt, poil: string, P: Pinceau): Noeud[] {
  const barbe = (ext: number) => lisse([p(-0.44, 0.2), p(-0.62, 0.58), p(-0.15, 1.02 + ext * 0.6), p(0.4, 1.04 + ext), p(0.9, 0.7 + ext * 0.2), p(1.0, 0.52), p(0.7, 0.52), p(0.44, 0.72), p(0.2, 0.58), p(-0.2, 0.34)]);
  switch (t) {
    case 'moustache': return P(membre([p(0.3, 0.42), p(0.62, 0.36), p(0.95, 0.42)], [1.3, 1.5, 1.1]), poil);
    case 'courte': return P(barbe(0), poil, { op: 0.4 });
    case 'barbe': return P(barbe(0.12), poil);
    case 'longue': return P(barbe(1.0), poil);
    case 'bouc': return P(lisse([p(0.28, 0.72), p(0.82, 0.66), p(0.76, 1.02), p(0.5, 1.1), p(0.3, 1.0)]), poil);
  }
  return [];
}

function coiffe(t: string, p: (u: number, v: number) => Pt, rx: number, ry: number, c: string, P: Pinceau): Noeud[] {
  switch (t) {
    case 'bonnet': return [...P(lisse([p(-1.14, -0.15), p(-1.06, -0.86), p(-0.32, -1.36), p(0.55, -1.24), p(1.06, -0.62), p(1.1, -0.2)]), c), ...P(membre([p(-1.16, -0.24), p(0, -0.36), p(1.12, -0.3)], [ry * 0.32, ry * 0.32, ry * 0.32], true), fonce(c, 88))];
    case 'casquette': return [...P(lisse([p(-1.1, -0.32), p(-0.96, -0.95), p(-0.2, -1.24), p(0.65, -1.06), p(1.02, -0.45)]), c), ...P(membre([p(0.62, -0.44), p(1.78, -0.3)], [2.3, 1.3]), fonce(c, 88))];
    case 'beret': return P(lisse(ellPts(p(-0.12, -0.98)[0], p(-0.12, -0.98)[1], rx * 1.22, ry * 0.34, -9)), c);
    case 'bob': return [...P(lisse([p(-1.02, -0.3), p(-0.9, -1.0), p(0.0, -1.3), p(0.9, -1.02), p(1.02, -0.32)]), c), ...P(lisse([p(-1.62, -0.12), p(-1.15, -0.42), p(1.15, -0.44), p(1.66, -0.15), p(1.2, -0.2), p(-1.2, -0.18)]), fonce(c, 90))];
    case 'bandeau': return P(membre([p(-1.06, -0.5), p(-0.2, -0.98), p(0.92, -0.64)], [2.6, 2.6, 2.6]), c);
  }
  return [];
}

/** Pin's : purement décoratifs, jamais d'identité. */
function pin(id: string, x: number, y: number): Noeud[] {
  const r = 1.5;
  switch (id) {
    case 'coeur': return [{ t: 'path', d: `M${f(x)} ${f(y + r)}c-${f(r * 1.6)} -1 -${f(r * 1.4)} -${f(r * 2.2)} -.5 -${f(r * 2.2)}c.3 0 .5 .2 .5 .4c0 -.2 .2 -.4 .5 -.4c${f(r * 0.9)} 0 ${f(r * 1.1)} ${f(r * 1.2)} -.5 ${f(r * 2.2)}z`, fill: 'var(--av-t-corail)' }];
    case 'etoile': return [{ t: 'path', d: poly(Array.from({ length: 10 }, (_, i) => { const a = -Math.PI / 2 + (i * Math.PI) / 5, R = i % 2 ? r * 0.45 : r; return [x + Math.cos(a) * R, y + Math.sin(a) * R] as Pt; })), fill: 'var(--av-or)' }];
    case 'fleur': return [...[0, 72, 144, 216, 288].map((a): Noeud => ({ t: 'circle', cx: f(x + Math.cos((a * Math.PI) / 180) * r * 0.6), cy: f(y + Math.sin((a * Math.PI) / 180) * r * 0.6), r: f(r * 0.45), fill: 'var(--av-t-rose)' })), { t: 'circle', cx: f(x), cy: f(y), r: f(r * 0.35), fill: 'var(--av-or)' }];
    case 'soleil': return [{ t: 'circle', cx: f(x), cy: f(y), r: f(r * 0.8), fill: 'var(--av-or)' }];
    case 'feuille': return [{ t: 'path', d: `M${f(x - r)} ${f(y + r * 0.6)}Q${f(x - r)} ${f(y - r)} ${f(x + r)} ${f(y - r)}Q${f(x + r)} ${f(y + r * 0.6)} ${f(x - r)} ${f(y + r * 0.6)}Z`, fill: 'var(--av-t-sauge)' }];
    case 'lune': return [{ t: 'path', d: `M${f(x + 0.3)} ${f(y - r)}A${f(r)} ${f(r)} 0 1 0 ${f(x + r)} ${f(y + 0.6)}A${f(r * 0.8)} ${f(r * 0.8)} 0 0 1 ${f(x + 0.3)} ${f(y - r)}Z`, fill: 'var(--av-t-creme)' }];
    case 'note': return [{ t: 'path', d: `M${f(x + 0.6)} ${f(y - r)}v${f(r * 1.7)}`, stroke: 'var(--av-encre)', sw: 0.55 }, { t: 'circle', cx: f(x - 0.1), cy: f(y + r * 0.75), r: f(r * 0.5), fill: 'var(--av-encre)' }];
  }
  return [];
}
