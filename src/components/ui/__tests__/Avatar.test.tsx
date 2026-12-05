/**
 * Tests — Avatar, rendu « Affiche » (DESIGN.md § Le Passage, spec 014, T039,
 * FR-010, FR-011, FR-043, FR-044).
 *
 * Le SVG ne naît que d'index validés : une config inconnue ou corrompue donne
 * le rendu par défaut sans planter, et aucune chaîne venue du client n'entre
 * dans le dessin. Les couleurs ne sont que des tokens. Les taches de rousseur
 * restent sous la ligne des yeux : dans le prototype, alignées à hauteur des
 * yeux, elles passaient pour des yeux clos.
 */
import { describe, it, expect } from 'vitest';
import { render } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import Avatar from '../Avatar';
import { VERSION_CATALOGUE, OPTIONS } from '@/lib/passage/avatar/catalogue';

const V = VERSION_CATALOGUE;
const idx = (liste: keyof typeof OPTIONS, id: string) => OPTIONS[liste].findIndex((o) => o.id === id);

function svgDe(ui: React.ReactElement): SVGSVGElement {
  const { container } = render(ui);
  const svg = container.querySelector('svg');
  if (!svg) throw new Error('pas de svg');
  return svg;
}
/** Le balisage sans les identifiants de <defs>, propres à chaque instance. */
const sansIds = (svg: Element) => svg.outerHTML.replace(/av-(ombre|rayures|pois|lueur)-[A-Za-z0-9_-]+/g, 'ID');

