/**
 * La copie du Passage côté membre (spec 014, FR-044) : les refus du serveur
 * traduits en phrases complètes, et les quelques phrases fixes de la scène.
 *
 * Les routes ne renvoient qu'un code (`{ error: '<code>' }`) : la phrase vit
 * ici, en un seul endroit, pour que la scène, le panneau et la boîte parlent
 * de la même voix. Aucune phrase ne promet ce que le code ne fait pas, et
 * aucune ne contient de chiffre qui renseignerait sur les autres.
 */

import { COPY_EN_PAUSE } from '@/lib/features';

/** Ce que l'interface sait d'un refus : le code, et le motif d'un message refusé. */
export type Refus = { code: string; motif?: string; statut: number };

const PHRASES_MESSAGE: Readonly<Record<string, string>> = Object.freeze({
  mot: 'Ton mot contient une expression que le Passage n’accepte pas. Reformule-le, puis renvoie-le.',
  contact:
    'Ton mot semble contenir un moyen de te joindre ailleurs (numéro, adresse, lien ou réseau). Au Passage, on se parle d’abord ici.',
  longueur: 'Ton mot dépasse 280 caractères. Raccourcis-le un peu, puis renvoie-le.',
  attente: 'Attends sa réponse avant de lui écrire à nouveau.',
});

const PHRASES: Readonly<Record<string, string>> = Object.freeze({
  exclu: 'Ton accès au Passage est suspendu pour le moment. Tu peux toujours écrire à l’équipe depuis les paramètres.',
  introuvable: 'Cette personne n’est plus dans ton Passage. Ton geste n’a pas été transmis.',
  rate_limited: 'Tu as fait beaucoup de gestes en peu de temps. Attends un moment avant de recommencer.',
  trop_tot: 'Ce geste s’ouvre quand vous avez échangé un peu plus, chacun de votre côté.',
  deja_donne: 'Tu as déjà fait ce geste pour cette rencontre.',
  // Membre en retrait (spec 006) : une invitation, jamais un soupçon (`retrait.ts`).
  verification_requise:
    'Pour écrire au Passage, fais d’abord vérifier ton profil. Un selfie avec un code écrit à la main suffit, depuis tes paramètres.',
  // Passage coupé pendant la visite : la copie unique de la pause (#418).
  feature_disabled: COPY_EN_PAUSE.membre,
});

const PHRASE_PAR_DEFAUT = 'Ton geste n’a pas pu aboutir. Vérifie ta connexion, puis réessaie.';

/** La phrase à montrer pour un refus. Un code inconnu donne la phrase générale, jamais le code brut. */
export function phraseDuRefus(refus: Refus | null | undefined): string {
  if (!refus) return PHRASE_PAR_DEFAUT;
  if (refus.code === 'message_refuse') return PHRASES_MESSAGE[refus.motif ?? ''] ?? PHRASES_MESSAGE.mot;
  if (refus.statut === 429) return PHRASES.rate_limited;
  return PHRASES[refus.code] ?? PHRASE_PAR_DEFAUT;
}

/** Lit le refus d'une réponse non `ok`, sans jamais lever : un corps illisible reste un refus. */
export async function lireRefus(res: Response): Promise<Refus> {
  try {
    const corps = (await res.json()) as { error?: unknown; motif?: unknown } | null;
    return {
      code: typeof corps?.error === 'string' ? corps.error : '',
      motif: typeof corps?.motif === 'string' ? corps.motif : undefined,
      statut: res.status,
    };
  } catch {
    return { code: '', statut: res.status };
  }
}

/** Les noms des quartiers, dans l'ordre de la rue. Aucun ne dit de distance chiffrée. */
export const NOMS_QUARTIERS = Object.freeze({
  tout_pres: 'Tout près',
  ville: 'Dans ta ville',
  departement: 'Ton département',
  region: 'Ta région',
  plus_loin: 'Plus loin',
} as const);

/**
 * La phrase du HUD et le libellé des points, par quartier. Les noms de plaque
 * (« Dans ta ville », « Ton département ») ne s'insèrent pas dans une phrase :
 * « le quartier « Ton département » » se lisait mal, à l'écran comme au
 * lecteur d'écran.
 */
