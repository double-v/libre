/**
 * Base factice du Passage pour les tests de routes (spec 014).
 *
 * Elle fait ce que Prisma fait et que les tests ne doivent pas court-circuiter :
 * - `where` est **évalué** (égalité, null, not, in/notIn, gte/gt/lte/lt, AND/OR/NOT,
 *   relations imbriquées, clés uniques composées). Une route qui oublie un filtre
 *   (actif sur 30 jours, visible, e-mail confirmé…) fait donc échouer son test ;
 * - `select` est honoré : un champ non demandé n'existe pas dans la réponse ;
 * - `$transaction` rejoue le callback sur la même base, sans retour arrière.
 * Aucune donnée réelle : les appelants fournissent des lignes factices.
 */
import { randomUUID } from 'node:crypto';

export type Ligne = Record<string, unknown>;
type Args = { where?: Ligne; select?: Ligne; include?: Ligne; orderBy?: Ligne | Ligne[]; take?: number; data?: Ligne; create?: Ligne; update?: Ligne };
/** `createMany` : des lignes, et le `ON CONFLICT DO NOTHING` de PostgreSQL. */
type ArgsMany = { data: Ligne[]; skipDuplicates?: boolean };
/** Les clés uniques qu'un `createMany` respecte ici : l'identifiant, ou le membre pour une table 1-1 (avatar). */
const CLES_UNIQUES = ['id', 'userId'] as const;

const CLES_COMPOSEES: Record<string, string[]> = {
  userA_userB: ['userA', 'userB'],
  rencontreId_donneurId: ['rencontreId', 'donneurId'],
  blockerId_blockedId: ['blockerId', 'blockedId'],
  auteurId_cibleId: ['auteurId', 'cibleId'],
};

const estObjet = (v: unknown): v is Ligne => v !== null && typeof v === 'object' && !(v instanceof Date) && !Array.isArray(v);
const num = (v: unknown) => (v instanceof Date ? v.getTime() : (v as number));

function operateur(valeur: unknown, cond: Ligne): boolean {
  return Object.entries(cond).every(([op, ref]) => {
    switch (op) {
      case 'equals': return valeur === ref;
      case 'not': return ref === null ? valeur !== null && valeur !== undefined : !egal(valeur, ref);
      case 'in': return (ref as unknown[]).includes(valeur);
      case 'notIn': return !(ref as unknown[]).includes(valeur);
      case 'gte': return valeur != null && num(valeur) >= num(ref);
      case 'gt': return valeur != null && num(valeur) > num(ref);
      case 'lte': return valeur != null && num(valeur) <= num(ref);
      case 'lt': return valeur != null && num(valeur) < num(ref);
      case 'isNot': return ref === null ? valeur != null : !correspond(valeur as Ligne, ref as Ligne);
      case 'is': return ref === null ? valeur == null : correspond(valeur as Ligne, ref as Ligne);
      default: throw new Error(`fausse-base : opérateur « ${op} » non géré`);
    }
  });
}

const egal = (a: unknown, b: unknown) => (a instanceof Date && b instanceof Date ? a.getTime() === b.getTime() : a === b);

export function correspond(ligne: Ligne | null | undefined, where?: Ligne): boolean {
  if (!where) return true;
  return Object.entries(where).every(([cle, cond]) => {
    if (cle === 'AND') return (Array.isArray(cond) ? cond : [cond]).every((c) => correspond(ligne, c as Ligne));
    if (cle === 'OR') return (cond as Ligne[]).some((c) => correspond(ligne, c));
    if (cle === 'NOT') return !(Array.isArray(cond) ? cond : [cond]).some((c) => correspond(ligne, c as Ligne));
    if (CLES_COMPOSEES[cle]) return CLES_COMPOSEES[cle].every((k) => egal(ligne?.[k], (cond as Ligne)[k]));
    const valeur = ligne?.[cle];
    if (cond === null) return valeur === null || valeur === undefined;
    if (estObjet(cond)) {
      const surRelation = estObjet(valeur) && !Object.keys(cond).some((k) => ['equals', 'not', 'in', 'notIn', 'gte', 'gt', 'lte', 'lt', 'isNot', 'is'].includes(k));
      return surRelation ? correspond(valeur, cond) : operateur(valeur, cond);
    }
    return egal(valeur, cond);
  });
}

