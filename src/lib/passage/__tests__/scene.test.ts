/**
 * Tests — géométrie de la rue du Passage (spec 014, US1, T034).
 *
 * La place d'un voisin ne doit dépendre que de son rang dans la liste du
 * serveur (déjà mélangée) : si elle dépendait de son identifiant, la rue
 * dessinerait toujours la même personne au même endroit, et l'ordre aléatoire
 * de FR-002 ne servirait à rien. Le décor, lui, vient d'une graine fixe et ne
 * dit rien de qui regarde.
 */
import { describe, it, expect } from 'vitest';
import {
  arretSuivant,
  arrets,
  cibleCamera,
  cielDeLHeure,
  construireDecor,
  entreeDe,
  poserRue,
  quartierA,
  silhouettes,
  voisinProche,
  LARGEUR_QUARTIER_MIN,
  PAS_VOISIN,
  X_DEPART,
} from '../scene';
import type { Palier } from '../quartiers';

const vs = (palier: Palier, ...ids: string[]) => ids.map((id) => ({ id, palier }));

describe('poserRue', () => {
  it('dessine toujours les quatre quartiers, et « Plus loin » seulement s’il est habité', () => {
    expect(poserRue([]).quartiers.map((q) => q.palier)).toEqual(['tout_pres', 'ville', 'departement', 'region']);
    expect(poserRue(vs('plus_loin', 'z')).quartiers.map((q) => q.palier)).toEqual(['tout_pres', 'ville', 'departement', 'region', 'plus_loin']);
  });

  it('les quartiers se suivent sans trou, chacun au moins de la largeur minimale', () => {
    const rue = poserRue([...vs('ville', 'a', 'b'), ...vs('region', 'c')]);
    rue.quartiers.forEach((q, i) => {
      expect(q.fin - q.debut).toBeGreaterThanOrEqual(LARGEUR_QUARTIER_MIN);
      if (i > 0) expect(q.debut).toBe(rue.quartiers[i - 1].fin);
    });
    expect(rue.largeur).toBe(rue.quartiers.at(-1)!.fin);
  });

  it('un quartier peuplé s’élargit pour que chacun ait sa place', () => {
    const ids = Array.from({ length: 20 }, (_, i) => `v${i}`);
    const rue = poserRue(vs('tout_pres', ...ids));
    const q = rue.quartiers[0];
    expect(q.fin - q.debut).toBeGreaterThanOrEqual(20 * PAS_VOISIN);
    const xs = rue.places.map((p) => p.x);
    for (let i = 1; i < xs.length; i++) expect(xs[i] - xs[i - 1]).toBeGreaterThan(PAS_VOISIN * 0.6);
  });

  it('chacun est placé dans le quartier de son palier, dans l’ordre reçu', () => {
    const rue = poserRue([...vs('tout_pres', 'a', 'b', 'c'), ...vs('departement', 'd')]);
    for (const p of rue.places) {
      const q = rue.quartiers[quartierA(p.x, rue.quartiers)];
      expect(q.palier).toBe(p.palier);
    }
    expect(rue.places.map((p) => p.voisinId)).toEqual(['a', 'b', 'c', 'd']);
    expect(rue.places[0].x).toBeLessThan(rue.places[1].x);
    expect(rue.places[1].x).toBeLessThan(rue.places[2].x);
  });

  it('la place ne dépend que du rang, jamais de l’identité', () => {
    const un = poserRue(vs('ville', 'alice', 'bob', 'chloe'));
    const deux = poserRue(vs('ville', 'chloe', 'alice', 'bob'));
    expect(deux.places.map((p) => [p.x, p.dir, p.delai])).toEqual(un.places.map((p) => [p.x, p.dir, p.delai]));
    expect(deux.places.map((p) => p.voisinId)).toEqual(['chloe', 'alice', 'bob']);
  });

  it('personne n’est posé sur ta maison', () => {
    const rue = poserRue(vs('tout_pres', 'a'));
    expect(rue.places[0].x).toBeGreaterThan(X_DEPART + 100);
  });
});

