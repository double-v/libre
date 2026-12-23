// @vitest-environment node
/**
 * L'accueil automatique (spec 014, FR-032 bis) sur un vrai PostgreSQL : les
 * conditions sont en SQL, une base simulée ne prouverait rien. Chaque compte
 * écarté ne diffère du compte accueilli que par **une** condition, pour que
 * retirer n'importe laquelle fasse échouer son cas.
 */
import { vi, describe, it, expect, beforeEach, afterAll } from 'vitest';

const envois: Array<{ userId: string; payload: unknown }> = [];
const etat = vi.hoisted(() => ({ actif: true }));
vi.mock('@/lib/push/server', async () => ({
  ...(await vi.importActual<typeof import('@/lib/push/server')>('@/lib/push/server')),
  sendPushToUser: async (userId: string, payload: unknown) => {
    envois.push({ userId, payload });
  },
}));
vi.mock('@/lib/features-server', () => ({ __esModule: true, featureActive: async () => etat.actif }));

import { getDb } from '@/lib/db';
import { accueillirEnAttente, assurerAccueilAuto, _resetProchainPassage, INTERVALLE_MS } from '@/lib/passage/accueil-auto';
import { creerCompte, effacerPrefixe, prefixe, type CompteFactice } from './aides-hub';

const P = prefixe('accueil-auto');
const HEURE = 3_600_000;
const ilYA = (heures: number) => new Date(Date.now() - heures * HEURE);
let n = 0;

async function candidat(o: Partial<CompteFactice> = {}, avatar = true): Promise<string> {
  const id = await creerCompte(P, { pseudo: `c${n++}`, accueilAt: null, createdAt: ilYA(100), emailVerified: ilYA(49), ...o });
  if (avatar) await getDb().avatar.create({ data: { userId: id, config: {} } });
  return id;
}
const signal = (userId: string, createdAt = new Date()) =>
  getDb().profileSignal.create({ data: { userId, type: 'profil_express', force: 'faible', cle: `${P}-${n++}`, createdAt } });
const compte = (id: string) => getDb().user.findUniqueOrThrow({ where: { id }, select: { accueilAt: true, accueilPar: true } });
const journal = (id: string) => getDb().moderationLog.findMany({ where: { targetUserId: id, action: 'ACCUEIL' }, select: { adminId: true } });

beforeEach(async () => {
  await effacerPrefixe(P);
  envois.length = 0;
  etat.actif = true;
  _resetProchainPassage();
});
afterAll(() => effacerPrefixe(P));

