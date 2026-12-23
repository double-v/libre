// @vitest-environment node
/**
 * Spec 013, M4 : seule une connexion **réussie** est observée. Tenter le mot
 * de passe d'une victime depuis un VPN ne doit rien écrire sur elle.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import bcrypt from 'bcryptjs';

const observes: unknown[] = [];
let apres: Array<() => unknown> = [];
let refuserAfter = false;
let compte: Record<string, unknown> | null = null;
vi.mock('next/server', async (orig) => ({ ...(await orig<typeof import('next/server')>()), after: (f: () => unknown) => {
  if (refuserAfter) throw new Error('hors requête');
  apres.push(f);
} }));
vi.mock('@/lib/connexion/indices', () => ({ observerConnexion: async (a: unknown) => { observes.push(a); } }));
vi.mock('@/lib/rate-limit', () => ({ rateLimit: async () => ({ success: true }), limits: { auth: { limit: 20, windowMs: 60_000 } } }));
vi.mock('@/lib/db', () => ({ getDb: () => ({ user: { findUnique: async () => compte } }) }));

const { authOptions } = await import('@/lib/auth');
type Authorize = (c: Record<string, string>, r: unknown) => Promise<{ id: string } | null>;
const authorize = (authOptions.providers[0] as unknown as { options: { authorize: Authorize } }).options.authorize;
const headers = { 'x-vercel-ip-country': 'CI', 'x-forwarded-for': '203.0.113.9' };
const connecter = (password = 'bon') => authorize({ email: 'a@exemple.test', password }, { headers });

beforeEach(() => {
  observes.length = 0;
  apres = [];
  refuserAfter = false;
  compte = { id: 'u1', email: 'a@exemple.test', displayName: 'A', role: 'USER', emailVerified: new Date(), isBanned: false, passwordHash: bcrypt.hashSync('bon', 4) };
});

describe('authorize et les indices de connexion', () => {
  it('un succès planifie l’observation après la réponse, sur le compte connecté', async () => {
    expect(await connecter()).toMatchObject({ id: 'u1' });
    expect(observes).toEqual([]);
    for (const f of apres) await f();
    expect(observes).toEqual([{ userId: 'u1', headers }]);
  });
  it('mauvais mot de passe, e-mail non confirmé ou compte banni : rien n’est planifié', async () => {
    expect(await connecter('faux')).toBeNull();
    compte = { ...compte, emailVerified: null };
    await expect(connecter()).rejects.toThrow('EMAIL_NOT_VERIFIED');
    compte = { ...compte, emailVerified: new Date(), isBanned: true };
    await expect(connecter()).rejects.toThrow('ACCOUNT_BANNED');
    expect(apres).toEqual([]);
  });
  it('une observation impossible n’empêche pas de se connecter', async () => {
    refuserAfter = true;
    vi.spyOn(console, 'warn').mockImplementation(() => {});
    expect(await connecter()).toMatchObject({ id: 'u1' });
  });
});
