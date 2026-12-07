/**
 * Nom du canal de présence du Passage (spec 014, R6), partagé par la route
 * d'autorisation et le hook client. Sans dépendance serveur : le navigateur
 * l'importe aussi. La route n'accepte que ce nom exact parmi les `presence-*`.
 */
export const CANAL_PRESENCE_PASSAGE = 'presence-passage';
