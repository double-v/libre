// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { paysConnexion, paysDifferent, paysVille } from '../pays';
import { enFrance } from '../territoires';

describe('enFrance (R4)', () => {
  it.each([
    ['Lille', 50.63, 3.06], ['Dunkerque', 51.03, 2.38], ['Maubeuge', 50.28, 3.97], ['Givet', 50.14, 4.82],
    ['Strasbourg', 48.58, 7.75], ['Lauterbourg', 48.97, 8.18], ['Thionville', 49.36, 6.17], ['Mulhouse', 47.75, 7.34],
    ['Pontarlier', 46.9, 6.35], ['Annemasse', 46.19, 6.23], ['Gex', 46.33, 6.06], ['Chamonix', 45.92, 6.87],
    ['Lyon', 45.76, 4.84], ['Briançon', 44.9, 6.64], ['Nice', 43.7, 7.27], ['Menton', 43.77, 7.5], ['Marseille', 43.3, 5.37],
    ['Hendaye', 43.36, -1.78], ['Lourdes', 43.09, -0.05], ['Perpignan', 42.7, 2.9], ['Cerbère', 42.44, 3.16],
    ['Brest', 48.39, -4.49], ['Bordeaux', 44.84, -0.58], ['Ajaccio', 41.92, 8.74], ['Bastia', 42.7, 9.45],
    ['Pointe-à-Pitre', 16.24, -61.53], ['Fort-de-France', 14.6, -61.07], ['Cayenne', 4.92, -52.31], ['Saint-Denis', -20.88, 55.45],
    ['Mamoudzou', -12.78, 45.23], ['Saint-Pierre', 46.78, -56.18], ['Gustavia', 17.9, -62.85], ['Marigot', 18.07, -63.08],
    ['Mata-Utu', -13.28, -176.17], ['Papeete', -17.54, -149.57], ['Nouméa', -22.27, 166.44], ['Port-aux-Français', -49.35, 70.22],
  ])('%s est en France', (_nom, lat, lng) => expect(enFrance(lat, lng)).toBe(true));

  it.each([
    ['Bruxelles', 50.85, 4.35], ['Genève', 46.2, 6.14], ['Lausanne', 46.52, 6.63], ['Luxembourg', 49.61, 6.13],
    ['Turin', 45.07, 7.69], ['Gérone', 41.98, 2.82], ['Saint-Sébastien', 43.32, -1.98], ['Andorre', 42.51, 1.52], ['Londres', 51.51, -0.13],
    ['Abidjan', 5.35, -4.02], ['Dakar', 14.72, -17.47], ['Casablanca', 33.57, -7.59], ['aucune position', 0, 0],
  ])('%s n’y est pas', (_nom, lat, lng) => expect(enFrance(lat, lng)).toBe(false));
});

describe('paysConnexion (M2)', () => {
  it.each(['XX', 'T1', 'fr', 'FRA', 'ZZ', 'EU', '', ' FR'])('refuse « %s »', (v) => {
    expect(paysConnexion({ 'x-vercel-ip-country': v })).toBeNull();
  });
  it('n’accepte que l’en-tête de Vercel, en une seule valeur', () => {
    expect(paysConnexion({ 'x-country': 'CI', 'cf-ipcountry': 'CI' })).toBeNull();
    expect(paysConnexion({ 'x-vercel-ip-country': ['CI', 'FR'] })).toBeNull();
    expect(paysConnexion(new Headers())).toBeNull();
    expect(paysConnexion(new Headers({ 'x-vercel-ip-country': 'CI' }))).toBe('CI');
  });
  it('ramène l’outre-mer à la France', () => {
    for (const c of ['RE', 'GP', 'MQ', 'GF', 'YT', 'PM', 'BL', 'MF', 'WF', 'PF', 'NC', 'TF', 'FR']) {
      expect(paysConnexion({ 'x-vercel-ip-country': c }), c).toBe('FR');
    }
  });
});

describe('paysVille (M1)', () => {
  it('des coordonnées françaises l’emportent sur le nom envoyé', () => {
    expect(paysVille({ lat: 45.76, lng: 4.84 }, "Côte d'Ivoire")).toBe('FR');
  });
  it.each([["Côte d'Ivoire", 'CI'], ['Côte d’Ivoire', 'CI'], ['cote d’ivoire', 'CI'], ['Sénégal', 'SN'], ['Allemagne', 'DE'], ['Belgique', 'BE'], ['Suisse', 'CH']])('hors de France, « %s » donne %s', (nom, code) => {
    expect(paysVille({ lat: 5.35, lng: -4.02 }, nom)).toBe(code);
  });
  it.each([
    ['Gand', 51.05, 3.72, 'Belgique', 'BE'], ['Tournai', 50.6, 3.39, 'Belgique', 'BE'], ['Mons', 50.45, 3.95, 'Belgique', 'BE'],
    ['Ypres', 50.85, 2.88, 'Belgique', 'BE'], ['Arlon', 49.68, 5.82, 'Belgique', 'BE'], ['Esch', 49.5, 5.98, 'Luxembourg', 'LU'],
    ['Sarrebruck', 49.23, 7, 'Allemagne', 'DE'], ['Fribourg-en-Brisgau', 47.99, 7.85, 'Allemagne', 'DE'], ['Kehl', 48.57, 7.81, 'Allemagne', 'DE'],
    ['Bâle', 47.56, 7.59, 'Suisse', 'CH'], ['Nyon', 46.38, 6.24, 'Suisse', 'CH'], ['Monaco', 43.73, 7.42, 'Monaco', 'MC'],
    ['Irun', 43.34, -1.79, 'Espagne', 'ES'], ['Jersey', 49.19, -2.11, 'Jersey', 'JE'], ['Philipsburg', 18.02, -63.05, 'Saint-Martin (partie néerlandaise)', 'SX'],
  ])('%s, chez un voisin : son pays avec un nom, aucune conclusion sans', (_v, lat, lng, nom, code) => {
    expect(paysVille({ lat, lng }, nom)).toBe(code);
    expect(paysVille({ lat, lng })).toBeNull();
    // Un nom lointain dans une zone frontière reste un mensonge (M1).
    expect(paysVille({ lat, lng }, "Côte d'Ivoire")).toBe('FR');
  });
  it('sans position ou avec un nom inconnu, ne conclut pas', () => {
    expect(paysVille(null, 'France')).toBeNull();
    expect(paysVille({ lat: 5.35, lng: -4.02 }, 'Atlantide')).toBeNull();
    expect(paysVille({ lat: 5.35, lng: -4.02 })).toBeNull();
  });
});

it('paysDifferent ne conclut rien d’un pays inconnu', () => {
  expect(paysDifferent('CI', 'FR')).toBe(true);
  expect(paysDifferent('FR', 'FR')).toBe(false);
  expect(paysDifferent(null, 'FR')).toBe(false);
  expect(paysDifferent('CI', null)).toBe(false);
});