export function façonner(ligne: unknown, args?: Args): unknown {
  if (ligne === null || ligne === undefined || typeof ligne !== 'object' || ligne instanceof Date) return ligne;
  if (Array.isArray(ligne)) return ligne.map((l) => façonner(l, args));
  const obj = ligne as Ligne;
  if (args?.select) {
    const sortie: Ligne = {};
    for (const [k, v] of Object.entries(args.select)) {
      if (v === true) sortie[k] = obj[k];
      else if (estObjet(v)) sortie[k] = façonner(obj[k], v as Args);
    }
    return sortie;
  }
  return { ...obj };
}

function trier(lignes: Ligne[], orderBy?: Ligne | Ligne[]): Ligne[] {
  if (!orderBy) return lignes;
  const criteres = (Array.isArray(orderBy) ? orderBy : [orderBy]).flatMap((o) => Object.entries(o));
  return [...lignes].sort((a, b) => {
    for (const [champ, sens] of criteres) {
      const d = num(a[champ]) - num(b[champ]);
      if (d !== 0) return sens === 'desc' ? -d : d;
    }
    return 0;
  });
}

function appliquer(ligne: Ligne, data: Ligne): void {
  for (const [k, v] of Object.entries(data)) {
    if (estObjet(v) && 'increment' in v) ligne[k] = ((ligne[k] as number) ?? 0) + (v.increment as number);
    else ligne[k] = v;
  }
}

export type Table = ReturnType<typeof creerTable>;

export function creerTable(lignes: Ligne[], defauts: () => Ligne = () => ({})) {
  const table = {
    lignes,
    findMany: async (args: Args = {}) => {
      const trouvees = trier(lignes.filter((l) => correspond(l, args.where)), args.orderBy);
      return façonner(args.take !== undefined ? trouvees.slice(0, Math.abs(args.take)) : trouvees, args);
    },
    findFirst: async (args: Args = {}) => {
      const l = trier(lignes.filter((x) => correspond(x, args.where)), args.orderBy)[0];
      return l ? façonner(l, args) : null;
    },
    findUnique: async (args: Args = {}) => {
      const l = lignes.find((x) => correspond(x, args.where));
      return l ? façonner(l, args) : null;
    },
    findUniqueOrThrow: async (args: Args = {}) => {
      const l = lignes.find((x) => correspond(x, args.where));
      if (!l) throw new Error('fausse-base : findUniqueOrThrow sans ligne');
      return façonner(l, args);
    },
    create: async (args: Args) => {
      const l: Ligne = { id: randomUUID(), createdAt: new Date(), ...defauts(), ...args.data };
      lignes.push(l);
      return façonner(l, args);
    },
    createMany: async (args: ArgsMany) => {
      let count = 0;
      for (const data of args.data) {
        const doublon = lignes.some((x) => CLES_UNIQUES.some((k) => data[k] !== undefined && x[k] === data[k]));
        if (doublon) {
          if (args.skipDuplicates) continue;
          throw new Error('fausse-base : doublon sans skipDuplicates');
        }
        lignes.push({ id: randomUUID(), createdAt: new Date(), ...defauts(), ...data });
        count++;
      }
      return { count };
    },
    update: async (args: Args) => {
      const l = lignes.find((x) => correspond(x, args.where));
      if (!l) throw new Error('fausse-base : update sur une ligne absente');
      appliquer(l, args.data!);
      return façonner(l, args);
    },
    updateMany: async (args: Args) => {
      const cibles = lignes.filter((x) => correspond(x, args.where));
      cibles.forEach((l) => appliquer(l, args.data!));
      return { count: cibles.length };
    },
    deleteMany: async (args: Args = {}) => {
      const gardees = lignes.filter((x) => !correspond(x, args.where));
      const count = lignes.length - gardees.length;
      lignes.splice(0, lignes.length, ...gardees);
      return { count };
    },
    upsert: async (args: Args) => {
      const l = lignes.find((x) => correspond(x, args.where));
      if (l) {
        appliquer(l, args.update ?? {});
        return façonner(l, args);
      }
      const nouvelle: Ligne = { id: randomUUID(), createdAt: new Date(), ...defauts(), ...args.create };
      lignes.push(nouvelle);
      return façonner(nouvelle, args);
    },
    count: async (args: Args = {}) => lignes.filter((l) => correspond(l, args.where)).length,
  };
  return table;
}

