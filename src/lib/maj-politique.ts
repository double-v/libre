/**
 * Mise à jour de la politique et des CGU annoncée en décembre 2026 (spec 013).
 *
 * Nos textes promettent un préavis de 15 jours : la date vit ici, lue à la
 * fois par le bandeau, par la politique et par l'observation des connexions,
 * pour que rien ne commence avant ce qui est annoncé. Si la mise en ligne
 * glisse, c'est cette date qu'on recule.
 */
export const INDICES_CONNEXION_A_PARTIR_DU = new Date('2027-01-08T00:00:00+01:00');

export const DATE_INDICES_CONNEXION = INDICES_CONNEXION_A_PARTIR_DU.toLocaleDateString('fr-FR', {
  day: 'numeric', month: 'long', year: 'numeric', timeZone: 'Europe/Paris',
});
