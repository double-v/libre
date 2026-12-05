import { mustOnboard } from '@/lib/onboarding';
import { getDb } from '@/lib/db';
import type { Prisma } from '@/generated/client/client';
import { estExclu, horsExclusion } from './exclusion';
import { visiblePourAutrui } from '@/lib/fraude/visibilite';
import { clePaire, seCroisent, type Croiseur, type Liens } from './reciprocite';
import { palierEntre, repartir, type Palier, type Position, type Quartier } from './quartiers';
import { tirerAvatar } from './avatar/tirage';
import { VERSION_CATALOGUE, type AvatarConfig } from './avatar/catalogue';

/**
 * Les voisins d'un membre dans le Passage (spec 014, FR-001 à FR-003).
 *
 * Une seule définition de « qui peut être croisé » (`whereVoisin`), partagée
 * par la liste d'entrée et par le contrôle d'un envoi : sans ça, la liste et
 * l'envoi divergeraient, et on pourrait écrire à quelqu'un qu'on ne voit pas.
 * La position ne sort jamais d'ici : `repartir` la retire de chaque voisin,
 * et rien d'autre que le palier n'est renvoyé.
 */

/** Fenêtre d'activité : un membre absent depuis plus longtemps ne se promène plus. */
export const JOURS_ACTIFS = 30;

export type Voisin = { id: string; pseudo: string; avatar: AvatarConfig | null; phrase: string | null };

export type Moi = {
  id: string;
  /** Vrai tant que l'équipe n'a pas accueilli le compte. Ne sort que vers soi. */
  candidat: boolean;
  /** Exclu du Passage par la modération : n'entre pas. Ne sort jamais. */
  exclu: boolean;
  /** Le parcours d'accueil n'est pas fini : la page renvoie vers `/bienvenue`. Un booléen dérivé, jamais l'étape. */
  parcours: boolean;
  croiseur: Croiseur;
  position: Position;
  avatar: AvatarConfig;
  phrase: string | null;
};

function depuis(): Date {
  const d = new Date();
  d.setUTCDate(d.getUTCDate() - JOURS_ACTIFS);
  return d;
}

/**
 * Filtre commun : actif, visible, e-mail confirmé, avec un profil hors du mode
 * invisible. Les Paramètres promettent à qui l'active de ne plus apparaître
 * « ni dans les passages proches » : il vaut pour la rue, `croiser` et l'envoi
 * d'un mot, qui passent tous par ce filtre.
 */
export function whereVoisin(moi: string): Prisma.UserWhereInput {
  return {
    id: { not: moi },
    emailVerified: { not: null },
    lastSeenAt: { gte: depuis() },
    ...visiblePourAutrui,
    profile: { is: { invisibleMode: false } },
    AND: [horsExclusion()],
  };
}

const SELECT_PROFIL = { genderIdentity: true, searchGenders: true, lastKnownLat: true, lastKnownLng: true } as const;

/**
 * (0,0) est la valeur par défaut d'un profil sans position (étape « où »
 * passée, géolocalisation refusée) : comme Découvrir et « À proximité », on
 * la lit comme une absence. Sinon deux comptes sans position se verraient
 * « Tout près ».
 */
function positionDe(p: { lastKnownLat: number | null; lastKnownLng: number | null } | null | undefined): Position {
  if (typeof p?.lastKnownLat !== 'number' || typeof p?.lastKnownLng !== 'number') return null;
  if (p.lastKnownLat === 0 && p.lastKnownLng === 0) return null;
  return { lat: p.lastKnownLat, lng: p.lastKnownLng };
}

/** Les blocages et les écarts du lecteur, dans les deux sens, en deux lectures. */
export async function chargerLiens(moi: string): Promise<Liens> {
  const db = getDb();
  const [blocs, ecarts] = await Promise.all([
    db.block.findMany({ where: { OR: [{ blockerId: moi }, { blockedId: moi }] }, select: { blockerId: true, blockedId: true } }),
    db.passageEcart.findMany({ where: { OR: [{ auteurId: moi }, { cibleId: moi }] }, select: { auteurId: true, cibleId: true } }),
  ]);
  return {
    blocages: new Set(blocs.map((b) => clePaire(b.blockerId, b.blockedId))),
    ecarts: new Set(ecarts.map((e) => clePaire(e.auteurId, e.cibleId))),
  };
}

