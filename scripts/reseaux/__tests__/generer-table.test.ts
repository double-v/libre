// @vitest-environment node
import { describe, it, expect } from 'vitest';
import { construire, decrireSource, lireCidr, rendre, TAILLE_MAX } from '../generer-table.mjs';

const ip = (s: string) => s.split('.').reduce((n, o) => n * 256 + Number(o), 0);

describe('générateur de la table des réseaux', () => {
  it('fusionne, rend disjoint, et donne la priorité au relais puis au VPN', () => {
    const plages = construire({
      datacenter: '10.0.0.0/24\n10.0.1.0/24\n',
      vpn: '10.0.0.128/25\n',
      relais: '2a02:26f7::/64,FR,,Paris,\n10.0.0.192/26,FR,,Paris,\n192.0.2.0/24,FR,,Paris,\n',
    });
    expect(plages).toEqual([
      [ip('10.0.0.0'), ip('10.0.0.127'), 1],
      [ip('10.0.0.128'), ip('10.0.0.191'), 2],
      [ip('10.0.0.192'), ip('10.0.0.255'), 3],
      [ip('10.0.1.0'), ip('10.0.1.255'), 1],
    ]);
  });
  it('un relais au milieu coupe la plage en deux', () => {
    expect(construire({ datacenter: '10.0.0.0/24', vpn: '', relais: '10.0.0.64/26,FR,,,' })).toEqual([
      [ip('10.0.0.0'), ip('10.0.0.63'), 1],
      [ip('10.0.0.64'), ip('10.0.0.127'), 3],
      [ip('10.0.0.128'), ip('10.0.0.255'), 1],
    ]);
  });
  it.each(['10.0.0.0', '10.0.0.0/33', '256.0.0.0/8', '010.0.0.0/8', '10.0.0.1/24', '10.0.0/24', '<html>'])('refuse « %s »', (c) => {
    expect(() => lireCidr(c)).toThrow();
    expect(() => construire({ datacenter: c, vpn: '', relais: '' })).toThrow();
  });
  it('échoue au-delà du budget de taille (M10)', () => {
    const trop = Array.from({ length: Math.ceil(TAILLE_MAX / 11) }, (_, i) => [i * 2, i * 2, 1]);
    expect(() => rendre(trop, [], '2026-12-23')).toThrow(/trop lourde/);
  });
  it('décrit chaque source par son empreinte et son nombre de lignes', () => {
    expect(decrireSource('u', 'abc\n')).toEqual({ url: 'u', sha256: 'edeaaff3f1774ad2888673770c6d64097e391bc362d7d6fb34982ddf0efd18cb', lignes: 1 });
  });
});