export const PHRASES_QUARTIERS = Object.freeze({
  tout_pres: 'Ici, les personnes que tu croises habitent tout près de chez toi.',
  ville: 'Ici, les personnes que tu croises habitent dans ta ville.',
  departement: 'Ici, les personnes que tu croises habitent dans ton département.',
  region: 'Ici, les personnes que tu croises habitent dans ta région.',
  plus_loin: 'Ici, les personnes que tu croises habitent plus loin de chez toi.',
} as const satisfies Record<keyof typeof NOMS_QUARTIERS, string>);

export const ALLER_QUARTIERS = Object.freeze({
  tout_pres: 'Aller tout près de chez toi',
  ville: 'Aller dans ta ville',
  departement: 'Aller dans ton département',
  region: 'Aller dans ta région',
  plus_loin: 'Aller plus loin',
} as const satisfies Record<keyof typeof NOMS_QUARTIERS, string>);

/** La légende sous la scène. */
export const LEGENDE_PASSAGE =
  'Plus tu avances, plus les personnes croisées habitent loin de toi. Celles qui se reposent restent au Passage : laisse-leur un mot, elles le trouveront en revenant.';

/** Le Passage vide : jamais d'écran d'erreur, une invitation. */
export const PASSAGE_VIDE =
  'Le Passage est calme pour l’instant. Reviens un peu plus tard : de nouvelles personnes s’y promènent chaque jour.';

/** Les motifs de signalement proposés au Passage (les valeurs sont celles de `reportSchema`). */
export const MOTIFS_SIGNALEMENT = Object.freeze([
  { value: 'harassment', label: 'Des propos blessants ou insistants' },
  { value: 'scam', label: 'Une demande d’argent ou de contact ailleurs' },
  { value: 'inappropriate', label: 'Un avatar, un pseudo ou un mot choquant' },
  { value: 'minor', label: 'Cette personne semble avoir moins de 18 ans' },
  { value: 'other', label: 'Autre chose' },
] as const);

/**
 * L'accueil du candidat (spec 014, US3) : ce qu'il peut faire tout de suite,
 * et ce qui vient ensuite. Sans délai ni chiffre (US3-3), sans accord de
 * genre : « après ton accueil », jamais « une fois accueilli·e ».
 */
export const ACCUEIL_CANDIDAT = Object.freeze({
  titre: 'Bienvenue au Passage.',
  texte:
    'Ici, tout commence par une promenade : laisse un mot aux personnes que tu croises, et compose ton avatar. Le reste de Libre s’ouvre ensuite : l’équipe accueille chaque nouvelle arrivée, à la main. Tu peux remplir ton profil dès maintenant.',
});

/**
 * La phrase douce d'une section fermée au candidat (`/passage?ferme=<section>`,
 * posé par le proxy). Découvrir n'en a pas : c'est la page d'arrivée par
 * défaut (connexion, fin du parcours d'accueil), pas un choix du membre, et
 * l'accueil du candidat dit déjà ce qui s'ouvre ensuite.
 */
const PHRASES_FERMEES: Readonly<Record<string, string>> = Object.freeze({
  messages: 'La messagerie s’ouvre après ton accueil par l’équipe. En attendant, c’est ici, au Passage, qu’on se parle.',
  crossings: 'Les Croisements s’ouvrent après ton accueil par l’équipe. En attendant, c’est ici, au Passage, qu’on se croise.',
});
// Une conversation et l'ancienne page des matches mènent à la messagerie.
const ALIAS_FERMEES: Readonly<Record<string, string>> = Object.freeze({ chat: 'messages', matches: 'messages' });
const SANS_PHRASE: ReadonlySet<string> = new Set(['', 'discover', 'nearby']);
const PHRASE_FERMEE_GENERALE = 'Cette partie de Libre s’ouvre après ton accueil par l’équipe. En attendant, tout commence ici, au Passage.';

/**
 * La phrase pour une section fermée, ou `null`. La valeur de l'URL ne
 * s'affiche jamais telle quelle : une section inconnue reçoit la phrase
 * générale.
 */
export function phraseSectionFermee(section: string | null | undefined): string | null {
  if (section === null || section === undefined) return null;
  const cle = Object.hasOwn(ALIAS_FERMEES, section) ? ALIAS_FERMEES[section] : section;
  if (SANS_PHRASE.has(cle)) return null;
  return Object.hasOwn(PHRASES_FERMEES, cle) ? PHRASES_FERMEES[cle] : PHRASE_FERMEE_GENERALE;
}
