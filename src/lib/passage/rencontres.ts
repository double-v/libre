import { getDb } from '@/lib/db';
import { visiblePourAutrui } from '@/lib/fraude/visibilite';
import { seuil } from '@/lib/retention/regles';
import { seCroisent, type Croiseur } from './reciprocite';
import { chargerLiens } from './voisins';

/**
 * Rencontres du Passage (spec 014, R8) : une ligne par paire ordonnée, un état
 * de lecture par côté.
 *
 * Il n'y a **pas** de colonne « dernier auteur » : un côté est non lu quand
 * `dernierMessageAt > luParX`. Envoyer marque donc la rencontre lue pour son
 * auteur, dans la même transaction que l'écriture du message — sans quoi on
 * verrait un « mot en attente » sur ses propres messages.
 */

/** Messages renvoyés à la relecture : le fil récent, pas l'historique. */
export const MESSAGES_PAR_LECTURE = 100;

/** La paire ordonnée (`userA < userB`), comme l'impose la contrainte en base. */
export function ordonner(a: string, b: string): { userA: string; userB: string } {
  return a < b ? { userA: a, userB: b } : { userA: b, userB: a };
}

export type Rencontre = {
  id: string;
  userA: string;
  userB: string;
  dernierMessageAt: Date | null;
  luParA: Date | null;
  luParB: Date | null;
  nbMessages: number;
  aEcritA: boolean;
  aEcritB: boolean;
};

const SELECT_RENCONTRE = {
  id: true, userA: true, userB: true, dernierMessageAt: true, luParA: true, luParB: true, nbMessages: true, aEcritA: true, aEcritB: true,
} as const;

/** La rencontre de la paire, sans la créer. */
export async function rencontreEntre(a: string, b: string): Promise<Rencontre | null> {
  const { userA, userB } = ordonner(a, b);
  return getDb().passageRencontre.findUnique({ where: { userA_userB: { userA, userB } }, select: SELECT_RENCONTRE });
}

/** Trouve ou crée, par upsert à `update` vide : deux premiers mots simultanés n'en font qu'une. */
export async function trouverOuCreer(a: string, b: string): Promise<Rencontre> {
  const { userA, userB } = ordonner(a, b);
  return getDb().passageRencontre.upsert({
    where: { userA_userB: { userA, userB } },
    create: { userA, userB },
    update: {},
    select: SELECT_RENCONTRE,
  });
}

/**
 * `lecteur` a-t-il du non-lu sur cette rencontre ? Un dernier mot plus vieux
 * que la rétention des mots (30 jours) a été effacé, ou va l'être : il n'y a
 * plus rien à lire, la boîte ne se lève pas sur un fil vide.
 */
export function nonLue(
  r: Pick<Rencontre, 'userA' | 'dernierMessageAt' | 'luParA' | 'luParB'>,
  lecteur: string,
  maintenant: Date = new Date(),
): boolean {
  if (!r.dernierMessageAt) return false;
  if (r.dernierMessageAt < seuil('messagesPassage', maintenant)) return false;
  const lu = r.userA === lecteur ? r.luParA : r.luParB;
  return !lu || lu < r.dernierMessageAt;
}

/**
 * Mots d'affilée sans réponse de l'autre. Les plafonds par minute comptent par
 * compte, pas par destinataire : sans cette règle, on pouvait écrire en boucle
 * à quelqu'un qui ne répond jamais. Avant toute réponse, peu de mots : on se
 * présente, on n'insiste pas. Une fois l'échange engagé, de quoi parler en
 * direct en plusieurs lignes.
 */
export const MOTS_SANS_REPONSE = Object.freeze({ avantReponse: 3, apresReponse: 10 });

/** L'auteur a atteint le plafond de mots sans réponse ; la route répond par le motif `attente`. */
export class AttendsSaReponse extends Error {
  constructor() {
    super('attends_sa_reponse');
    this.name = 'AttendsSaReponse';
  }
}

/**
 * Écrit le message, compte, marque l'écriture de l'auteur et le marque lu :
 * tout ou rien. `dernierMessageAt` reprend l'horodatage du message, pour que
 * `luParX = dernierMessageAt` soit une égalité exacte.
 *
 * La ligne de la rencontre est verrouillée (`FOR UPDATE`) avant de compter les
 * mots sans réponse : sans verrou, une rafale d'envois simultanés lirait le
 * même compte et passerait tout entière sous le plafond.
 */
export async function ajouterMessage(rencontreId: string, auteurId: string, texte: string) {
  return getDb().$transaction(async (tx) => {
    await tx.$queryRaw`SELECT 1 FROM passage_rencontres WHERE id = ${rencontreId}::uuid FOR UPDATE`;
    const r = await tx.passageRencontre.findUnique({ where: { id: rencontreId }, select: { userA: true, aEcritA: true, aEcritB: true } });
    if (!r) throw new Error('rencontre_absente');
    const autreAEcrit = r.userA === auteurId ? r.aEcritB : r.aEcritA;
    const plafond = autreAEcrit ? MOTS_SANS_REPONSE.apresReponse : MOTS_SANS_REPONSE.avantReponse;
    const derniers = await tx.passageMessage.findMany({
      where: { rencontreId },
      orderBy: { createdAt: 'desc' },
      take: plafond,
      select: { auteurId: true },
    });
    if (derniers.length === plafond && derniers.every((m) => m.auteurId === auteurId)) throw new AttendsSaReponse();
    const message = await tx.passageMessage.create({
      data: { rencontreId, auteurId, texte },
      select: { id: true, texte: true, createdAt: true },
    });
    const cote = r.userA === auteurId ? { aEcritA: true, luParA: message.createdAt } : { aEcritB: true, luParB: message.createdAt };
    await tx.passageRencontre.update({
      where: { id: rencontreId },
      data: { nbMessages: { increment: 1 }, dernierMessageAt: message.createdAt, ...cote },
    });
    return message;
  });
}

