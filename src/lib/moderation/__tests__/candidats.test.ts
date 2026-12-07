/**
 * Le candidat dans le hub Membres (spec 014, US3, T042 ; FR-032).
 *
 * Choix : un candidat est un **cas** de gravité « info », pas un simple
 * filtre de statut. Il attend une décision humaine, donc il compte dans
 * « À traiter » et dans la pastille du bureau ; mais il passe après les
 * signalements et les selfies, pour ne jamais les noyer. Les agrégats SQL
 * (rencontres, mots, pouces) sont prouvés sur PostgreSQL dans
 * `tests/integration/hub/candidats.cas.ts`. Attendus écrits à la main.
 */
import { describe, it, expect } from 'vitest';
import { GRAVITE, TYPES_CAS, comparerUrgence, FILTRES, FILTRES_TRAVAIL, estFiltre, type Compteurs } from '../cas';
import { countAdminQueues, hasPendingQueues } from '@/lib/admin-queues';

const d = (iso: string) => new Date(iso);
const m = (id: string, cas: Array<[string, string]>) => ({
  id,
  createdAt: d('2026-01-01T00:00:00Z'),
  cas: cas.map(([type, depuis], i) => ({ type: type as 'report', id: `${id}${i}`, depuis: d(depuis) })),
});

describe('le candidat est un cas d’information', () => {
  it('« candidat » est un type de cas, de gravité info', () => {
    expect(TYPES_CAS).toContain('candidat');
    expect(GRAVITE.candidat).toBe('info');
  });

  it('un candidat ancien passe après un signalement et un selfie récents : il ne les noie pas', () => {
    const membres = [
      m('candidat-ancien', [['candidat', '2026-10-01T00:00:00Z']]),
      m('selfie-recent', [['verif', '2026-12-04T00:00:00Z']]),
      m('report-recent', [['report', '2026-12-05T00:00:00Z']]),
      m('sans', []),
    ];
    expect([...membres].sort(comparerUrgence).map((x) => x.id)).toEqual(['report-recent', 'selfie-recent', 'candidat-ancien', 'sans']);
  });

  it('un candidat signalé remonte avec les signalements', () => {
    const membres = [
      m('report-ancien', [['report', '2026-11-01T00:00:00Z']]),
      m('candidat-signale', [['candidat', '2026-10-01T00:00:00Z'], ['report', '2026-11-20T00:00:00Z']]),
      m('candidat', [['candidat', '2026-09-01T00:00:00Z']]),
    ];
    expect([...membres].sort(comparerUrgence).map((x) => x.id)).toEqual(['report-ancien', 'candidat-signale', 'candidat']);
  });
});

describe('le filtre « Candidats »', () => {
  it('est un filtre de travail, avec son compteur', () => {
    expect(FILTRES.find((f) => f.cle === 'candidats')?.libelle).toBe('Candidats');
    expect(FILTRES_TRAVAIL.has('candidats')).toBe(true);
    expect(estFiltre('candidats')).toBe(true);
    expect(estFiltre('candidat')).toBe(false);
  });
});

describe('files du bureau', () => {
  const cas: Compteurs = { atraiter: 6, verif: 0, report: 1, photo: 0, reponse: 0, indice: 1, candidats: 4 };
  const base = { feedback: { count: async () => 0 } };

  it('les candidats comptent dans « à traiter » et ont leur propre nombre', async () => {
    const q = await countAdminQueues(base, async () => cas);
    expect(q.atraiter).toBe(6);
    expect(q.candidats).toBe(4);
    expect(q.reports).toBe(1);
    expect(q.profils).toBe(1);
  });

  it('un candidat seul suffit à allumer la pastille de l’app', () => {
    expect(hasPendingQueues({ candidats: 1 })).toBe(true);
    expect(hasPendingQueues({ candidats: 0 })).toBe(false);
  });
});
