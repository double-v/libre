#!/usr/bin/env node
/**
 * Génère `src/lib/connexion/table-reseaux.generated.ts` (spec 013, R3).
 *
 *   node scripts/reseaux/generer-table.mjs <dossier des sources>
 *
 * Le dossier contient `datacenter-ipv4.txt` et `vpn-ipv4.txt` (X4BNet,
 * `output/datacenter/ipv4.txt` et `output/vpn/ipv4.txt`) et
 * `egress-ip-ranges.csv` (Apple). Rien n'est téléchargé ici : la source se
 * relit avant d'être embarquée, et ses empreintes sont dans le module (M9).
 */
import { createHash } from 'node:crypto';
import { readFileSync, writeFileSync } from 'node:fs';
import path from 'node:path';
import { pathToFileURL } from 'node:url';

export const TAILLE_MAX = 1024 * 1024;
export const CATEGORIE = { hebergement: 1, vpn: 2, relais: 3 };

/** Un CIDR IPv4 strict en `[début, fin]` ; lève sinon. */
export function lireCidr(cidr) {
  const m = /^(\d{1,3})\.(\d{1,3})\.(\d{1,3})\.(\d{1,3})\/(\d{1,2})$/.exec(cidr);
  const octets = m?.slice(1, 5) ?? [];
  const masque = Number(m?.[5]);
  if (!m || masque > 32 || octets.some((o) => Number(o) > 255 || (o.length > 1 && o.startsWith('0')))) {
    throw new Error(`CIDR IPv4 invalide : « ${cidr} »`);
  }
  const debut = octets.reduce((n, o) => n * 256 + Number(o), 0);
  const taille = 2 ** (32 - masque);
  if (debut % taille !== 0) throw new Error(`CIDR mal aligné : « ${cidr} »`);
  return [debut, debut + taille - 1];
}

const lignes = (texte) => texte.split(/\r?\n/).map((l) => l.trim()).filter(Boolean);

function fusionner(plages) {
  const tri = [...plages].sort((a, b) => a[0] - b[0]);
  const out = [];
  for (const [d, f] of tri) {
    const der = out.at(-1);
    if (der && d <= der[1] + 1) der[1] = Math.max(der[1], f);
    else out.push([d, f]);
  }
  return out;
}

/** Les plages de `a` moins celles de `b` (listes fusionnées). */
function soustraire(a, b) {
  const out = [];
  let j = 0;
  for (const [d0, f] of a) {
    let d = d0;
    while (j < b.length && b[j][1] < d) j++;
    for (let k = j; k < b.length && b[k][0] <= f; k++) {
      if (b[k][0] > d) out.push([d, b[k][0] - 1]);
      d = Math.max(d, b[k][1] + 1);
    }
    if (d <= f) out.push([d, f]);
  }
  return out;
}

/** Plages disjointes et triées, priorité `relais` > `vpn` > `hebergement`. */
export function construire({ datacenter, vpn, relais }) {
  const lire = (texte) => fusionner(lignes(texte).map(lireCidr));
  const h = lire(datacenter);
  const v = lire(vpn);
  // Le fichier d'Apple mêle IPv6 et IPv4, une plage par ligne, avec un lieu.
  const r = fusionner(lignes(relais).map((l) => l.split(',')[0]).filter((c) => !c.includes(':')).map(lireCidr));
  const connus = fusionner([...h, ...v]);
  // Du relais, seules les parties qui recoupent les autres listes servent.
  const rUtile = soustraire(r, soustraire(r, connus));
  const vNet = soustraire(v, rUtile);
  const hNet = soustraire(h, fusionner([...rUtile, ...v]));
  return [
    ...rUtile.map((p) => [...p, CATEGORIE.relais]),
    ...vNet.map((p) => [...p, CATEGORIE.vpn]),
    ...hNet.map((p) => [...p, CATEGORIE.hebergement]),
  ].sort((a, b) => a[0] - b[0]);
}

export function rendre(plages, sources, date) {
  const b64 = (vue) => Buffer.from(vue.buffer, vue.byteOffset, vue.byteLength).toString('base64');
  const contenu = `// Généré par scripts/reseaux/generer-table.mjs : ne pas éditer à la main.
// Licences et attributions : THIRD_PARTY_NOTICES.md.
export const GENEREE_LE = '${date}';
export const SOURCES: ReadonlyArray<{ url: string; sha256: string; lignes: number }> = ${JSON.stringify(sources, null, 2)};
export const DEBUTS_B64 = '${b64(Uint32Array.from(plages, (p) => p[0]))}';
export const FINS_B64 = '${b64(Uint32Array.from(plages, (p) => p[1]))}';
export const CATEGORIES_B64 = '${b64(Uint8Array.from(plages, (p) => p[2]))}';
`;
  if (Buffer.byteLength(contenu) > TAILLE_MAX) throw new Error(`Table trop lourde : ${Buffer.byteLength(contenu)} octets, ${TAILLE_MAX} au plus.`);
  return contenu;
}

export function decrireSource(url, texte) {
  return { url, sha256: createHash('sha256').update(texte).digest('hex'), lignes: lignes(texte).length };
}

function principal(dossier) {
  if (!dossier) throw new Error('Usage : node scripts/reseaux/generer-table.mjs <dossier des sources>');
  const lire = (nom) => readFileSync(path.join(dossier, nom), 'utf8');
  const [datacenter, vpn, relais] = ['datacenter-ipv4.txt', 'vpn-ipv4.txt', 'egress-ip-ranges.csv'].map(lire);
  const x4b = 'https://raw.githubusercontent.com/X4BNet/lists_vpn/main/output';
  const plages = construire({ datacenter, vpn, relais });
  const contenu = rendre(plages, [
    decrireSource(`${x4b}/datacenter/ipv4.txt`, datacenter),
    decrireSource(`${x4b}/vpn/ipv4.txt`, vpn),
    decrireSource('https://mask-api.icloud.com/egress-ip-ranges.csv', relais),
  ], new Date().toISOString().slice(0, 10));
  writeFileSync(new URL('../../src/lib/connexion/table-reseaux.generated.ts', import.meta.url), contenu);
  const compte = (c) => plages.filter((p) => p[2] === c).length;
  console.log(`${plages.length} plages : ${compte(1)} hébergement, ${compte(2)} VPN, ${compte(3)} relais ; ${Math.round(contenu.length / 1024)} Kio.`);
}

if (process.argv[1] && import.meta.url === pathToFileURL(process.argv[1]).href) principal(process.argv[2]);