/** Les tables que le Passage lit ou écrit, et `$transaction`. */
export function creerBase(donnees: Partial<Record<string, Ligne[]>> = {}) {
  const t = (nom: string, defauts?: () => Ligne) => creerTable(donnees[nom] ?? [], defauts);
  const base = {
    user: t('user'),
    profile: t('profile'),
    avatar: t('avatar'),
    block: t('block'),
    passageEcart: t('passageEcart'),
    passageRencontre: t('passageRencontre', () => ({ nbMessages: 0, aEcritA: false, aEcritB: false, dernierMessageAt: null, luParA: null, luParB: null })),
    passageMessage: t('passageMessage'),
    passagePouce: t('passagePouce'),
    signupTrace: t('signupTrace'),
    profileSignal: t('profileSignal'),
    siteConfig: t('siteConfig'),
    bannedWord: t('bannedWord'),
    report: t('report'),
    match: t('match'),
    // Verrou de ligne (`FOR UPDATE`) : sans objet dans une base en mémoire.
    $queryRaw: async () => [],
    $transaction: async (arg: unknown) => (typeof arg === 'function' ? (arg as (tx: unknown) => unknown)(base) : Promise.all(arg as Promise<unknown>[])),
  };
  return base;
}

// ── Fabriques de lignes factices (aucune donnée réelle) ─────────────────────

export const idFactice = (n: number) => `00000000-0000-4000-8000-${String(n).padStart(12, '0')}`;
export const ilYaJours = (n: number) => new Date(Date.now() - n * 86_400_000);

/** Paire ordonnée comme le fait la base : `userA < userB`. */
export function pairePassage(a: string, b: string): { userA: string; userB: string } {
  return a < b ? { userA: a, userB: b } : { userA: b, userB: a };
}

/** Un membre complet (compte, profil, avatar), compatible et actif par défaut. */
export function membreFactice(
  n: number,
  nom: string,
  surcharge: Ligne = {},
  profil: { genderIdentity?: string | null; searchGenders?: string[]; lat?: number; lng?: number; invisibleMode?: boolean } = {},
): Ligne {
  const id = idFactice(n);
  return {
    id,
    displayName: nom,
    // Inscrit le jour même : l'ancienneté ne rend pas le compte crédible à elle seule.
    createdAt: new Date(),
    emailVerified: new Date(),
    isBanned: false,
    retraitAt: null,
    squareBannedUntil: null,
    lastSeenAt: ilYaJours(1),
    accueilAt: new Date(),
    profile: {
      userId: id,
      genderIdentity: profil.genderIdentity ?? 'femme',
      searchGenders: profil.searchGenders ?? [],
      lastKnownLat: profil.lat ?? 48.86,
      lastKnownLng: profil.lng ?? 2.35,
      invisibleMode: profil.invisibleMode ?? false,
    },
    avatar: { userId: id, config: { v: 2, mo: 1 }, version: 2, phrase: null },
    ...surcharge,
  };
}

/** Dispose des membres dans les tables `user`, `profile` et `avatar`. */
export function tablesDeMembres(membres: Ligne[]): Record<'user' | 'profile' | 'avatar', Ligne[]> {
  return {
    user: membres,
    profile: membres.map((m) => m.profile as Ligne),
    avatar: membres.filter((m) => m.avatar).map((m) => m.avatar as Ligne),
  };
}