describe('accueil automatique', () => {
  it('accueille un compte sans rien à examiner, le journalise sans auteur et le prévient', async () => {
    const id = await candidat();
    await accueillirEnAttente();
    const c = await compte(id);
    expect(Math.abs(c.accueilAt!.getTime() - Date.now())).toBeLessThan(60_000);
    expect(c.accueilPar).toBeNull();
    expect(await journal(id)).toEqual([{ adminId: null }]);
    expect(envois.filter((e) => e.userId === id)).toHaveLength(1);
  });

  const ecartes: Array<[string, () => Promise<string>]> = [
    ['un e-mail non confirmé', () => candidat({ emailVerified: null })],
    ['un e-mail confirmé depuis 47 heures seulement', () => candidat({ emailVerified: ilYA(47) })],
    ['un compte sans avatar', () => candidat({}, false)],
    ['un compte banni', () => candidat({ isBanned: true })],
    ['un compte en retrait', () => candidat({ retraitAt: new Date() })],
    ['une invitation au selfie sans suite', () => candidat({ verifInviteeAt: new Date() })],
    ...(['pending', 'rejected'] as const).map((status): [string, () => Promise<string>] => [`un selfie ${status}`, async () => {
      const id = await candidat();
      await getDb().verificationRequest.create({ data: { userId: id, selfieUrl: 'x', status } });
      return id;
    }]),
    ['un avertissement déjà donné', async () => {
      const id = await candidat();
      await getDb().moderationLog.create({ data: { adminId: null, targetUserId: id, action: 'WARNING' } });
      return id;
    }],
    ['un pays étranger sans ville à comparer', async () => {
      const id = await candidat();
      await getDb().user.update({ where: { id }, data: { paysConnexionVus: ['FR', 'CI'] } });
      return id;
    }],
    ['un seul signal faible', async () => { const id = await candidat(); await signal(id); return id; }],
    ['un signal postérieur à la décision du modérateur', async () => {
      const id = await candidat();
      await getDb().profileReview.create({ data: { userId: id, decision: 'rien', decidedAt: ilYA(2) } });
      await signal(id, ilYA(1));
      return id;
    }],
    ['un signalement en attente', async () => {
      const id = await candidat();
      const auteur = await creerCompte(P, { pseudo: `s${n++}` });
      await getDb().report.create({ data: { reporterId: auteur, reportedId: id, reason: 'scam' } });
      return id;
    }],
    ['une exclusion en cours', async () => {
      const id = await candidat();
      await getDb().user.update({ where: { id }, data: { squareBannedUntil: new Date(Date.now() + HEURE) } });
      return id;
    }],
    ['un pseudo à rechoisir', async () => {
      const id = await candidat();
      await getDb().user.update({ where: { id }, data: { mustRenameDisplayName: true } });
      return id;
    }],
  ];
  it.each(ecartes)('laisse à l’équipe : %s', async (_nom, creer) => {
    const id = await creer();
    await accueillirEnAttente();
    expect((await compte(id)).accueilAt).toBeNull();
    expect(await journal(id)).toEqual([]);
    expect(envois.filter((e) => e.userId === id)).toEqual([]);
  });

  it('un signal déjà tranché ou un selfie validé ne retient plus', async () => {
    const tranche = await candidat();
    await signal(tranche, ilYA(3));
    await getDb().profileReview.create({ data: { userId: tranche, decision: 'rien', decidedAt: ilYA(2) } });
    const verifie = await candidat({ verifInviteeAt: ilYA(5), isVerified: true });
    await getDb().verificationRequest.createMany({ data: ['rejected', 'approved'].map((status) => ({ userId: verifie, selfieUrl: 'x', status })) });
    await getDb().user.update({ where: { id: verifie }, data: { paysConnexionVus: ['BE'], profile: { update: { paysVille: 'BE' } } } });
    await accueillirEnAttente();
    expect((await compte(tranche)).accueilAt).not.toBeNull();
    expect((await compte(verifie)).accueilAt).not.toBeNull();
  });

  it('deux passages simultanés n’accueillent et ne préviennent qu’une fois', async () => {
    const id = await candidat();
    await Promise.all([accueillirEnAttente(), accueillirEnAttente(), accueillirEnAttente()]);
    expect(await journal(id)).toHaveLength(1);
    expect(envois.filter((e) => e.userId === id)).toHaveLength(1);
  });

  it('fait naître le match différé et prévient l’autre membre', async () => {
    const id = await candidat();
    const autre = await creerCompte(P, { pseudo: 'autre' });
    await getDb().like.createMany({ data: [{ likerId: id, likedId: autre }, { likerId: autre, likedId: id }] });
    await accueillirEnAttente();
    expect(await getDb().match.count({ where: { OR: [{ userA: id, userB: autre }, { userA: autre, userB: id }] } })).toBe(1);
    expect(envois.filter((e) => e.userId === autre)).toHaveLength(1);
  });

  it('coupé, ne fait rien ; allumé, agit dès la visite suivante, puis se tait pendant l’intervalle', async () => {
    const a = await candidat();
    const t0 = Date.now();
    etat.actif = false;
    await assurerAccueilAuto(t0);
    expect((await compte(a)).accueilAt).toBeNull();
    etat.actif = true;
    await assurerAccueilAuto(t0 + 1);
    expect((await compte(a)).accueilAt).not.toBeNull();
    const b = await candidat();
    await assurerAccueilAuto(t0 + INTERVALLE_MS);
    expect((await compte(b)).accueilAt).toBeNull();
    await assurerAccueilAuto(t0 + 1 + INTERVALLE_MS);
    expect((await compte(b)).accueilAt).not.toBeNull();
  });
});
