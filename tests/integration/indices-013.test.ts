// @vitest-environment node
/** Indices de connexion (spec 013, US1 et US2) sur un vrai PostgreSQL. */
import { vi, describe, it, expect, beforeEach, afterAll, afterEach } from 'vitest';

const etat = vi.hoisted(() => ({ moi: '', apres: [] as Array<() => unknown> }));
vi.mock('next-auth', () => ({ __esModule: true, default: vi.fn(), getServerSession: async () => ({ user: { id: etat.moi } }) }));
vi.mock('next/server', async (orig) => ({ ...(await orig<typeof import('next/server')>()), after: (f: () => unknown) => { etat.apres.push(f); } }));

import { readFileSync } from 'node:fs';
import path from 'node:path';
import * as db from '@/lib/db';
import { INDICES_CONNEXION_A_PARTIR_DU } from '@/lib/maj-politique';
import { observerConnexion, reevaluerPays } from '@/lib/connexion/indices';
import { BOITES_FRANCE, ZONES_FRONTIERE, enFrance } from '@/lib/connexion/territoires';
import { creerCompte, effacerPrefixe, prefixe } from './aides-hub';

const P = prefixe('indices-013');
const ORDINAIRE = '80.10.246.2';
let n = 0;
const compte = async (paysVille: string | null) => {
  const id = await creerCompte(P, { pseudo: `c${n++}` });
  await db.getDb().profile.update({ where: { userId: id }, data: { paysVille } });
  return id;
};
const depuis = (pays: string, ip = ORDINAIRE) => ({ 'x-vercel-ip-country': pays, 'x-forwarded-for': ip });
const signaux = (userId: string) =>
  db.getDb().profileSignal.findMany({ where: { userId }, orderBy: { cle: 'asc' }, select: { type: true, force: true, extrait: true, cle: true } });
const vus = async (id: string) => (await db.getDb().user.findUniqueOrThrow({ where: { id }, select: { paysConnexionVus: true } })).paysConnexionVus;
const signalPays = (c: string) => ({ type: 'pays_connexion', force: 'faible', extrait: c, cle: `pays_connexion:${c}` });

// Seule `Date` est simulée : les minuteurs du pilote PostgreSQL restent réels.
beforeEach(() => { vi.setSystemTime(INDICES_CONNEXION_A_PARTIR_DU); });
afterAll(() => effacerPrefixe(P));
afterEach(() => { vi.useRealTimers(); vi.restoreAllMocks(); });

describe('pays de connexion', () => {
  it('avant la date annoncée aux membres, rien n’est relevé', async () => {
    const id = await compte('FR');
    vi.setSystemTime(new Date(INDICES_CONNEXION_A_PARTIR_DU.getTime() - 1));
    await observerConnexion({ userId: id, headers: depuis('CI', '51.38.0.1') });
    expect(await signaux(id)).toEqual([]);
    expect(await vus(id)).toEqual([]);
  });
  it('un autre pays lève un indice, une fois par pays', async () => {
    const id = await compte('FR');
    for (const p of ['CI', 'CI', 'SN', 'CI']) await observerConnexion({ userId: id, headers: depuis(p) });
    expect(await signaux(id)).toEqual([signalPays('CI'), signalPays('SN')]);
    expect(await vus(id)).toEqual(['CI', 'SN']);
  });
  it('le même pays, l’outre-mer ou un pays inconnu ne lèvent rien', async () => {
    const id = await compte('FR');
    for (const p of ['FR', 'RE', 'XX']) await observerConnexion({ userId: id, headers: new Headers(depuis(p)) });
    expect(await signaux(id)).toEqual([]);
    expect(await vus(id)).toEqual(['FR']);
  });
  it('sans ville, le pays attend ; la ville saisie lève l’indice, et le changement ne l’efface pas', async () => {
    const id = await compte(null);
    await observerConnexion({ userId: id, headers: depuis('CI') });
    expect(await signaux(id)).toEqual([]);
    await db.getDb().profile.update({ where: { userId: id }, data: { paysVille: 'FR' } });
    await reevaluerPays(id);
    expect(await signaux(id)).toEqual([signalPays('CI')]);
    await db.getDb().profile.update({ where: { userId: id }, data: { paysVille: 'CI' } });
    await reevaluerPays(id);
    expect(await signaux(id)).toEqual([signalPays('CI')]);
  });
  it('sous course : un seul indice, huit pays au plus, sans doublon (M11)', async () => {
    const a = await compte('FR');
    await Promise.all(Array.from({ length: 6 }, () => observerConnexion({ userId: a, headers: depuis('CI') })));
    expect(await signaux(a)).toEqual([signalPays('CI')]);
    expect(await vus(a)).toEqual(['CI']);
    const b = await compte(null);
    const neuf = ['CI', 'SN', 'BJ', 'TG', 'ML', 'CM', 'MA', 'DZ', 'TN'];
    await Promise.all([...neuf, ...neuf].map((p) => observerConnexion({ userId: b, headers: depuis(p) })));
    const v = await vus(b);
    expect(v).toHaveLength(8);
    expect(new Set(v).size).toBe(8);
  });
});

