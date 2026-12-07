/**
 * La file des candidats du hub Membres sur un vrai PostgreSQL (spec 014, US3,
 * T042 ; FR-032, FR-034).
 *
 * Le filtre `candidats` ne liste que les comptes à `accueil_at` nul, à e-mail
 * confirmé, ni bannis ni en retrait. Chaque ligne porte des **agrégats** du
 * Passage, comptés en SQL : rencontres, mots écrits, pouces reçus répartis.
 * Jamais un texte de message ni l'identité d'un donneur : le jeu y sème des
 * sentinelles et vérifie qu'aucune ne sort. Les attendus sont écrits à la
 * main. Les simulacres (session, R2, push, `after()`) sont posés par
 * `hub-membres.test.ts`, qui importe ce fichier.
 */
import { describe, it, expect, beforeAll, beforeEach, afterAll } from 'vitest';
import { NextRequest } from 'next/server';
import { getDb } from '@/lib/db';
import { compterCas } from '@/lib/moderation/membres';
import type { Compteurs } from '@/lib/moderation/cas';
import { creerCompte, effacerPrefixe, prefixe, session } from '../aides-hub';

const P = prefixe('candidats');
const ids: Record<string, string> = {};
let admin: string;
let avant: Compteurs;
const t = (iso: string) => new Date(iso);

async function appeler(query: Record<string, string>) {
  const { GET } = await import('@/app/api/admin/membres/route');
  const res = await GET(new NextRequest(`http://localhost/api/admin/membres?${new URLSearchParams(query)}`));
  return { status: res.status, corps: await res.json() };
}

async function fiche(id: string) {
  const { GET } = await import('@/app/api/admin/membres/[id]/route');
  const res = await GET(new NextRequest(`http://localhost/api/admin/membres/${id}`), { params: Promise.resolve({ id }) });
  return { status: res.status, corps: await res.json() };
}

/** Une rencontre du Passage : la paire est rangée (`user_a < user_b`, contrainte en base). */
async function rencontre(x: string, y: string): Promise<string> {
  const [a, b] = x < y ? [x, y] : [y, x];
  const r = await getDb().passageRencontre.create({ data: { userA: a, userB: b, nbMessages: 0 }, select: { id: true } });
  return r.id;
}

async function mots(rencontreId: string, auteurId: string, n: number) {
  for (let i = 0; i < n; i++) {
    await getDb().passageMessage.create({ data: { rencontreId, auteurId, texte: `TEXTE-SENTINELLE-${i}` } });
  }
}

async function pouce(rencontreId: string, donneurId: string, receveurId: string, cooptation: boolean, motif: string | null = null) {
  await getDb().passagePouce.create({ data: { rencontreId, donneurId, receveurId, cooptation, motif } });
}

