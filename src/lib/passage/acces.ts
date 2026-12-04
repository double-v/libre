import { NextResponse } from 'next/server';
import { getDb } from '@/lib/db';

/**
 * Le sas du Passage (spec 014, R1/R3).
 *
 * Un compte à `accueilAt` nul est **candidat** : il a le Passage et son propre
 * profil, pas le reste de Libre. Le statut est lu en base à chaque appel,
 * jamais dans le JWT : un jeton garderait un statut périmé jusqu'à son
 * rafraîchissement, et la base fait foi, comme pour `isBanned`.
 */

/**
 * Garde des routes fermées aux candidats, juste après le contrôle de session :
 *
 *   const refus = await exigerAccueil(session.user.id); if (refus) return refus;
 *
 * `null` si le compte est accueilli. Sinon une 403 `{ error: 'candidat' }`,
 * que l'interface traduit en phrase douce. **Fermée si la base échoue** : sans
 * réponse, le statut est inconnu, et l'ouverture par défaut serait la faille.
 * Le journal ne porte que le motif, jamais d'identifiant.
 *
 * Quelques routes ne ferment qu'une partie d'elles-mêmes (le profil ou les
 * photos d'autrui, pas les siens ; le croisement, pas l'enregistrement de sa
 * position ; le canal d'une conversation, pas le sien) : elles appellent la
 * garde sur cette branche seulement, et le disent en commentaire.
 */
export async function exigerAccueil(userId: string): Promise<NextResponse | null> {
  try {
    const compte = await getDb().user.findUnique({ where: { id: userId }, select: { accueilAt: true } });
    if (compte?.accueilAt) return null;
  } catch (err) {
    console.error('acces.accueil.lecture_impossible', err instanceof Error ? err.message.slice(0, 80) : 'inconnu');
  }
  return NextResponse.json({ error: 'candidat' }, { status: 403 });
}

/** Une route ouverte aux candidats, et pourquoi. `exige` : appel que la route doit contenir. */
export type Ouverture = { raison: string; exige?: string };

/**
 * Les routes API ouvertes aux candidats, chacune avec sa raison. Toute autre
 * route doit appeler `exigerAccueil` : la garde de fichiers
 * `src/__tests__/candidats-gardes.test.ts` échoue sur une route sans décision.
 *
 * Clés : chemin sous `src/app/api`, segments dynamiques compris. Un motif en
 * `/**` couvre le dossier et tout ce qu'il contient ; on le réserve aux
 * familles entières (admin, auth, passage). Ailleurs, des chemins exacts :
 * une route nouvelle doit décider, pas hériter.
 */
