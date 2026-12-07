// @vitest-environment node
/**
 * `exigerAccueil` (spec 014, R1) : la base fait foi, et la garde se ferme
 * quand elle ne répond pas.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';

const findUnique = vi.fn();
vi.mock('@/lib/db', () => ({ __esModule: true, getDb: () => ({ user: { findUnique } }) }));

const { exigerAccueil, ouvertureDe, pageOuverteAuxCandidats } = await import('@/lib/passage/acces');

beforeEach(() => {
  findUnique.mockReset();
  vi.spyOn(console, 'error').mockImplementation(() => {});
});

describe('exigerAccueil', () => {
  it('laisse passer un compte accueilli, en ne lisant que `accueilAt`', async () => {
    findUnique.mockResolvedValue({ accueilAt: new Date() });
    expect(await exigerAccueil('u1')).toBeNull();
    expect(findUnique).toHaveBeenCalledWith({ where: { id: 'u1' }, select: { accueilAt: true } });
  });

  it('refuse un candidat : 403 `candidat`', async () => {
    findUnique.mockResolvedValue({ accueilAt: null });
    const r = await exigerAccueil('u1');
    expect(r?.status).toBe(403);
    await expect(r?.json()).resolves.toEqual({ error: 'candidat' });
  });

  it('refuse un compte introuvable', async () => {
    findUnique.mockResolvedValue(null);
    expect((await exigerAccueil('u1'))?.status).toBe(403);
  });

  it('se ferme quand la base échoue, sans journaliser d’identifiant', async () => {
    findUnique.mockRejectedValue(new Error('connexion perdue'));
    const r = await exigerAccueil('identifiant-secret');
    expect(r?.status).toBe(403);
    await expect(r?.json()).resolves.toEqual({ error: 'candidat' });
    expect(JSON.stringify(vi.mocked(console.error).mock.calls)).not.toContain('identifiant-secret');
  });
});

describe('ouvertures', () => {
  it('un motif en /** couvre le dossier et ses sous-routes, pas un voisin au nom proche', () => {
    expect(ouvertureDe('passage')).not.toBeNull();
    expect(ouvertureDe('passage/rencontres/[id]')).not.toBeNull();
    expect(ouvertureDe('passages-pirate')).toBeNull();
    expect(ouvertureDe('admin/membres/[id]')?.exige).toBe('requireAdmin(');
  });

  it('un chemin qui ressemble à une propriété d’objet ne trouve rien', () => {
    expect(ouvertureDe('constructor')).toBeNull();
    expect(ouvertureDe('__proto__')).toBeNull();
  });

  it('pages : le Passage et son propre profil passent, Découvrir non', () => {
    expect(pageOuverteAuxCandidats('/passage')).toBe(true);
    expect(pageOuverteAuxCandidats('/profile/edit')).toBe(true);
    expect(pageOuverteAuxCandidats('/discover')).toBe(false);
    expect(pageOuverteAuxCandidats('/passagex')).toBe(false);
  });
});
