// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { categorieReseau, lireTable } from '../reseau';

const texte = (n: number) => [24, 16, 8, 0].map((d) => (n >>> d) & 255).join('.');

describe('table générée', () => {
  it('plages triées, disjointes, catégories connues (invariants)', () => {
    const { debuts, fins, categories } = lireTable();
    expect(debuts.length).toBeGreaterThan(1000);
    expect(fins.length).toBe(debuts.length);
    expect(categories.length).toBe(debuts.length);
    let fautes = 0;
    for (let i = 0; i < debuts.length; i++) {
      if (fins[i] < debuts[i] || categories[i] < 1 || categories[i] > 3 || (i > 0 && debuts[i] <= fins[i - 1])) fautes++;
    }
    expect(fautes).toBe(0);
  });
  it('bornes exactes : le premier et le dernier octet sont dedans, les voisins libres dehors', () => {
    const { debuts, fins } = lireTable();
    let vues = 0;
    for (let i = 1; i < debuts.length - 1 && vues < 200; i++) {
      if (debuts[i] - fins[i - 1] < 2 || debuts[i + 1] - fins[i] < 2) continue;
      vues++;
      expect(categorieReseau(texte(debuts[i]))).not.toBeNull();
      expect(categorieReseau(texte(fins[i]))).not.toBeNull();
      expect(categorieReseau(texte(debuts[i] - 1))).toBeNull();
      expect(categorieReseau(texte(fins[i] + 1))).toBeNull();
    }
    expect(vues).toBe(200);
  });
});

describe('témoins (M9)', () => {
  it.each([['Free', '212.27.40.240'], ['Orange', '80.10.246.2'], ['SFR', '109.0.66.10'], ['Bouygues', '194.158.122.10']])('un résolveur de %s reste ordinaire', (_f, ip) => {
    expect(categorieReseau(ip)).toBeNull();
  });
  it('un hébergeur est reconnu, y compris en IPv4 enrobée', () => {
    expect(categorieReseau('51.38.0.1')).toBe('hebergement');
    expect(categorieReseau('::ffff:51.38.0.1')).toBe('hebergement');
  });
  it('le relais privé d’Apple est reconnu comme tel', () => {
    expect(categorieReseau('172.224.226.1')).toBe('relais');
  });
  it.each(['unknown', '', '1.2.3', '051.38.0.1', '51.38.0.256', '51.38.0.1.1', '2001:41d0::1', ' 51.38.0.1'])('« %s » ne donne rien', (ip) => {
    expect(categorieReseau(ip)).toBeNull();
  });
});
