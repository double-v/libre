/**
 * Tirage d'un avatar au hasard (spec 014, FR-013) : le premier avatar d'un
 * membre, enregistré à sa première entrée dans le Passage.
 *
 * Toute la gamme peut sortir : chaque option de chaque champ. Rien n'est
 * corrélé au genre : barbe, maquillage, jupe ou cheveux longs sont tirés
 * indépendamment. Quelques fréquences reprennent le prototype pour un
 * premier avatar sobre (souvent sans couvre-chef ni lunettes, plus souvent
 * gris ou blancs au grand âge, le plus souvent les mains vides). **Jamais de
 * pin's** : un pin's est un choix, pas un hasard.
 */
import { OPTIONS, NB_PEAU_REELLES, NB_PEAU, VERSION_CATALOGUE, type AvatarConfig, type NomListe } from './catalogue';

function aleaSur(): number {
  return crypto.getRandomValues(new Uint32Array(1))[0] / 2 ** 32;
}

export function tirerAvatar(alea: () => number = aleaSur): AvatarConfig {
  const index = (n: number) => Math.floor(alea() * n);
  const un = (liste: NomListe) => index(OPTIONS[liste].length);
  /** Un index hors du premier (« aucune », « uni »…), ou le premier. */
  const sauf0 = (liste: NomListe, p0: number) => (alea() < p0 ? 0 : 1 + index(OPTIONS[liste].length - 1));
  const plusieurs = (liste: NomListe, p: number) => OPTIONS[liste].map((_, i) => i).filter(() => alea() < p);
  const idx = (liste: NomListe, id: string) => OPTIONS[liste].findIndex((o) => o.id === id);

  const ag = un('ag');
  const grandAge = ag === idx('ag', 'grand');
  const a: Record<string, number | number[]> = {
    mo: un('mo'),
    ta: un('ta'),
    ag,
    mb: alea() < 0.8 ? 0 : un('mb'),
    pe: alea() < 0.06 ? NB_PEAU_REELLES + index(NB_PEAU - NB_PEAU_REELLES) : index(NB_PEAU_REELLES),
    ch: un('ch'),
    cc: grandAge && alea() < 0.6 ? idx('cc', alea() < 0.5 ? 'gris' : 'blanc') : un('cc'),
    ye: un('ye'),
    bo: un('bo'),
    pi: sauf0('pi', 0.6),
    mq: plusieurs('mq', 0.18),
    mc: un('mc'),
    pd: plusieurs('pd', 0.12),
    ha: un('ha'),
    ba: un('ba'),
    c1: un('tx'),
    c2: un('tx'),
    c3: un('tx'),
    mf: sauf0('mf', 0.6),
    co: sauf0('co', 0.55),
    lu: sauf0('lu', 0.6),
    ac: plusieurs('ac', 0.18),
    al: un('al'),
    ob: sauf0('ob', 0.6),
  };

  // Forme compacte : zéros et listes vides omis.
  const config: AvatarConfig = { v: VERSION_CATALOGUE };
  for (const [cle, v] of Object.entries(a)) {
    if (Array.isArray(v) ? v.length > 0 : v !== 0) config[cle] = v;
  }
  return config;
}
