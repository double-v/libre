/**
 * Quartiers du Passage (spec 014, R5, P11/P12) : paliers sans trilatération.
 *
 * Les positions sont ramenées au centre d'une maille de 0,1° avant tout
 * calcul. Une maille couvre [k × 0,1 ; (k + 1) × 0,1[ en latitude comme en
 * longitude. Bouger sa propre position à l'intérieur d'une maille ne change
 * donc aucun palier : c'est ce qui borne la résolution d'un attaquant.
 */
import { describe, it, expect } from 'vitest';
import {
  PALIERS,
  MAX_VOISINS,
  palierEntre,
  palierPourDistance,
  repartir,
  type Position,
} from '@/lib/passage/quartiers';

/** Générateur déterministe (mulberry32) : une graine = un ordre. */
function graine(n: number): () => number {
  return () => {
    n = (n + 0x6d2b79f5) | 0;
    let t = Math.imul(n ^ (n >>> 15), 1 | n);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

const PARIS: Position = { lat: 48.853, lng: 2.349 };

describe('bornes des paliers', () => {
  it.each([
    [0, 'tout_pres'], [10, 'tout_pres'], [10.001, 'ville'],
    [30, 'ville'], [30.001, 'departement'],
    [80, 'departement'], [80.001, 'region'],
    [200, 'region'], [200.001, 'plus_loin'], [5000, 'plus_loin'],
  ] as const)('%s km → %s', (km, palier) => {
    expect(palierPourDistance(km)).toBe(palier);
  });

  it('les paliers vont du plus proche au plus loin', () => {
    expect(PALIERS).toEqual(['tout_pres', 'ville', 'departement', 'region', 'plus_loin']);
  });
});

describe('maille de 0,1°', () => {
  // Quatre coins d'une même maille [48.8 ; 48.9[ × [2.3 ; 2.4[.
  const memeMaille: Position[] = [
    { lat: 48.801, lng: 2.301 },
    { lat: 48.899, lng: 2.399 },
    { lat: 48.801, lng: 2.399 },
    { lat: 48.85, lng: 2.35 },
  ];
  // Des voisins à toutes les distances, dont plusieurs près des bornes.
  const voisins: Position[] = [];
  for (let dlat = -2.5; dlat <= 2.5; dlat += 0.07) {
    for (let dlng = -3; dlng <= 3; dlng += 0.11) voisins.push({ lat: 48.85 + dlat, lng: 2.35 + dlng });
  }

  it('deux positions de la même maille donnent le même palier pour tout voisin', () => {
    for (const v of voisins) {
      const paliers = new Set(memeMaille.map((moi) => palierEntre(moi, v)));
      expect(paliers.size, JSON.stringify(v)).toBe(1);
    }
  });

  it('et c’est vrai aussi vu du voisin', () => {
    for (const v of voisins) {
      const paliers = new Set(memeMaille.map((autre) => palierEntre(v, autre)));
      expect(paliers.size).toBe(1);
    }
  });

  it('les voisins couvrent bien plusieurs paliers (le test ne passe pas à vide)', () => {
    const vus = new Set(voisins.map((v) => palierEntre(PARIS, v)));
    expect(vus.size).toBe(5);
  });

  it('distances réelles : même quartier, Orléans en région, Lyon plus loin', () => {
    expect(palierEntre(PARIS, { lat: 48.86, lng: 2.34 })).toBe('tout_pres');
    expect(palierEntre(PARIS, { lat: 47.902, lng: 1.909 })).toBe('region');
    expect(palierEntre(PARIS, { lat: 45.764, lng: 4.835 })).toBe('plus_loin');
  });
});

describe('position absente', () => {
  it.each([
    [null, PARIS],
    [PARIS, null],
    [undefined, PARIS],
    [null, null],
  ])('%o × %o → plus_loin', (a, b) => {
    expect(palierEntre(a as Position, b as Position)).toBe('plus_loin');
  });

  it('une position hors bornes vaut absente', () => {
    expect(palierEntre(PARIS, { lat: 91, lng: 0 })).toBe('plus_loin');
    expect(palierEntre(PARIS, { lat: Number.NaN, lng: 2 })).toBe('plus_loin');
  });
});

describe('répartition', () => {
  type V = { id: string; position: Position };
  const pres = (i: number): V => ({ id: `p${i}`, position: { lat: 48.853, lng: 2.349 } });
  const ville = (i: number): V => ({ id: `v${i}`, position: { lat: 48.853, lng: 2.65 } });
  const loin = (i: number): V => ({ id: `l${i}`, position: { lat: 43.6, lng: 1.44 } });
  const sans = (i: number): V => ({ id: `s${i}`, position: null });

  it('renvoie les cinq paliers dans l’ordre, chacun avec ses voisins', () => {
    const q = repartir(PARIS, [pres(1), ville(1), loin(1), sans(1)], graine(1));
    expect(q.map((x) => x.palier)).toEqual([...PALIERS]);
    expect(q.find((x) => x.palier === 'tout_pres')!.voisins.map((v) => v.id)).toEqual(['p1']);
    expect(q.find((x) => x.palier === 'ville')!.voisins.map((v) => v.id)).toEqual(['v1']);
    expect(q.find((x) => x.palier === 'plus_loin')!.voisins.map((v) => v.id).sort()).toEqual(['l1', 's1']);
  });

  it('pas plus de 60 voisins, les paliers proches d’abord', () => {
    const tous = [
      ...Array.from({ length: 50 }, (_, i) => loin(i)),
      ...Array.from({ length: 30 }, (_, i) => ville(i)),
      ...Array.from({ length: 20 }, (_, i) => pres(i)),
    ];
    const q = repartir(PARIS, tous, graine(7));
    const compte = Object.fromEntries(q.map((x) => [x.palier, x.voisins.length]));
    expect(MAX_VOISINS).toBe(60);
    expect(compte).toEqual({ tout_pres: 20, ville: 30, departement: 0, region: 0, plus_loin: 10 });
  });

  it('l’échantillon du palier coupé est tiré au hasard', () => {
    const tous = [...Array.from({ length: 60 }, (_, i) => pres(i)), ...Array.from({ length: 40 }, (_, i) => loin(i))];
    const a = repartir(PARIS, [...tous, ...Array.from({ length: 10 }, (_, i) => pres(100 + i))], graine(1));
    const b = repartir(PARIS, [...tous, ...Array.from({ length: 10 }, (_, i) => pres(100 + i))], graine(2));
    const ids = (q: ReturnType<typeof repartir<V>>) => q[0].voisins.map((v) => v.id).sort().join();
    expect(ids(a)).not.toBe(ids(b));
  });

  it('l’ordre dans un palier change selon la graine, et pas selon la distance', () => {
    const tous = Array.from({ length: 12 }, (_, i) => ({ id: `p${i}`, position: { lat: 48.853 + i * 0.001, lng: 2.349 } }));
    const ordre = (n: number) => repartir(PARIS, tous, graine(n))[0].voisins.map((v) => v.id).join();
    const ordres = new Set([1, 2, 3, 4, 5].map(ordre));
    expect(ordres.size).toBeGreaterThan(1);
    expect(ordre(9)).toBe(ordre(9));
  });

  it('aucun nombre de kilomètres ni coordonnée dans la sortie', () => {
    const q = repartir(PARIS, [pres(1), ville(1), loin(1)], graine(3));
    const json = JSON.stringify(q);
    expect(json).not.toMatch(/distance|km|lat|lng|position/i);
    for (const { voisins } of q) for (const v of voisins) expect(Object.keys(v)).toEqual(['id']);
  });

  it('ne modifie pas la liste reçue', () => {
    const tous = [pres(1), pres(2), pres(3)];
    const copie = JSON.stringify(tous);
    repartir(PARIS, tous, graine(4));
    expect(JSON.stringify(tous)).toBe(copie);
  });
});
