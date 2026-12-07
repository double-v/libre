import { getDb } from '@/lib/db';
import { hmacIdentite } from './empreinte-identite';
import { enregistrerSignal } from './signaux';

/**
 * Signaux d'inscription (spec 010, research R1 et R5), calculés après la
 * réponse. Trois volets indépendants — la panne de l'un n'empêche pas les
 * autres — et aucune valeur en clair : appareil, e-mail et IP passent par
 * un HMAC à clé serveur avant toute comparaison.
 */
export interface Inscription {
  userId: string;
  deviceId: string | null | undefined;
  normalizedEmail: string;
  ip: string;
}

const JOUR = 24 * 60 * 60 * 1000;

function silencieux(volet: string, err: unknown) {
  console.warn('fraude.inscription.failed', { volet, message: (err as Error)?.message?.slice(0, 80) });
}

/** Même appareil ou même e-mail qu'un compte banni depuis moins d'un an (FR-003). */
async function retourDeBanni({ userId, deviceId, normalizedEmail }: Inscription): Promise<void> {
  const cles = [
    { kind: 'appareil', hash: hmacIdentite('appareil', deviceId) },
    { kind: 'email', hash: hmacIdentite('email', normalizedEmail) },
  ].filter((c): c is { kind: string; hash: string } => c.hash !== null);
  if (cles.length === 0) return;
  const trouves = await getDb().bannedIdentityFingerprint.findMany({ where: { OR: cles }, select: { kind: true } });
  for (const kind of new Set(trouves.map((t) => t.kind))) {
    await enregistrerSignal({ userId, type: 'retour_banni', force: 'fort', cle: kind });
  }
}

/**
 * Appareil partagé avec un autre compte actif (FR-006, indice faible) : un
 * couple ou une famille peut partager un téléphone. Les deux comptes portent
 * l'indice, chacun pointant vers l'autre pour le modérateur.
 */
export async function appareilPartage(
  { userId, deviceId }: Pick<Inscription, 'userId' | 'deviceId'>,
  options: { inviter?: boolean } = {},
): Promise<void> {
  if (!deviceId) return;
  const autres = await getDb().user.findMany({
    where: { deviceId, isBanned: false, id: { not: userId } },
    select: { id: true },
  });
  for (const { id } of autres) {
    await enregistrerSignal({ userId, type: 'appareil_partage', force: 'faible', autreUserId: id }, options);
    await enregistrerSignal({ userId: id, type: 'appareil_partage', force: 'faible', autreUserId: userId }, options);
  }
}

/**
 * Un nouveau compte sur l'appareil d'un compte que des membres ont écartés ou
 * bloqués. Sans cette parade, se réinscrire suffisait à revoir sa cible au
 * Passage et à lui écrire. Le nouveau compte hérite des écarts et des
 * blocages **reçus** : celles et ceux qui avaient mis l'ancien à distance ne
 * le croisent pas sous un autre nom. Signal fort, donc invitation au selfie ;
 * aucun retrait automatique (RGPD art. 22).
 *
 * Personne n'est prévenu : l'écart et le blocage restent silencieux. Les
 * lignes copiées portent `herite` : ce ne sont pas des gestes de leur auteur,
 * elles sortent de son export (sinon il y lirait le nouveau compte et sa date
 * d'arrivée), et elles gardent la date d'origine (sinon `verifierEcarts` les
 * prendrait pour des écarts de la semaine). Limite connue : l'identifiant
 * d'appareil vient du client, la parade se contourne en le changeant ; elle
 * ne vise que le retour sans effort. Un appareil de couple fait hériter
 * l'autre membre du couple : le signal porte la mention « peut être
 * légitime », et une décision « rien à signaler » efface les lignes héritées
 * (`deciderProfil`).
 */
/** Par auteur, la date la plus ancienne : un auteur qui avait écarté deux anciens comptes n'en garde qu'une ligne. */
function plusAncien(paires: ReadonlyArray<[string, Date]>): Map<string, Date> {
  const m = new Map<string, Date>();
  for (const [id, date] of paires) if (!m.has(id) || date < m.get(id)!) m.set(id, date);
  return m;
}

export async function heriterLiens({ userId, deviceId }: Pick<Inscription, 'userId' | 'deviceId'>): Promise<void> {
  if (!deviceId) return;
  const db = getDb();
  const anciens = (await db.user.findMany({ where: { deviceId, id: { not: userId } }, select: { id: true } })).map((u) => u.id);
  if (anciens.length === 0) return;
  const [ecarts, blocages] = await Promise.all([
    db.passageEcart.findMany({ where: { cibleId: { in: anciens }, auteurId: { not: userId } }, select: { auteurId: true, createdAt: true } }),
    db.block.findMany({ where: { blockedId: { in: anciens }, blockerId: { not: userId } }, select: { blockerId: true, createdAt: true } }),
  ]);
  if (ecarts.length === 0 && blocages.length === 0) return;
  await db.$transaction([
    db.passageEcart.createMany({
      data: [...plusAncien(ecarts.map((e) => [e.auteurId, e.createdAt]))].map(([auteurId, createdAt]) => ({ auteurId, cibleId: userId, createdAt, herite: true })),
      skipDuplicates: true,
    }),
    db.block.createMany({
      data: [...plusAncien(blocages.map((b) => [b.blockerId, b.createdAt]))].map(([blockerId, createdAt]) => ({ blockerId, blockedId: userId, createdAt, herite: true })),
      skipDuplicates: true,
    }),
  ]);
  await enregistrerSignal({ userId, type: 'liens_herites', force: 'fort', cle: 'appareil' });
}

/**
 * Inscriptions groupées (FR-009, indice faible) : trois comptes en 24 h
 * depuis la même connexion. Une box familiale ou un lieu public peut
 * l'expliquer. L'empreinte de l'IP est purgée après 7 jours.
 */
async function inscriptionsGroupees({ userId, ip }: Inscription, now: Date): Promise<void> {
  const ipHash = ip && ip !== 'unknown' ? hmacIdentite('ip', ip) : null;
  if (!ipHash) return;
  const db = getDb();
  await db.signupTrace.create({ data: { ipHash, userId } });
  const traces = await db.signupTrace.findMany({
    where: { ipHash, createdAt: { gte: new Date(now.getTime() - JOUR) } },
    select: { userId: true },
  });
  const comptes = new Set(traces.map((t) => t.userId));
  if (comptes.size < 3) return;
  const cle = now.toISOString().slice(0, 10);
  for (const id of comptes) {
    await enregistrerSignal({ userId: id, type: 'inscriptions_groupees', force: 'faible', cle });
  }
}

export async function analyserInscription(i: Inscription, now = new Date()): Promise<void> {
  await retourDeBanni(i).catch((err) => silencieux('banni', err));
  await appareilPartage(i).catch((err) => silencieux('appareil', err));
  await heriterLiens(i).catch((err) => silencieux('heritage', err));
  await inscriptionsGroupees(i, now).catch((err) => silencieux('ip', err));
}