describe('file des candidats (T042)', () => {
  beforeAll(async () => {
    avant = await compterCas();
    const db = getDb();
    admin = await creerCompte(P, { pseudo: 'zz-admin', role: 'ADMIN' });
    const c = async (pseudo: string, o: Omit<Parameters<typeof creerCompte>[1], 'pseudo'> = {}) => {
      ids[pseudo] = await creerCompte(P, { ...o, pseudo });
      return ids[pseudo];
    };
    // Promeneurs accueillis, donneurs de pouces.
    const d1 = await c('D1-donneur-verifie', { isVerified: true, createdAt: t('2026-06-01T00:00:00Z') });
    const d2 = await c('D2-donneur', { createdAt: t('2026-06-02T00:00:00Z') });
    const auteur = await c('D3-auteur-signalement', { createdAt: t('2026-06-03T00:00:00Z') });

    const ca = await c('Ca-candidat-ancien', { accueilAt: null, createdAt: t('2026-11-20T00:00:00Z') });
    const cb = await c('Cb-candidat-recent', { accueilAt: null, createdAt: t('2026-11-28T00:00:00Z') });
    const cc = await c('Cc-candidat-signale', { accueilAt: null, createdAt: t('2026-11-29T00:00:00Z') });
    await db.report.create({ data: { reporterId: auteur, reportedId: cc, reason: 'scam', createdAt: t('2026-12-01T00:00:00Z') } });
    const ch = await c('Ch-candidat-douteux', { accueilAt: null, createdAt: t('2026-11-25T00:00:00Z') });
    await db.profileSignal.create({ data: { userId: ch, type: 'lexique_arnaque', force: 'fort', cle: `${P}-ch`, createdAt: t('2026-11-26T00:00:00Z') } });

    // Hors de la file : jamais confirmé, banni, en retrait, déjà accueilli.
    await c('Cd-nonconf', { accueilAt: null, emailVerified: null, createdAt: t('2026-11-21T00:00:00Z') });
    await c('Ce-banni', { accueilAt: null, isBanned: true, createdAt: t('2026-11-22T00:00:00Z') });
    await c('Cf-retrait', { accueilAt: null, retraitAt: t('2026-11-30T00:00:00Z'), createdAt: t('2026-11-23T00:00:00Z') });
    await c('Cg-accueilli', { accueilAt: t('2026-12-01T00:00:00Z'), createdAt: t('2026-11-24T00:00:00Z') });

    // Ca : trois rencontres, quatre mots écrits, trois pouces reçus et un donné.
    const r1 = await rencontre(ca, d1);
    const r2 = await rencontre(ca, d2);
    const r3 = await rencontre(ca, cb);
    await mots(r1, ca, 2);
    await mots(r1, d1, 3);
    await mots(r2, ca, 1);
    await mots(r3, ca, 1);
    await mots(r3, cb, 1);
    await pouce(r1, d1, ca, true);
    await pouce(r2, d2, ca, false, 'quota');
    await pouce(r3, cb, ca, false, 'donneur_non_eligible');
    await pouce(r1, ca, d1, false, 'receveur_accueilli');
  });
  beforeEach(() => {
    session.id = admin;
  });
  afterAll(async () => {
    session.id = null;
    await effacerPrefixe(P);
  });

  it('ne liste que les candidats confirmés, ni bannis ni en retrait, par urgence', async () => {
    const { status, corps } = await appeler({ filtre: 'candidats', q: P });
    expect(status).toBe(200);
    // Cc est signalé : il passe devant. Puis les candidats, le plus ancien
    // d'abord (Ch daté de son inscription, avant son signal).
    expect(corps.membres.map((m: { pseudo: string }) => m.pseudo)).toEqual([
      'Cc-candidat-signale', 'Ca-candidat-ancien', 'Ch-candidat-douteux', 'Cb-candidat-recent',
    ]);
  });

  it('chaque ligne porte l’ancienneté, les rencontres, les mots, les pouces répartis et la fiabilité', async () => {
    const { corps } = await appeler({ filtre: 'candidats', q: P });
    const par = Object.fromEntries(corps.membres.map((m: Record<string, unknown>) => [m.pseudo, m]));
    expect(par['Ca-candidat-ancien']).toMatchObject({
      inscritAt: '2026-11-20T00:00:00.000Z',
      rencontres: 3,
      motsEcrits: 4,
      pouces: { cooptation: 1, verifies: 1, autres: 2 },
      fiabilite: 'fiable',
    });
    expect(par['Cb-candidat-recent']).toMatchObject({ rencontres: 1, motsEcrits: 1, pouces: { cooptation: 0, verifies: 0, autres: 0 } });
    expect(par['Cc-candidat-signale']).toMatchObject({ rencontres: 0, motsEcrits: 0, pouces: { cooptation: 0, verifies: 0, autres: 0 } });
    expect(par['Ch-candidat-douteux']).toMatchObject({ fiabilite: 'douteux', rencontres: 0 });
    for (const m of corps.membres) {
      expect(Object.keys(m).sort()).toEqual(['avatar', 'cas', 'fiabilite', 'id', 'inscritAt', 'motsEcrits', 'pouces', 'pseudo', 'rencontres', 'statut', 'verifie', 'vuLe']);
      expect(m.cas.map((c: { type: string }) => c.type)).toContain('candidat');
    }
  });

  it('FR-034 : ni texte de mot, ni donneur, ni adresse dans la réponse', async () => {
    const { corps } = await appeler({ filtre: 'candidats', q: P });
    const json = JSON.stringify(corps);
    expect(json).not.toContain('SENTINELLE');
    expect(json).not.toContain('@exemple.test');
    for (const donneur of ['D1-donneur-verifie', 'D2-donneur']) {
      expect(json).not.toContain(donneur);
      expect(json).not.toContain(ids[donneur]);
    }
  });

  it('« À traiter » montre les candidats, après les signalements', async () => {
    const { corps } = await appeler({ filtre: 'atraiter', q: P });
    expect(corps.membres.map((m: { pseudo: string }) => m.pseudo)).toEqual([
      'Cc-candidat-signale', 'Ca-candidat-ancien', 'Ch-candidat-douteux', 'Cb-candidat-recent',
    ]);
    const cc = corps.membres[0];
    expect(cc.cas.map((c: { type: string; gravite: string }) => [c.type, c.gravite])).toEqual([['report', 'bad'], ['candidat', 'info']]);
    // Hors du filtre candidats, la ligne reste légère : pas d'agrégat du Passage.
    expect(corps.membres[1].rencontres).toBeUndefined();
  });

  it('compteur : chaque candidat compte une fois, dans « Candidats » et dans « À traiter »', async () => {
    const apres = await compterCas();
    // D'autres fichiers créent des candidats en parallèle : au moins les quatre du jeu.
    expect(apres.candidats - avant.candidats).toBeGreaterThanOrEqual(4);
    expect(apres.atraiter).toBe(apres.verif + apres.report + apres.photo + apres.reponse + apres.indice + apres.candidats);
  });

  it('la fiche porte un bloc Passage : rencontres, mots, pouces reçus et donnés, sociabilité dérivée', async () => {
    const { status, corps } = await fiche(ids['Ca-candidat-ancien']);
    expect(status).toBe(200);
    expect(corps.passage).toEqual({
      rencontres: 3,
      motsEcrits: 4,
      poucesRecus: { cooptation: 1, verifies: 1, autres: 2 },
      poucesDonnes: 1,
      ecartsRecus: 0,
      sociabilite: 'chaleureux',
      signaux: [],
    });
    expect(corps.membre.accueilAt).toBeNull();
    expect(corps.cas.map((c: { type: string }) => c.type)).toEqual(['candidat']);
    const json = JSON.stringify(corps);
    expect(json).not.toContain('SENTINELLE');
    expect(json).not.toContain(ids['D1-donneur-verifie']);
  });

  it('accueilli, le candidat quitte la file, et sa fiche le dit', async () => {
    const { accueillir } = await import('@/lib/moderation/gestes');
    expect(await accueillir(admin, ids['Cb-candidat-recent'])).toEqual({ matchesAvec: [] });
    const { corps } = await appeler({ filtre: 'candidats', q: P });
    expect(corps.membres.map((m: { pseudo: string }) => m.pseudo)).not.toContain('Cb-candidat-recent');
    const f = await fiche(ids['Cb-candidat-recent']);
    expect(f.corps.membre.accueilAt).not.toBeNull();
    expect(f.corps.cas).toEqual([]);
    expect(f.corps.historique.map((h: { action: string; libelle: string }) => [h.action, h.libelle])).toContainEqual(['ACCUEIL', 'Accueil : tout Libre lui est ouvert']);
  });
});
