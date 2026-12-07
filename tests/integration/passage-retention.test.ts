// @vitest-environment node
/**
 * Rétention du Passage sur un vrai PostgreSQL (spec 014, US6, FR-024,
 * securite.md P23, T066).
 *
 * Ce qui se prouve ici, et qu'une base simulée ne verrait pas : les cascades
 * réelles des clés étrangères (une rencontre purgée emporte ses pouces ; un
 * compte supprimé emporte avatar, rencontres, mots, pouces et écarts), et le
 * fait que la copie d'un signalement ne dépend d'aucune ligne du Passage.
 *
 * Seules les deux règles du Passage sont exécutées (`purgerRegle`) : la purge
 * complète toucherait les données des autres fichiers d'intégration, qui
 * tournent en parallèle sur la même base. Comptes factices `.test`.
 */
import { vi, describe, it, expect, afterAll } from 'vitest';

vi.mock('@/lib/r2', () => ({ __esModule: true, deletePhoto: async () => {}, isR2Configured: () => false }));

import { getDb } from '@/lib/db';
import { purgerRegle } from '@/lib/retention/purge';
import { effacerCompte } from '@/lib/suppression-compte';
import { creerCompte, effacerPrefixe, prefixe } from './aides-hub';

const P = prefixe('retention-passage');
const JOUR = 86_400_000;
const ilYa = (jours: number) => new Date(Date.now() - jours * JOUR);

let n = 0;
const compte = () => creerCompte(P, { pseudo: `m${++n}` });

async function rencontre(a: string, b: string, dernierMessageAt: Date | null, createdAt?: Date) {
  const [userA, userB] = a < b ? [a, b] : [b, a];
  return (await getDb().passageRencontre.create({
    data: { userA, userB, dernierMessageAt, nbMessages: 6, aEcritA: true, aEcritB: true, ...(createdAt ? { createdAt } : {}) },
    select: { id: true },
  })).id;
}

const mot = async (rencontreId: string, auteurId: string, createdAt: Date, texte = 'Bonjour') =>
  (await getDb().passageMessage.create({ data: { rencontreId, auteurId, texte, createdAt }, select: { id: true } })).id;

const pouce = (rencontreId: string, donneurId: string, receveurId: string) =>
  getDb().passagePouce.create({ data: { rencontreId, donneurId, receveurId, cooptation: false }, select: { id: true } });

afterAll(async () => {
  await effacerPrefixe(P);
});

describe('messagesPassage : 30 jours', () => {
  it('un mot de 31 jours part, un mot de 29 jours reste ; la rencontre reste', async () => {
    const [a, b] = [await compte(), await compte()];
    const r = await rencontre(a, b, ilYa(29));
    const vieux = await mot(r, a, ilYa(31));
    const recent = await mot(r, b, ilYa(29));

    expect(await purgerRegle('messagesPassage')).toBeGreaterThanOrEqual(1);

    const restants = await getDb().passageMessage.findMany({ where: { rencontreId: r }, select: { id: true } });
    expect(restants.map((m) => m.id)).toEqual([recent]);
    expect(restants.map((m) => m.id)).not.toContain(vieux);
    expect(await getDb().passageRencontre.count({ where: { id: r } })).toBe(1);
  });
});

describe('rencontresPassage : 365 jours depuis le dernier mot', () => {
  it('une rencontre muette depuis 366 jours part avec ses pouces ; une de 364 jours reste avec les siens', async () => {
    const [a, b, c] = [await compte(), await compte(), await compte()];
    const vieille = await rencontre(a, b, ilYa(366), ilYa(400));
    const recente = await rencontre(a, c, ilYa(364), ilYa(400));
    await pouce(vieille, a, b);
    await pouce(recente, a, c);

    expect(await purgerRegle('rencontresPassage')).toBeGreaterThanOrEqual(1);

    expect(await getDb().passageRencontre.count({ where: { id: vieille } })).toBe(0);
    expect(await getDb().passagePouce.count({ where: { rencontreId: vieille } })).toBe(0);
    expect(await getDb().passageRencontre.count({ where: { id: recente } })).toBe(1);
    expect(await getDb().passagePouce.count({ where: { rencontreId: recente } })).toBe(1);
  });

  it('une rencontre restée sans aucun mot compte depuis sa création', async () => {
    const [a, b, c] = [await compte(), await compte(), await compte()];
    const ancienne = await rencontre(a, b, null, ilYa(366));
    const jeune = await rencontre(a, c, null, ilYa(10));

    await purgerRegle('rencontresPassage');

    expect(await getDb().passageRencontre.count({ where: { id: ancienne } })).toBe(0);
    expect(await getDb().passageRencontre.count({ where: { id: jeune } })).toBe(1);
  });
});

describe('la copie d’un signalement survit à la purge du Passage', () => {
  it('rencontre et mots purgés, le signalement garde sa copie intacte', async () => {
    const [a, b] = [await compte(), await compte()];
    const r = await rencontre(a, b, ilYa(366));
    await mot(r, b, ilYa(366), 'Envoie-moi ton numéro');
    const copie = [{ deMoi: false, texte: 'Envoie-moi ton numéro', createdAt: ilYa(366).toISOString() }];
    const report = await getDb().report.create({
      data: { reporterId: a, reportedId: b, reason: 'harassment', description: '', status: 'pending', passageSnapshot: copie },
      select: { id: true },
    });

    await purgerRegle('messagesPassage');
    await purgerRegle('rencontresPassage');

    expect(await getDb().passageRencontre.count({ where: { id: r } })).toBe(0);
    const relu = await getDb().report.findUnique({ where: { id: report.id }, select: { passageSnapshot: true } });
    expect(relu?.passageSnapshot).toEqual(copie);
  });
});

describe('la suppression d’un compte emporte tout son Passage', () => {
  it('avatar, rencontres, mots, pouces et écarts, dans les deux sens ; le tiers garde les siens', async () => {
    const [part, reste, tiers] = [await compte(), await compte(), await compte()];
    const db = getDb();
    await db.avatar.create({ data: { userId: part, config: { v: 2 }, version: 2 } });
    const r = await rencontre(part, reste, new Date());
    await mot(r, part, new Date());
    await mot(r, reste, new Date());
    await pouce(r, reste, part);
    await pouce(r, part, reste);
    await db.passageEcart.create({ data: { auteurId: part, cibleId: tiers } });
    await db.passageEcart.create({ data: { auteurId: tiers, cibleId: part } });
    const autre = await rencontre(reste, tiers, new Date());
    await mot(autre, tiers, new Date());

    await effacerCompte(part);

    expect(await db.avatar.count({ where: { userId: part } })).toBe(0);
    expect(await db.passageRencontre.count({ where: { OR: [{ userA: part }, { userB: part }] } })).toBe(0);
    expect(await db.passageMessage.count({ where: { rencontreId: r } })).toBe(0);
    expect(await db.passagePouce.count({ where: { OR: [{ donneurId: part }, { receveurId: part }] } })).toBe(0);
    expect(await db.passageEcart.count({ where: { OR: [{ auteurId: part }, { cibleId: part }] } })).toBe(0);
    // Témoin : la rencontre entre les deux autres n'est pas touchée.
    expect(await db.passageRencontre.count({ where: { id: autre } })).toBe(1);
    expect(await db.passageMessage.count({ where: { rencontreId: autre } })).toBe(1);
  });
});