describe('arrêts et caméra', () => {
  const rue = poserRue([...vs('tout_pres', 'a', 'b'), ...vs('ville', 'c')]);

  it('les arrêts sont triés et passent à côté de chaque voisin, du côté d’où l’on vient', () => {
    const a = arrets(rue.places, rue.quartiers, 1);
    expect([...a].sort((x, y) => x - y)).toEqual(a);
    for (const p of rue.places) expect(a).toContain(p.x - 56);
    expect(arrets(rue.places, rue.quartiers, -1)).toContain(rue.places[0].x + 56);
    rue.quartiers.forEach((_, q) => expect(a).toContain(entreeDe(q, rue.quartiers)));
  });

  it('l’arrêt suivant avance ou recule, et s’arrête au bout', () => {
    const a = [100, 200, 300];
    expect(arretSuivant(150, a, 1)).toBe(200);
    expect(arretSuivant(150, a, -1)).toBe(100);
    expect(arretSuivant(305, a, 1)).toBeNull();
    expect(arretSuivant(95, a, -1)).toBeNull();
    expect(arretSuivant(200, a, 1)).toBe(300);
  });

  it('la caméra reste dans le monde et ne bouge pas dans la zone morte', () => {
    expect(cibleCamera({ moi: 100, cam: 0, cadre: 400, monde: 5000 })).toBe(0);
    expect(cibleCamera({ moi: 4990, cam: 0, cadre: 400, monde: 5000 })).toBe(4600);
    expect(cibleCamera({ moi: 1200, cam: 1000, cadre: 400, monde: 5000 })).toBe(1000);
    expect(cibleCamera({ moi: 1400, cam: 1000, cadre: 400, monde: 5000 })).toBeCloseTo(1400 - 400 * 0.64);
  });

  it('avec un panneau, la caméra cadre les deux personnes dans la partie libre', () => {
    const c = cibleCamera({ moi: 2000, cam: 0, cadre: 1000, monde: 5000, voisin: 2100, panneau: 400 });
    expect(c).toBe(2050 - 300);
  });

  it('le voisin proche est le plus près sous le rayon, et personne au-delà', () => {
    const ps = [{ x: 100 }, { x: 160 }, { x: 400 }];
    expect(voisinProche(150, ps)).toBe(ps[1]);
    expect(voisinProche(280, ps)).toBeNull();
  });
});

describe('cielDeLHeure', () => {
  it.each([
    [0, 'nuit'], [5, 'nuit'], [6, 'soir'], [7, 'soir'], [8, 'jour'], [12, 'jour'], [17, 'jour'], [18, 'soir'], [21, 'soir'], [22, 'nuit'], [23, 'nuit'],
  ])('%i h → %s', (h, ciel) => expect(cielDeLHeure(h)).toBe(ciel));
});

describe('construireDecor', () => {
  const rue = poserRue([...vs('ville', 'a'), ...vs('plus_loin', 'z')]);

  it('est identique d’une visite à l’autre', () => {
    expect(construireDecor(rue.quartiers)).toEqual(construireDecor(rue.quartiers));
    expect(silhouettes(rue.largeur, 0.2, 300, 1, rue.quartiers, 1)).toEqual(silhouettes(rue.largeur, 0.2, 300, 1, rue.quartiers, 1));
  });

  it('chaque bâtiment tient dans son quartier, et la forme suit le quartier', () => {
    const d = construireDecor(rue.quartiers);
    const formes: Record<string, string> = { tout_pres: 'boutique', ville: 'immeuble', departement: 'maison' };
    expect(d.batiments.length).toBeGreaterThan(5);
    for (const b of d.batiments) {
      const q = rue.quartiers[quartierA(b.x, rue.quartiers)];
      expect(b.x + b.w).toBeLessThanOrEqual(q.fin);
      expect(b.forme).toBe(formes[q.palier]);
    }
  });

  it('pose des traces dans chaque quartier, et aucune sur ta maison', () => {
    const d = construireDecor(rue.quartiers);
    rue.quartiers.forEach((q) => expect(d.traces.some((t) => t.x >= q.debut && t.x < q.fin)).toBe(true));
    expect(d.traces.every((t) => t.x >= 300)).toBe(true);
  });
});