describe('PUT /api/users/profile', () => {
  it('déduit le pays des coordonnées, rattrape l’indice, et ne renvoie jamais le pays (M1)', async () => {
    const id = await compte(null);
    await observerConnexion({ userId: id, headers: depuis('CI') });
    etat.moi = id;
    etat.apres.length = 0;
    const { GET, PUT } = await import('@/app/api/users/profile/route');
    const city = { label: 'Lyon', qualifier: '', country: "Côte d'Ivoire", lat: 45.76, lng: 4.84 };
    const res = await PUT(new Request('http://localhost/api/users/profile', { method: 'PUT', body: JSON.stringify({ city }) }) as never);
    expect(res.status).toBe(200);
    expect(await res.text()).not.toContain('paysVille');
    for (const f of etat.apres) await f();
    expect(await signaux(id)).toEqual([signalPays('CI')]);
    const lu = await GET();
    expect(lu.status).toBe(200);
    expect(await lu.text()).not.toMatch(/paysVille|paysConnexionVus/);
  });
});

describe('nature du réseau', () => {
  it('un hébergeur lève un indice sans garder l’adresse ; relais et réseau ordinaire, rien', async () => {
    const id = await compte('FR');
    for (const ip of ['172.224.226.1', ORDINAIRE, '2001:41d0::1']) await observerConnexion({ userId: id, headers: depuis('FR', ip) });
    expect(await signaux(id)).toEqual([]);
    await observerConnexion({ userId: id, headers: depuis('FR', '51.38.0.1') });
    expect(await signaux(id)).toEqual([{ type: 'reseau_masque', force: 'faible', extrait: 'hebergement', cle: 'reseau_masque:hebergement' }]);
    const tout = JSON.stringify([await db.getDb().user.findUnique({ where: { id }, include: { profile: true, profileSignals: true } })]);
    expect(tout).not.toContain('51.38');
  });
  it('une panne ne remonte pas et ne journalise ni adresse, ni pays, ni compte (M6)', async () => {
    const id = await compte('FR');
    const sorties: unknown[] = [];
    for (const m of ['log', 'info', 'warn', 'error'] as const) vi.spyOn(console, m).mockImplementation((...a) => { sorties.push(a); });
    vi.spyOn(db, 'getDb').mockImplementation(() => { throw new Error(`échec pour ${id} 51.38.0.1 CI`); });
    await expect(observerConnexion({ userId: id, headers: depuis('CI', '51.38.0.1') })).resolves.toBeUndefined();
    await expect(reevaluerPays(id)).resolves.toBeUndefined();
    expect(sorties).toHaveLength(2);
    const texte = JSON.stringify(sorties);
    for (const secret of [id, '51.38', 'CI']) expect(texte).not.toContain(secret);
  });
});

describe('remplissage de la migration', () => {
  const sql = readFileSync(path.resolve(__dirname, '../../prisma/migrations/20261223150000_indices_connexion/migration.sql'), 'utf8');
  const condition = sql.slice(sql.indexOf('WHERE') + 5, sql.lastIndexOf(';'));
  const points: Array<[number, number]> = [[0, 0], [50.85, 4.35], [46.2, 6.14], [5.35, -4.02]];
  for (const z of [...BOITES_FRANCE, ...ZONES_FRONTIERE]) {
    const e = 0.01;
    points.push([(z.sud + z.nord) / 2, (z.ouest + z.est) / 2]);
    for (const la of [z.sud, z.nord]) for (const ln of [z.ouest, z.est]) for (const s of [-e, e]) points.push([la + s, ln + s]);
  }
  it('donne le même résultat que territoires.ts, dedans comme dehors', async () => {
    const valeurs = points.map(([la, ln]) => `(${la}::float8, ${ln}::float8)`).join(',');
    const lignes = await db.getDb().$queryRawUnsafe<Array<{ la: number; ln: number; fr: boolean }>>(
      `SELECT last_known_lat AS la, last_known_lng AS ln, (${condition}\n) AS fr FROM (VALUES ${valeurs}) AS p(last_known_lat, last_known_lng)`);
    expect(lignes).toHaveLength(points.length);
    expect(lignes.filter((l) => l.fr !== enFrance(l.la, l.ln))).toEqual([]);
    expect(lignes.some((l) => l.fr) && lignes.some((l) => !l.fr)).toBe(true);
  });
});
