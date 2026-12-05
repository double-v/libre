/**
 * Tokens du Passage (spec 014, T003, FR-044, DESIGN.md « Le Passage ») : garde
 * des familles `--av-*` et `--passage-*` de `globals.css`.
 *
 * Deux choses ne se voient pas dans un test de classes :
 * - une couleur du catalogue sans token (le SVG retomberait en noir, sans erreur) ;
 * - un perron illisible de nuit. Le prototype posait une marche `#27151C` sur
 *   un trottoir `#26151B`, soit un contraste de 1,00. On recalcule ici, depuis
 *   la feuille elle-même, le contraste du perron dans chaque ciel × mode.
 */
import { describe, it, expect } from 'vitest';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import { OPTIONS, NB_PEAU } from '@/lib/passage/avatar/catalogue';

const CSS = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8').replace(/\/\*[\s\S]*?\*\//g, '');

/** Les déclarations de toutes les règles dont la liste de sélecteurs contient exactement `selecteur` (fusionnées). */
function bloc(selecteur: string): Map<string, string> {
  const decl = new Map<string, string>();
  for (const m of CSS.matchAll(/([^{}]+)\{([^{}]*)\}/g)) {
    if (!m[1].split(',').some((s) => s.trim() === selecteur)) continue;
    for (const d of m[2].split(';')) {
      const i = d.indexOf(':');
      if (i > 0) decl.set(d.slice(0, i).trim(), d.slice(i + 1).trim());
    }
  }
  return decl;
}

function theme(): string {
  const debut = CSS.indexOf('@theme inline');
  return CSS.slice(debut, CSS.indexOf('\n}', debut));
}

function luminance(hex: string): number {
  const n = Number.parseInt(hex.slice(1), 16);
  return [n >> 16, (n >> 8) & 255, n & 255]
    .map((v) => v / 255)
    .map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4))
    .reduce((a, v, i) => a + v * [0.2126, 0.7152, 0.0722][i], 0);
}
function contraste(a: string, b: string): number {
  const [x, y] = [luminance(a), luminance(b)];
  return (Math.max(x, y) + 0.05) / (Math.min(x, y) + 0.05);
}

const CIELS = [
  ['jour, clair', ':root'],
  ['jour, sombre', ':root.dark'],
  ['soir, clair', "[data-ciel='soir']"],
  ['soir, sombre', ".dark [data-ciel='soir']"],
  ['nuit', "[data-ciel='nuit']"],
] as const;

const HEX = /^#[0-9A-Fa-f]{6}$/;

describe('tokens --av-* : chaque couleur du catalogue a son token', () => {
  const racine = bloc(':root');
  const attendus = [
    ...Array.from({ length: NB_PEAU }, (_, i) => `--av-peau-${i + 1}`),
    ...OPTIONS.cc.map((o) => `--av-ch-${o.id}`),
    ...OPTIONS.tx.map((o) => `--av-t-${o.id}`),
    ...OPTIONS.mc.map((o) => `--av-mq-${o.id}`),
    '--av-encre', '--av-fonce', '--av-clair', '--av-filet', '--av-ombre', '--av-ombre-sol', '--av-chaussure', '--av-socket',
    '--av-metal', '--av-or', '--av-bois', '--av-verre', '--av-fauteuil', '--av-motif', '--av-vitiligo', '--av-rousseur',
    '--av-rousseur-fonce', '--av-cicatrice', '--av-cicatrice-fonce', '--av-grain',
  ];

  it.each(attendus)('%s est défini dans :root', (nom) => {
    expect(racine.get(nom), nom).toBeTruthy();
  });

  it('les peaux sont des valeurs nommées, toutes distinctes (aucune teinte par défaut)', () => {
    const peaux = Array.from({ length: NB_PEAU }, (_, i) => racine.get(`--av-peau-${i + 1}`) ?? '');
    for (const p of peaux) expect(p).toMatch(HEX);
    expect(new Set(peaux.map((p) => p.toUpperCase())).size).toBe(NB_PEAU);
  });

  it('le fauteuil, l’ombre au sol et le filet s’adaptent en sombre et la nuit', () => {
    for (const sel of [':root.dark', "[data-ciel='nuit']"]) {
      const b = bloc(sel);
      // Un filet clair détache une silhouette foncée d'un fond sombre (constat du gate visuel).
      expect(b.get('--av-filet'), sel).toMatch(/^rgb\(255 /);
      expect(b.get('--av-fauteuil'), sel).toBeTruthy();
      expect(b.get('--av-ombre-sol'), sel).toBeTruthy();
      expect(b.get('--av-fauteuil')).not.toBe(racine.get('--av-fauteuil'));
    }
  });

  it('les familles sont exposées à Tailwind par le bloc de thème, en var() (jamais figées)', () => {
    const t = theme();
    for (const nom of ['--av-peau-1', '--av-peau-14', '--av-ch-blanc', '--av-t-jean', '--av-mq-or', '--passage-sol', '--passage-perron']) {
      expect(t, nom).toContain(`--color-${nom.slice(2)}: var(${nom});`);
    }
  });
});

describe('tokens --passage-* : chaque ciel × mode est complet', () => {
  const ROLES = [
    '--passage-ciel-haut', '--passage-ciel-bas', '--passage-horizon', '--passage-astre', '--passage-silhouette-loin',
    '--passage-silhouette-proche', '--passage-facade-1', '--passage-facade-2', '--passage-facade-3', '--passage-toit',
    '--passage-fenetre', '--passage-fenetre-allumee', '--passage-porte', '--passage-lampe', '--passage-lampe-tete',
    '--passage-sol', '--passage-sol-joint', '--passage-bordure', '--passage-halo', '--passage-perron', '--passage-perron-bord',
    '--passage-perron-arete', '--passage-perron-lueur',
  ];

  it.each(CIELS)('%s (%s) définit tous les rôles', (_nom, sel) => {
    const b = bloc(sel);
    expect(ROLES.filter((r) => !b.get(r))).toEqual([]);
  });

  it('le ciel jour est aussi posable explicitement, dans les deux modes', () => {
    expect(bloc("[data-ciel='jour']").get('--passage-sol')).toBe(bloc(':root').get('--passage-sol'));
    expect(bloc(".dark [data-ciel='jour']").get('--passage-sol')).toBe(bloc(':root.dark').get('--passage-sol'));
  });
});

describe('le perron reste lisible, de nuit comme de jour', () => {
  it.each(CIELS)('%s : bord ≥ 3:1 contre le sol, aplat ≥ 1,3:1', (_nom, sel) => {
    const b = bloc(sel);
    const sol = b.get('--passage-sol') ?? '';
    const perron = b.get('--passage-perron') ?? '';
    const bord = b.get('--passage-perron-bord') ?? '';
    for (const c of [sol, perron, bord]) expect(c).toMatch(HEX);
    expect(contraste(bord, sol)).toBeGreaterThanOrEqual(3);
    expect(contraste(perron, sol)).toBeGreaterThanOrEqual(1.3);
  });

  it('la garde mord : les valeurs de nuit du prototype échouent', () => {
    expect(contraste('#43293A', '#26151B')).toBeLessThan(3);
    expect(contraste('#27151C', '#26151B')).toBeLessThan(1.3);
  });
});