/** Graine stable depuis un identifiant (FNV-1a), pour un avatar d'attente. */
function graine(texte: string): number {
  let h = 2166136261;
  for (const c of texte) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

/**
 * Avatar affiché pour un membre qui n'en a pas encore : tiré au hasard mais
 * **stable** (graine = identifiant), et jamais enregistré à sa place. Le sien
 * se tire et s'enregistre à sa première entrée (FR-013) ; d'ici là, on ne
 * l'écrit pas pour lui sur la simple lecture d'un autre.
 */
export function avatarParDefaut(userId: string): AvatarConfig {
  let etat = graine(userId);
  const alea = () => {
    etat = (etat + 0x6d2b79f5) >>> 0; // mulberry32
    let t = etat;
    t = Math.imul(t ^ (t >>> 15), t | 1);
    t ^= t + Math.imul(t ^ (t >>> 7), t | 61);
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
  return tirerAvatar(alea);
}

/**
 * Le lecteur : son statut, sa réciprocité, sa position et son avatar. Un
 * avatar absent est tiré au hasard puis enregistré ; deux entrées simultanées
 * gardent la première ligne.
 */
export async function lireMoi(userId: string): Promise<Moi | null> {
  const db = getDb();
  const u = await db.user.findUnique({
    where: { id: userId },
    select: { id: true, accueilAt: true, squareBannedUntil: true, profile: { select: { ...SELECT_PROFIL, onboardingStep: true } }, avatar: { select: { config: true, phrase: true } } },
  });
  if (!u) return null;
  let avatar = u.avatar;
  if (!avatar) {
    // `INSERT … ON CONFLICT DO NOTHING`, puis relecture : la première entrée
    // gagne, les autres lisent sa ligne. Un `upsert` Prisma ne le garantit
    // pas : sous concurrence, la seconde entrée levait P2002 et le Passage
    // répondait 500 (vu en E2E, prouvé par `passage-premiere-entree`).
    await db.avatar.createMany({
      data: [{ userId, config: tirerAvatar() as unknown as Prisma.InputJsonValue, version: VERSION_CATALOGUE }],
      skipDuplicates: true,
    });
    avatar = await db.avatar.findUniqueOrThrow({ where: { userId }, select: { config: true, phrase: true } });
  }
  return {
    id: u.id,
    candidat: !u.accueilAt,
    exclu: estExclu(u.squareBannedUntil),
    parcours: mustOnboard(u.profile ?? null),
    croiseur: { id: u.id, genderIdentity: u.profile?.genderIdentity, searchGenders: u.profile?.searchGenders },
    position: positionDe(u.profile),
    avatar: avatar.config as unknown as AvatarConfig,
    phrase: avatar.phrase,
  };
}

/** Un seul `findMany` sélectif, puis réciprocité et quartiers en mémoire. */
export async function listerVoisins(moi: Moi, liens: Liens): Promise<Quartier<Voisin>[]> {
  const lignes = await getDb().user.findMany({
    where: whereVoisin(moi.id),
    select: { id: true, displayName: true, profile: { select: SELECT_PROFIL }, avatar: { select: { config: true, phrase: true } } },
  });
  const voisins = lignes
    .filter((l) => seCroisent(moi.croiseur, { id: l.id, genderIdentity: l.profile?.genderIdentity, searchGenders: l.profile?.searchGenders }, liens))
    .map((l) => ({
      id: l.id,
      pseudo: l.displayName,
      avatar: l.avatar ? (l.avatar.config as unknown as AvatarConfig) : avatarParDefaut(l.id),
      phrase: l.avatar?.phrase ?? null,
      position: positionDe(l.profile),
    }));
  return repartir(moi.position, voisins);
}

/**
 * `moi` croise-t-il `voisinId` ? Si oui, le palier où il apparaît dans la
 * scène de `moi` ; sinon `null`. Même filtre que la liste : un voisin qu'on
 * ne verrait pas n'existe pas, ni pour la liste, ni pour l'envoi, ni pour la
 * présence en direct (`croiser`).
 */
export async function croisement(moiId: string, voisinId: string): Promise<{ palier: Palier } | null> {
  if (moiId === voisinId) return null;
  const db = getDb();
  const [moi, voisin, liens] = await Promise.all([
    db.user.findUnique({ where: { id: moiId }, select: { id: true, profile: { select: SELECT_PROFIL } } }),
    db.user.findFirst({ where: { ...whereVoisin(moiId), id: voisinId }, select: { id: true, profile: { select: SELECT_PROFIL } } }),
    chargerLiens(moiId),
  ]);
  if (!moi || !voisin) return null;
  const vu = (u: typeof moi): Croiseur => ({ id: u.id, genderIdentity: u.profile?.genderIdentity, searchGenders: u.profile?.searchGenders });
  if (!seCroisent(vu(moi), vu(voisin), liens)) return null;
  return { palier: palierEntre(positionDe(moi.profile), positionDe(voisin.profile)) };
}

/** `moi` peut-il écrire à `voisinId` ? Voir `croisement`. */
export async function peutCroiser(moiId: string, voisinId: string): Promise<boolean> {
  return (await croisement(moiId, voisinId)) !== null;
}
