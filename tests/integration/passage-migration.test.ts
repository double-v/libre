// @vitest-environment node
/**
 * Migration du Passage (spec 014, T006) sur un vrai PostgreSQL.
 *
 * Ce qu'une base factice ne prouve pas : la règle des 30 jours appliquée par
 * le SQL lui-même, son idempotence, la contrainte CHECK de la paire ordonnée
 * et la réécriture de l'interrupteur `square` en `passage`. Les instructions
 * sont lues dans le fichier de migration, pas recopiées : c'est bien ce SQL-là
 * qui tournera sur la base partagée.
 *
 * Les `UPDATE` globaux sont joués dans une transaction annulée à la fin :
 * Vitest joue les fichiers en parallèle sur la même base, et les autres
 * suites ne doivent pas voir leurs comptes ou le singleton changer sous eux.
 */
import { describe, it, expect, beforeAll, afterAll } from 'vitest';
import { readFileSync } from 'fs';
import path from 'path';
import { getDb } from '@/lib/db';

const SQL = readFileSync(
  path.resolve(__dirname, '../../prisma/migrations/20261204120000_le_passage/migration.sql'),
  'utf8',
);

/** Les `UPDATE` de la migration, commentaires retirés, dans l'ordre du fichier. */
const UPDATES = SQL.split('\n')
  .filter((l) => !l.trim().startsWith('--'))
  .join('\n')
  .split(';')
  .map((s) => s.trim())
  .filter((s) => s.startsWith('UPDATE'));
const UPDATE_ACCUEIL = UPDATES.find((s) => s.includes('"users"'))!;
const UPDATES_FEATURES = UPDATES.filter((s) => s.includes('"site_config"'));

class Annuler extends Error {}

const JOUR = 24 * 60 * 60 * 1000;
const EMAILS = ['passage-mig-40j@exemple.test', 'passage-mig-10j@exemple.test', 'passage-mig-deja@exemple.test'];

async function nettoyer() {
  await getDb().user.deleteMany({ where: { email: { in: EMAILS } } });
}

async function creer(email: string, ageJours: number, accueilAt: Date | null = null) {
  return getDb().user.create({
    data: {
      email,
      normalizedEmail: email,
      displayName: 'Factice',
      createdAt: new Date(Date.now() - ageJours * JOUR),
      accueilAt,
    },
    select: { id: true },
  });
}

beforeAll(nettoyer);
afterAll(nettoyer);

describe('migration le_passage', () => {
  it('trouve les instructions à tester dans le fichier', () => {
    expect(UPDATE_ACCUEIL).toMatch(/interval '30 days'/);
    expect(UPDATE_ACCUEIL).toMatch(/"accueil_at" IS NULL/);
    expect(UPDATES_FEATURES).toHaveLength(2);
  });

  it('accueille un compte de 40 jours, laisse candidat un compte de 10 jours, et se rejoue sans rien changer', async () => {
    const vieux = await creer(EMAILS[0], 40);
    const jeune = await creer(EMAILS[1], 10);
    const date = new Date('2026-01-02T03:04:05.000Z');
    const deja = await creer(EMAILS[2], 400, date);

    await expect(
      getDb().$transaction(async (tx) => {
        await tx.$executeRawUnsafe(UPDATE_ACCUEIL);
        const lire = (id: string) => tx.user.findUniqueOrThrow({ where: { id }, select: { accueilAt: true, accueilPar: true } });

        const v1 = await lire(vieux.id);
        expect(v1.accueilAt).not.toBeNull();
        expect(v1.accueilPar).toBeNull();
        expect((await lire(jeune.id)).accueilAt).toBeNull();
        // Un accueil déjà posé n'est jamais réécrit.
        expect((await lire(deja.id)).accueilAt?.toISOString()).toBe(date.toISOString());

        // Rejouer : aucune ligne touchée, rien ne bouge.
        const touchees = await tx.$executeRawUnsafe(UPDATE_ACCUEIL);
        expect(touchees).toBe(0);
        expect((await lire(vieux.id)).accueilAt?.toISOString()).toBe(v1.accueilAt?.toISOString());
        expect((await lire(jeune.id)).accueilAt).toBeNull();
        throw new Annuler();
      }),
    ).rejects.toBeInstanceOf(Annuler);
  });

  it('un compte créé sans accueil naît candidat', async () => {
    const u = await getDb().user.findUniqueOrThrow({ where: { email: EMAILS[1] }, select: { accueilAt: true } });
    expect(u.accueilAt).toBeNull();
  });

  it('refuse une rencontre dont la paire n’est pas ordonnée, et son doublon inversé', async () => {
    const ids = (await getDb().user.findMany({ where: { email: { in: EMAILS.slice(0, 2) } }, select: { id: true } }))
      .map((u) => u.id)
      .sort();
    const [petit, grand] = ids;
    await expect(getDb().passageRencontre.create({ data: { userA: grand, userB: petit } })).rejects.toThrow();
    const ok = await getDb().passageRencontre.create({ data: { userA: petit, userB: grand } });
    await expect(getDb().passageRencontre.create({ data: { userA: petit, userB: grand } })).rejects.toThrow();
    await getDb().passageRencontre.delete({ where: { id: ok.id } });
  });

  it('l’interrupteur `square` coupé devient `passage` coupé, le reste intact', async () => {
    await expect(
      getDb().$transaction(async (tx) => {
        await tx.siteConfig.upsert({
          where: { id: 'singleton' },
          update: { featuresDisabled: ['checkin', 'square'], featuresEnabled: ['journal_comments'] },
          create: { id: 'singleton', featuresDisabled: ['checkin', 'square'], featuresEnabled: ['journal_comments'] },
        });
        for (const s of UPDATES_FEATURES) await tx.$executeRawUnsafe(s);
        const c = await tx.siteConfig.findUniqueOrThrow({ where: { id: 'singleton' }, select: { featuresDisabled: true, featuresEnabled: true } });
        expect(c.featuresDisabled).toEqual(['checkin', 'passage']);
        expect(c.featuresEnabled).toEqual(['journal_comments']);
        throw new Annuler();
      }),
    ).rejects.toBeInstanceOf(Annuler);
  });

  it('les réglages du pouce ont leurs défauts (5 et 3) dans des colonnes camelCase', async () => {
    const cols = await getDb().$queryRaw<Array<{ column_name: string; column_default: string }>>`
      SELECT column_name, column_default FROM information_schema.columns
      WHERE table_name = 'site_config' AND column_name IN ('passageSeuilPouce', 'passageQuotaCooptation')
      ORDER BY column_name`;
    expect(cols).toEqual([
      { column_name: 'passageQuotaCooptation', column_default: '3' },
      { column_name: 'passageSeuilPouce', column_default: '5' },
    ]);
  });
});