/**
 * Relit une rencontre pour `moi` et la marque lue de son côté. `null` si `moi`
 * n'en est pas membre, ou si le lien est rompu (blocage ou écart dans un sens
 * ou dans l'autre, autre membre banni ou en retrait) : les mots déjà déposés
 * ne restent pas lisibles (US1-5). L'appelant répond 404, jamais 403.
 */
export async function lire(rencontreId: string, moi: string) {
  const db = getDb();
  const acces = await accessible(rencontreId, moi);
  if (!acces) return null;
  const r = acces.rencontre;
  const recents = await db.passageMessage.findMany({
    where: { rencontreId },
    orderBy: { createdAt: 'desc' },
    take: MESSAGES_PAR_LECTURE,
    select: { id: true, auteurId: true, texte: true, createdAt: true },
  });
  if (r.dernierMessageAt) {
    await db.passageRencontre.update({
      where: { id: rencontreId },
      data: r.userA === moi ? { luParA: r.dernierMessageAt } : { luParB: r.dernierMessageAt },
    });
  }
  return { rencontre: r, messages: recents.reverse() };
}

const SELECT_CROISEUR = { id: true, profile: { select: { genderIdentity: true, searchGenders: true } } } as const;

function versCroiseur(u: { id: string; profile: { genderIdentity: string | null; searchGenders: string[] } | null }): Croiseur {
  return { id: u.id, genderIdentity: u.profile?.genderIdentity, searchGenders: u.profile?.searchGenders };
}

/**
 * La rencontre, si `moi` y a encore accès : membre, autre membre visible, et
 * la paire se croise encore (`seCroisent` : ni blocage ni écart, dans un sens
 * ou dans l'autre, et chacun cherche toujours le genre de l'autre). Une
 * rencontre se ferme donc comme la scène : si l'un change ce qu'il cherche,
 * l'autre ne relit plus ses mots — et les retrouve s'il revient en arrière,
 * rien n'est effacé. Sans effet de bord ; partagée par la lecture et le pouce,
 * pour qu'on ne puisse pas donner un pouce sur une rencontre qu'on ne peut
 * plus relire.
 */
export async function accessible(rencontreId: string, moi: string): Promise<{ rencontre: Rencontre; autre: string } | null> {
  const db = getDb();
  const r = await db.passageRencontre.findUnique({ where: { id: rencontreId }, select: SELECT_RENCONTRE });
  if (!r || (r.userA !== moi && r.userB !== moi)) return null;
  const autre = r.userA === moi ? r.userB : r.userA;
  const [liens, lecteur, autreVisible] = await Promise.all([
    chargerLiens(moi),
    db.user.findUnique({ where: { id: moi }, select: SELECT_CROISEUR }),
    db.user.findFirst({ where: { id: autre, ...visiblePourAutrui }, select: SELECT_CROISEUR }),
  ]);
  if (!lecteur || !autreVisible || !seCroisent(versCroiseur(lecteur), versCroiseur(autreVisible), liens)) return null;
  return { rencontre: r, autre };
}

/** Mes rencontres, avec l'autre membre et le non-lu. Sans filtre de visibilité. */
export async function rencontresDe(moi: string): Promise<{ id: string; autreId: string; nonLue: boolean }[]> {
  const lignes = await getDb().passageRencontre.findMany({
    where: { OR: [{ userA: moi }, { userB: moi }] },
    select: SELECT_RENCONTRE,
  });
  return lignes.map((r) => ({ id: r.id, autreId: r.userA === moi ? r.userB : r.userA, nonLue: nonLue(r, moi) }));
}

/**
 * Les rencontres non lues de `moi`, sans celles qu'il ne peut plus relire
 * (même décision qu'`accessible`) : l'autre banni, en retrait, bloqué,
 * écarté ou devenu incompatible. Une pastille qu'on ne peut pas faire
 * disparaître est une faute (même règle que le non-lu de la messagerie).
 */
export async function nonLues(moi: string): Promise<string[]> {
  const db = getDb();
  const [lignes, liens] = await Promise.all([
    db.passageRencontre.findMany({
      where: { OR: [{ userA: moi }, { userB: moi }], dernierMessageAt: { not: null } },
      select: SELECT_RENCONTRE,
    }),
    chargerLiens(moi),
  ]);
  const candidates = lignes.filter((r) => nonLue(r, moi));
  if (candidates.length === 0) return [];
  const autreDe = (r: Rencontre) => (r.userA === moi ? r.userB : r.userA);
  const [lecteur, autres] = await Promise.all([
    db.user.findUnique({ where: { id: moi }, select: SELECT_CROISEUR }),
    db.user.findMany({ where: { id: { in: candidates.map(autreDe) }, ...visiblePourAutrui }, select: SELECT_CROISEUR }),
  ]);
  if (!lecteur) return [];
  const moiCroiseur = versCroiseur(lecteur);
  const croisables = new Set(autres.filter((u) => seCroisent(moiCroiseur, versCroiseur(u), liens)).map((u) => u.id));
  return candidates.filter((r) => croisables.has(autreDe(r))).map((r) => r.id);
}