export const OUVERTES_AUX_CANDIDATS: Readonly<Record<string, Ouverture>> = {
  // ── Familles entières ──────────────────────────────────────────────────
  'admin/**': {
    raison: 'Surface admin : requireAdmin relit le rôle en base. L’accès ne dépend pas du statut d’accueil, et l’équipe doit pouvoir accueillir.',
    exige: 'requireAdmin(',
  },
  'auth/**': { raison: 'Inscription, connexion, confirmation d’e-mail et mot de passe : avant ou autour de la session, sans donnée d’autrui.' },
  'passage/**': { raison: 'Le Passage est l’espace du candidat (contrat : toutes ses routes sont ouvertes aux candidats, sous la garde de fonctionnalité).' },

  // ── Se protéger reste toujours possible (FR-001, P17) ──────────────────
  blocks: { raison: 'Bloquer reste possible pour tout le monde : un candidat se protège depuis le Passage.' },
  'moderation/report': { raison: 'Signaler reste possible pour tout le monde : un candidat signale depuis le Passage.' },

  // ── Son propre compte ──────────────────────────────────────────────────
  'users/me': { raison: 'Son propre compte : lecture et suppression (RGPD), sans donnée d’autrui.' },
  'users/me/answers': { raison: 'Ses propres réponses aux questions : le candidat remplit son profil en attendant.' },
  'users/me/export': { raison: 'Droit d’accès (art. 15) : son propre export, jamais refusé.' },
  'users/me/pseudo': { raison: 'Choisir son pseudo (#459) : préalable à tout le reste, y compris au Passage.' },
  'users/profile': { raison: 'Son propre profil : le candidat le remplit en attendant (spec 014, US3).' },
  'users/photos': { raison: 'Ses propres photos : ajout et retrait sur son profil.' },
  'users/skin': { raison: 'Son propre thème d’affichage, sans donnée d’autrui.' },
  'users/consent': { raison: 'Ses propres consentements (art. 9) : les donner ou les retirer reste toujours possible.' },
  'users/keys': { raison: 'Publie sa propre clé publique : préparée dès la connexion, elle servira une fois accueilli.' },
  'users/keys/me': { raison: 'Sa propre clé sous séquestre : la refuser pousserait le client vers une réinitialisation inutile.' },
  'users/keys/reset': { raison: 'Réinitialiser sa propre clé perdue (#340), sans donnée d’autrui.' },
  'trust/level': { raison: 'Son propre niveau de confiance, calculé sur ses propres données.' },
  'push/subscriptions': { raison: 'Son propre abonnement push : le candidat doit pouvoir recevoir « Libre s’ouvre à toi ».' },
  'chat/unread': { raison: 'Ses propres non-lus, en identifiants de ses conversations ; le non-lu du Passage y entre (T030). Lire les messages reste fermé.' },
  'moderation/verify': { raison: 'Son propre selfie de vérification : il aide l’équipe à accueillir.' },
  'moderation/verify/code': { raison: 'Tirage de son propre code manuscrit pour le selfie (spec 012).' },
  'moderation/verify/vu': { raison: 'Marque comme vue la réponse à sa propre vérification.' },
  feedback: { raison: 'Écrire à l’équipe reste possible pour tout le monde.' },
  'feedback/mine': { raison: 'Ses propres retours et leurs réponses (#477).' },
  'feedback/mine/read': { raison: 'Marque comme lue la réponse à son propre retour.' },
  'feedback/mine/unread': { raison: 'Le point de la roue dentée pour ses propres retours.' },

  // ── Public, sans donnée de membre ──────────────────────────────────────
  features: { raison: 'Interrupteurs publics : le Passage s’en sert pour savoir s’il est ouvert.' },
  'geoloc/cities': { raison: 'Géocodage d’une ville saisie à la main (parcours d’accueil, profil), sans donnée de membre.' },
  'site-theme': { raison: 'Thème du site, public, sans donnée de membre.' },
  'stats/public': { raison: 'Statistiques publiques agrégées, déjà servies sans session.' },
  version: { raison: 'Numéro de version de l’application, public.' },
  'square/theme': { raison: 'Thème du jour de La Place, public et sans session ; route retirée avec La Place (T071).' },
  'square/presage': { raison: 'Présage de La Place, sans session ni donnée de membre ; route retirée avec La Place (T071).' },
  'square/reset': { raison: 'Remise à zéro de La Place déclenchée par le trafic, sans session ; route retirée avec La Place (T071).' },
};

/** L'ouverture qui couvre ce chemin, ou `null` si la route doit appeler `exigerAccueil`. */
export function ouvertureDe(chemin: string): Ouverture | null {
  // `hasOwn` : un chemin comme `constructor` ne doit pas trouver le prototype.
  if (Object.hasOwn(OUVERTES_AUX_CANDIDATS, chemin)) return OUVERTES_AUX_CANDIDATS[chemin];
  for (const [motif, ouverture] of Object.entries(OUVERTES_AUX_CANDIDATS)) {
    if (!motif.endsWith('/**')) continue;
    const dossier = motif.slice(0, -3);
    if (chemin === dossier || chemin.startsWith(dossier + '/')) return ouverture;
  }
  return null;
}

/**
 * Les pages qu'un candidat peut ouvrir. Le proxy renvoie vers `/passage`
 * depuis toute autre page protégée (R3) : le Passage, son propre profil et
 * ses réglages, la vérification, le parcours d'accueil, le pseudo imposé et
 * la page « en pause ».
 */
export const PREFIXES_OUVERTS = ['/passage', '/profile', '/settings', '/verify', '/bienvenue', '/pseudo', '/en-pause'] as const;

export function pageOuverteAuxCandidats(pathname: string): boolean {
  return PREFIXES_OUVERTS.some((p) => pathname === p || pathname.startsWith(p + '/'));
}
