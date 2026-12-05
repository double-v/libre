-- Jeu de démonstration du Passage (spec 014) : E2E et captures de pixels.
--
-- Comptes factices (domaine réservé .test), aucune donnée réelle. À charger
-- dans une base **jetable** seulement, après `prisma migrate deploy` :
--   docker exec -i <conteneur> psql -v ON_ERROR_STOP=1 -U libre -d <base> < prisma/seed-passage-014.sql
-- Le premier bloc refuse toute base dont le nom ne dit pas qu'elle est
-- jetable : jamais Neon, jamais la production.
--
-- Les identifiants sont fixes : `tests/e2e/passage-aide.ts` les reprend.
-- Personne ne déclare de genre recherché : tout le monde se croise, et les
-- paliers ne dépendent que des positions (Paris, puis de plus en plus loin).
DO $$ BEGIN
  IF current_database() !~ '(test|pixels|e2e|demo|local)' THEN
    RAISE EXCEPTION 'seed-passage-014 refusé : la base « % » n’est pas une base jetable.', current_database();
  END IF;
END $$;

CREATE OR REPLACE FUNCTION passage_compte(p_id uuid, p_pseudo text, p_role text, p_cree timestamptz, p_accueil timestamptz, p_etape int, p_lat float8, p_lng float8) RETURNS void AS $$
BEGIN
  INSERT INTO users (id, email, "normalizedEmail", "emailVerified", "displayName", role, "createdAt", "isVerified", "isBanned", "lastActive", last_seen_at, accueil_at)
  VALUES (p_id, lower(p_pseudo) || '@passage.test', lower(p_pseudo) || '@passage.test', p_cree, p_pseudo, p_role, p_cree, false, false, now(), current_date, p_accueil);
  INSERT INTO profiles ("userId", orientation, "relationshipType", interests, photos, "onboardingStep", last_known_lat, last_known_lng, "updatedAt")
  VALUES (p_id, '{}', '{}', '{}', '{}', p_etape, p_lat, p_lng, now());
END $$ LANGUAGE plpgsql;

-- Les comptes qu'on pilote.
SELECT passage_compte('00000000-0000-4000-8014-000000000001', 'Accueillie', 'USER', now() - interval '1 year', now() - interval '11 months', 3, 48.8566, 2.3522);
SELECT passage_compte('00000000-0000-4000-8014-000000000002', 'Candidate',  'USER', now() - interval '2 days',  null, 3, 48.8566, 2.3522);
SELECT passage_compte('00000000-0000-4000-8014-000000000003', 'EnParcours', 'USER', now() - interval '1 hour',  null, 0, 48.8566, 2.3522);
-- L'équipe, et une seconde candidate que l'E2E de l'admin accueille (Q6).
SELECT passage_compte('00000000-0000-4000-8014-000000000004', 'Equipe',     'ADMIN', now() - interval '2 years', now() - interval '2 years', 3, 45.7640, 4.8357);
SELECT passage_compte('00000000-0000-4000-8014-000000000005', 'Arrivante',  'USER', now() - interval '3 days',  null, 3, 48.8566, 2.3522);

-- Les voisins, accueillis, du plus proche au plus lointain.
SELECT passage_compte('00000000-0000-4000-8014-000000000010', 'Ciboulette', 'USER', now() - interval '6 months', now() - interval '6 months', 3, 48.8566, 2.3522);
SELECT passage_compte('00000000-0000-4000-8014-000000000011', 'Pivoine',    'USER', now() - interval '5 months', now() - interval '5 months', 3, 48.8570, 2.3530);
SELECT passage_compte('00000000-0000-4000-8014-000000000012', 'Noisette',   'USER', now() - interval '4 months', now() - interval '4 months', 3, 48.8800, 2.3300);
SELECT passage_compte('00000000-0000-4000-8014-000000000013', 'Romarin',    'USER', now() - interval '4 months', now() - interval '4 months', 3, 48.8000, 2.1300);
SELECT passage_compte('00000000-0000-4000-8014-000000000014', 'Capucine',   'USER', now() - interval '3 months', now() - interval '3 months', 3, 49.0500, 2.1000);
SELECT passage_compte('00000000-0000-4000-8014-000000000015', 'Mirabelle',  'USER', now() - interval '3 months', now() - interval '3 months', 3, 47.3900, 0.6900);
SELECT passage_compte('00000000-0000-4000-8014-000000000016', 'Basilic',    'USER', now() - interval '2 months', now() - interval '2 months', 3, 43.2965, 5.3698);

-- Une rencontre au seuil du pouce (Q5) : cinq mots, au moins un de chaque
-- côté, le dernier de Romarin, pas encore lu par Accueillie. Paire ordonnée :
-- user_a < user_b, comme l'impose la contrainte.
INSERT INTO passage_rencontres (id, user_a, user_b, created_at, dernier_message_at, lu_par_a, lu_par_b, nb_messages, a_ecrit_a, a_ecrit_b)
VALUES ('00000000-0000-4000-8014-0000000000a1', '00000000-0000-4000-8014-000000000001', '00000000-0000-4000-8014-000000000013',
        date_trunc('second', now()) - interval '1 day', date_trunc('second', now()) - interval '1 minute', null,
        date_trunc('second', now()) - interval '1 minute', 5, true, true);
-- `id` sans défaut en base : Prisma le tire côté client.
INSERT INTO passage_messages (id, rencontre_id, auteur_id, texte, created_at) VALUES
  (gen_random_uuid(), '00000000-0000-4000-8014-0000000000a1', '00000000-0000-4000-8014-000000000013', 'Bonsoir, belle rue ce soir.',             date_trunc('second', now()) - interval '5 minutes'),
  (gen_random_uuid(), '00000000-0000-4000-8014-0000000000a1', '00000000-0000-4000-8014-000000000001', 'Bonsoir ! Oui, la lumière est douce.',     date_trunc('second', now()) - interval '4 minutes'),
  (gen_random_uuid(), '00000000-0000-4000-8014-0000000000a1', '00000000-0000-4000-8014-000000000013', 'Tu te promènes souvent par ici ?',         date_trunc('second', now()) - interval '3 minutes'),
  (gen_random_uuid(), '00000000-0000-4000-8014-0000000000a1', '00000000-0000-4000-8014-000000000001', 'Le soir surtout, après le travail.',       date_trunc('second', now()) - interval '2 minutes'),
  (gen_random_uuid(), '00000000-0000-4000-8014-0000000000a1', '00000000-0000-4000-8014-000000000013', 'Alors on se recroisera, avec plaisir.',    date_trunc('second', now()) - interval '1 minute');

DROP FUNCTION passage_compte(uuid, text, text, timestamptz, timestamptz, int, float8, float8);