/** Une couleur admise : un token, un mélange de tokens, un motif local, ou rien. */
const COULEUR = /^(none|var\(--(av|passage)-[a-z0-9-]+\)|url\(#av-[a-z]+-[A-Za-z0-9_-]+\)|color-mix\(in srgb, var\(--av-[a-z0-9-]+\) \d+%, var\(--av-(fonce|clair)\)\))$/;

describe('<Avatar /> : une config inconnue ou corrompue donne le rendu par défaut', () => {
  const defaut = sansIds(svgDe(<Avatar config={null} />));

  it.each([
    ['undefined', undefined],
    ['une chaîne', 'pas une config'],
    ['un tableau', [{ v: V }]],
    ['une version inconnue', { v: 1, mo: 2 }],
    ['un index hors borne', { v: V, mo: 99 }],
    ['un champ en trop', { v: V, mo: 2, couleur: 'red' }],
    ['plus de 256 octets', { v: V, mq: Array.from({ length: 200 }, (_, i) => i % 4) }],
  ])('%s', (_nom, config) => {
    const svg = svgDe(<Avatar config={config} />);
    expect(sansIds(svg)).toBe(defaut);
    expect(svg.querySelectorAll('path').length).toBeGreaterThan(10);
  });

  it('le rendu par défaut n’a pas de teinte de peau réelle (FR-012) : il prend la teinte imaginaire', () => {
    expect(defaut).toContain('var(--av-peau-13)');
    for (let i = 1; i <= 12; i++) expect(defaut).not.toContain(`var(--av-peau-${i})`);
  });

  it('une config valide n’est pas le rendu par défaut', () => {
    expect(sansIds(svgDe(<Avatar config={{ v: V, pe: 3, ch: idx('ch', 'afro') }} />))).not.toBe(defaut);
  });
});

describe('<Avatar /> : aucune chaîne venue du client n’entre dans le SVG', () => {
  it('une config piégée ne laisse passer ni balise, ni URL, ni couleur', () => {
    const piege = { v: V, mo: '<script>alert(1)</script>', ch: 'url(javascript:alert(1))', c1: '#ff0000', __html: '<img onerror=x>' };
    const html = svgDe(<Avatar config={piege} />).outerHTML;
    for (const x of ['script', 'javascript', 'onerror', '#ff0000', 'img']) expect(html).not.toContain(x);
  });

  it('toutes les couleurs sont des tokens --av-* ou --passage-* (FR-044), sur toute la gamme', () => {
    const configs = [
      { v: V },
      { v: V, mo: 3, ta: 2, ag: 2, mb: 1, pe: 2, ch: 6, cc: 7, pi: 4, mq: [0, 1, 2, 3], mc: 5, pd: [0, 1, 2, 3], ha: 8, ba: 2, c1: 12, c2: 11, c3: 10, mf: 1, co: 1, lu: 3, ac: [0, 1, 2, 3, 4], pn: [0, 1, 2], al: 2, ob: 1 },
      { v: V, mb: 3, ch: 13, ha: 7, mf: 2, co: 5, lu: 1, pn: [3, 4, 5], al: 4, ob: 3 },
      { v: V, mb: 2, ch: 9, ha: 4, ba: 1, co: 2, lu: 2, pn: [6], al: 3, ob: 4 },
    ];
    for (const config of configs) {
      for (const pose of ['debout', 'marche', 'perron', 'sommeil'] as const) {
        const svg = svgDe(<Avatar config={config} pose={pose} />);
        for (const el of svg.querySelectorAll('*')) {
          for (const attr of ['fill', 'stroke', 'stop-color']) {
            const v = el.getAttribute(attr);
            if (v !== null) expect(v, `${el.tagName} ${attr}`).toMatch(COULEUR);
          }
        }
      }
    }
  });

  it('les sources du rendu ne portent aucun hexadécimal', () => {
    for (const f of ['src/components/ui/Avatar.tsx', 'src/lib/passage/avatar/affiche.ts']) {
      expect(readFileSync(join(process.cwd(), f), 'utf8'), f).not.toMatch(/#[0-9a-fA-F]{3,8}\b/);
    }
  });
});

describe('<Avatar /> : poses', () => {
  const cfg = { v: V, pe: 6, ch: idx('ch', 'locks') };

  it('debout : les jambes et les bras se balancent, aucun perron', () => {
    const svg = svgDe(<Avatar config={cfg} />);
    expect(svg.getAttribute('data-pose')).toBe('debout');
    expect(svg.querySelectorAll('.c-jambe')).toHaveLength(2);
    expect(svg.querySelector('.c-bras')).not.toBeNull();
    expect(svg.querySelector('[fill="var(--passage-perron)"]')).toBeNull();
    expect(svg.classList.contains('av-marche')).toBe(false);
  });

  it('en marche : la classe qui anime le pas est posée', () => {
    expect(svgDe(<Avatar config={cfg} pose="marche" />).classList.contains('av-marche')).toBe(true);
  });

  it('sur le perron, éveillé : assis sur la marche, la tête droite', () => {
    const svg = svgDe(<Avatar config={cfg} pose="perron" />);
    expect(svg.querySelector('[fill="var(--passage-perron)"]')).not.toBeNull();
    expect(svg.querySelector('[stroke="var(--passage-perron-bord)"]')).not.toBeNull();
    expect(svg.querySelector('.c-jambe')).toBeNull();
    expect(svg.querySelector('.c-tete [transform^="rotate"]')).toBeNull();
  });

  it('assoupi sur le perron : la tête s’incline, le souffle ralentit', () => {
    const svg = svgDe(<Avatar config={cfg} pose="sommeil" />);
    expect(svg.querySelector('[fill="var(--passage-perron)"]')).not.toBeNull();
    expect(svg.querySelector('.c-tete [transform^="rotate(13"]')).not.toBeNull();
    expect(svg.classList.contains('av-sommeil')).toBe(true);
  });

  it('en portrait, on ne dort jamais et le cadre est carré', () => {
    const svg = svgDe(<Avatar config={cfg} pose="sommeil" cadre="portrait" />);
    expect(svg.querySelector('.c-tete [transform^="rotate"]')).toBeNull();
    const [, , w, h] = (svg.getAttribute('viewBox') ?? '').split(' ').map(Number);
    expect(w).toBe(h);
  });

  it('en fauteuil, le fauteuil reste, sans perron, et sa roue tourne en marche', () => {
    const fauteuil = { v: V, mb: idx('mb', 'fauteuil') };
    for (const pose of ['debout', 'perron', 'sommeil'] as const) {
      const svg = svgDe(<Avatar config={fauteuil} pose={pose} />);
      expect(svg.querySelector('[fill="var(--passage-perron)"]'), pose).toBeNull();
      expect(svg.querySelector('.c-roue'), pose).not.toBeNull();
    }
  });

  it('l’allure et l’objet en main changent le dessin', () => {
    const libre = sansIds(svgDe(<Avatar config={{ v: V }} />));
    expect(sansIds(svgDe(<Avatar config={{ v: V, al: idx('al', 'poches') }} />))).not.toBe(libre);
    const parapluie = svgDe(<Avatar config={{ v: V, ob: idx('ob', 'parapluie') }} />).outerHTML;
    expect(parapluie).toContain('var(--av-bois)');
    expect(libre).not.toContain('var(--av-bois)');
  });

  it('le délai désynchronise les animations, et `fige` les arrête', () => {
    const svg = svgDe(<Avatar config={cfg} delai={-1.5} fige />);
    expect(svg.style.getPropertyValue('--d')).toBe('-1.5s');
    expect(svg.classList.contains('av-fige')).toBe(true);
  });

  it('le SVG est décoratif', () => {
    const svg = svgDe(<Avatar config={cfg} />);
    expect(svg.getAttribute('aria-hidden')).toBe('true');
    expect(svg.getAttribute('focusable')).toBe('false');
  });
});

describe('<Avatar /> : les taches de rousseur ne passent pas pour des yeux clos', () => {
  it.each([0, 3, 9, 13])('peau %i : un semis d’au moins six points, tous sous la ligne des yeux', (pe) => {
    const svg = svgDe(<Avatar config={{ v: V, pe, pd: [idx('pd', 'rousseur')] }} cadre="portrait" />);
    // Le cadre portrait est posé sur la tête : t = 2,25 hh, haut = hy − 0,36 t, ry = hh / 2.
    const [, y, t] = (svg.getAttribute('viewBox') ?? '').split(' ').map(Number);
    const hy = y + 0.36 * t;
    const ry = t / 4.5;
    const points = [...svg.querySelectorAll('[data-part="rousseur"] circle')].map((c) => Number(c.getAttribute('cy')));
    expect(points.length).toBeGreaterThanOrEqual(6);
    for (const cy of points) expect(cy).toBeGreaterThan(hy + 0.25 * ry);
  });
});

describe('mouvement réduit (FR-043)', () => {
  const css = readFileSync(join(process.cwd(), 'src/app/globals.css'), 'utf8');

  it('globals.css fige tout avatar sous prefers-reduced-motion', () => {
    const bloc = css.match(/@media \(prefers-reduced-motion: reduce\) \{\s*\.av,[^{]*\{[^}]*animation: none !important;/);
    expect(bloc).not.toBeNull();
  });

  it('les animations de l’avatar existent, préfixées pour ne rien écraser', () => {
    for (const k of ['av-poids', 'av-respire', 'av-respire-lent', 'av-balance', 'av-echarpe', 'av-pas-a', 'av-pas-b', 'av-rebond', 'av-roue']) {
      expect(css, k).toContain(`@keyframes ${k} `);
    }
  });
});
