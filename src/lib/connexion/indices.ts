import { getDb } from '@/lib/db';
import { getClientIp } from '@/lib/client-ip';
import { enregistrerSignal } from '@/lib/fraude/signaux';
import { INDICES_CONNEXION_A_PARTIR_DU } from '@/lib/maj-politique';
import { paysConnexion, paysDifferent, type Entetes } from './pays';
import { categorieReseau } from './reseau';

/**
 * Indices de connexion (spec 013, R5), seul point d'effet du dossier. Appelé
 * après une inscription ou une connexion **réussie**, dans `after()` : jamais
 * sur un échec, sans quoi n'importe qui accuserait un compte en tentant son
 * mot de passe depuis un VPN (M4).
 *
 * Seuls un code pays et une catégorie sont écrits. L'adresse n'est ni stockée
 * ni journalisée ; une erreur ne laisse que son nom, car son message peut
 * contenir les valeurs de la requête (M6).
 */

/** Au-delà, un compte porte déjà bien assez d'indices. */
export const PAYS_MAX = 8;

function echec(err: unknown): void {
  console.warn('connexion.indices.echec', { err: err instanceof Error ? err.name : 'inconnu' });
}

const signalerPays = (userId: string, pays: string) =>
  enregistrerSignal({ userId, type: 'pays_connexion', force: 'faible', cle: pays, extrait: pays });

export async function observerConnexion({ userId, headers }: { userId: string; headers: Entetes }): Promise<void> {
  // Préavis de 15 jours promis par la politique : rien n'est relevé avant.
  if (new Date() < INDICES_CONNEXION_A_PARTIR_DU) return;
  try {
    const pays = paysConnexion(headers);
    if (pays) {
      const db = getDb();
      // Une seule requête : deux connexions simultanées n'ajoutent pas deux
      // fois le même pays et ne dépassent pas la limite (M11).
      await db.$executeRaw`
        UPDATE users SET pays_connexion_vus = array_append(pays_connexion_vus, ${pays}::text)
        WHERE id = ${userId}::uuid AND NOT (${pays}::text = ANY(pays_connexion_vus))
          AND cardinality(pays_connexion_vus) < ${PAYS_MAX}::int`;
      const profil = await db.profile.findUnique({ where: { userId }, select: { paysVille: true } });
      if (paysDifferent(pays, profil?.paysVille ?? null)) await signalerPays(userId, pays);
    }
    const entetes = headers instanceof Headers ? headers : enHeaders(headers);
    const categorie = categorieReseau(getClientIp({ headers: entetes }));
    // Les relais grand public (iPhone) ne lèvent jamais rien (FR-008).
    if (categorie === 'hebergement' || categorie === 'vpn') {
      await enregistrerSignal({ userId, type: 'reseau_masque', force: 'faible', cle: categorie, extrait: categorie });
    }
  } catch (err) {
    echec(err);
  }
}

/** NextAuth passe un objet simple aux clés en minuscules, pas un `Headers`. */
function enHeaders(objet: Record<string, string | string[] | undefined>): Headers {
  const h = new Headers();
  for (const nom of ['x-forwarded-for', 'x-real-ip']) {
    const v = objet[nom];
    if (typeof v === 'string') h.set(nom, v);
  }
  return h;
}

/**
 * La ville vient d'être saisie ou changée : les pays déjà vus sont comparés à
 * elle (FR-004). Un indice déjà levé reste, l'historique compte (FR-005).
 */
export async function reevaluerPays(userId: string): Promise<void> {
  try {
    const u = await getDb().user.findUnique({
      where: { id: userId },
      select: { paysConnexionVus: true, profile: { select: { paysVille: true } } },
    });
    for (const pays of u?.paysConnexionVus ?? []) {
      if (paysDifferent(pays, u?.profile?.paysVille ?? null)) await signalerPays(userId, pays);
    }
  } catch (err) {
    echec(err);
  }
}
