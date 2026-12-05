import { regle } from '@/lib/retention/regles';

/**
 * La mention de transparence du panneau de rencontre (spec 014, FR-025).
 *
 * Les mots du Passage sont en clair côté serveur : c'est ce qui permet de
 * copier les derniers échanges dans un signalement. La phrase le dit sans
 * détour, et la durée vient de la règle de purge : si la règle change, la
 * mention suit. C'est le seul endroit où le Passage parle de chiffrement
 * (garde : `src/__tests__/promesse-chiffrement.test.ts`), et sans comparaison
 * avec les Messages, que l'escrow rend lisibles par le service (#337).
 */
export const MENTION_PASSAGE =
  `Les mots du Passage ne sont pas chiffrés de bout en bout. ` +
  `Ils sont conservés en clair sur nos serveurs pendant ${regle('messagesPassage').jours} jours, ` +
  `et l’équipe de Libre peut les lire si l’un de vous signale l’autre.`;
