-- Spec 014 « Le Passage ». Les tables `square_*` restent en base, sans code ;
-- leur suppression viendra dans un lot ultérieur. Leurs contenus, eux, sont
-- vidés dès maintenant (étape 11).

-- 1. Le sas (R1) : nul = candidat. Un compte créé hors de l'inscription
--    (seed, script) naît donc candidat : la garde ferme par défaut.
ALTER TABLE "users"
    ADD COLUMN "accueil_at" TIMESTAMP(3),
    ADD COLUMN "accueil_par" UUID;

-- 2. Réglages du pouce (R9). `site_config` n'a pas de @map : colonnes en
--    camelCase, entre guillemets.
ALTER TABLE "site_config"
    ADD COLUMN "passageSeuilPouce" INTEGER NOT NULL DEFAULT 5,
    ADD COLUMN "passageQuotaCooptation" INTEGER NOT NULL DEFAULT 3;

-- 3. Preuve d'un signalement venu du Passage (R8). `reports` n'a pas de @map.
ALTER TABLE "reports" ADD COLUMN "passageSnapshot" JSONB;

-- 4. Avatars (R7).
CREATE TABLE "avatars" (
    "user_id" UUID NOT NULL,
    "config" JSONB NOT NULL,
    "version" INTEGER NOT NULL DEFAULT 1,
    "phrase" VARCHAR(80),
    "updated_at" TIMESTAMP(3) NOT NULL,
    CONSTRAINT "avatars_pkey" PRIMARY KEY ("user_id")
);

ALTER TABLE "avatars" ADD CONSTRAINT "avatars_user_id_fkey"
    FOREIGN KEY ("user_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 5. Rencontres : une par paire ordonnée. Le CHECK interdit la paire inversée,
--    que l'unique seul laisserait passer en doublon.
CREATE TABLE "passage_rencontres" (
    "id" UUID NOT NULL,
    "user_a" UUID NOT NULL,
    "user_b" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    "dernier_message_at" TIMESTAMP(3),
    "lu_par_a" TIMESTAMP(3),
    "lu_par_b" TIMESTAMP(3),
    "nb_messages" INTEGER NOT NULL DEFAULT 0,
    "a_ecrit_a" BOOLEAN NOT NULL DEFAULT false,
    "a_ecrit_b" BOOLEAN NOT NULL DEFAULT false,
    CONSTRAINT "passage_rencontres_pkey" PRIMARY KEY ("id"),
    CONSTRAINT "passage_rencontres_paire_ordonnee" CHECK ("user_a" < "user_b")
);

CREATE UNIQUE INDEX "passage_rencontres_user_a_user_b_key" ON "passage_rencontres"("user_a", "user_b");
CREATE INDEX "passage_rencontres_user_b_idx" ON "passage_rencontres"("user_b");

ALTER TABLE "passage_rencontres" ADD CONSTRAINT "passage_rencontres_user_a_fkey"
    FOREIGN KEY ("user_a") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "passage_rencontres" ADD CONSTRAINT "passage_rencontres_user_b_fkey"
    FOREIGN KEY ("user_b") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 6. Mots du Passage, en clair, conservés 30 jours.
CREATE TABLE "passage_messages" (
    "id" UUID NOT NULL,
    "rencontre_id" UUID NOT NULL,
    "auteur_id" UUID NOT NULL,
    "texte" VARCHAR(280) NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "passage_messages_pkey" PRIMARY KEY ("id")
);

CREATE INDEX "passage_messages_rencontre_id_created_at_idx" ON "passage_messages"("rencontre_id", "created_at");
CREATE INDEX "passage_messages_created_at_idx" ON "passage_messages"("created_at");
CREATE INDEX "passage_messages_auteur_id_idx" ON "passage_messages"("auteur_id");

ALTER TABLE "passage_messages" ADD CONSTRAINT "passage_messages_rencontre_id_fkey"
    FOREIGN KEY ("rencontre_id") REFERENCES "passage_rencontres"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "passage_messages" ADD CONSTRAINT "passage_messages_auteur_id_fkey"
    FOREIGN KEY ("auteur_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 7. Pouces : un par donneur et par rencontre. Privés, lus par l'admin seulement.
CREATE TABLE "passage_pouces" (
    "id" UUID NOT NULL,
    "rencontre_id" UUID NOT NULL,
    "donneur_id" UUID NOT NULL,
    "receveur_id" UUID NOT NULL,
    "cooptation" BOOLEAN NOT NULL,
    "motif" TEXT,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "passage_pouces_pkey" PRIMARY KEY ("id")
);

CREATE UNIQUE INDEX "passage_pouces_rencontre_id_donneur_id_key" ON "passage_pouces"("rencontre_id", "donneur_id");
CREATE INDEX "passage_pouces_receveur_id_idx" ON "passage_pouces"("receveur_id");
CREATE INDEX "passage_pouces_donneur_id_created_at_idx" ON "passage_pouces"("donneur_id", "created_at");

ALTER TABLE "passage_pouces" ADD CONSTRAINT "passage_pouces_rencontre_id_fkey"
    FOREIGN KEY ("rencontre_id") REFERENCES "passage_rencontres"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "passage_pouces" ADD CONSTRAINT "passage_pouces_donneur_id_fkey"
    FOREIGN KEY ("donneur_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "passage_pouces" ADD CONSTRAINT "passage_pouces_receveur_id_fkey"
    FOREIGN KEY ("receveur_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 8. « Ne plus croiser » : réciproque à la lecture, sans durée.
CREATE TABLE "passage_ecarts" (
    "auteur_id" UUID NOT NULL,
    "cible_id" UUID NOT NULL,
    "created_at" TIMESTAMP(3) NOT NULL DEFAULT CURRENT_TIMESTAMP,
    CONSTRAINT "passage_ecarts_pkey" PRIMARY KEY ("auteur_id", "cible_id")
);

CREATE INDEX "passage_ecarts_cible_id_idx" ON "passage_ecarts"("cible_id");

ALTER TABLE "passage_ecarts" ADD CONSTRAINT "passage_ecarts_auteur_id_fkey"
    FOREIGN KEY ("auteur_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;
ALTER TABLE "passage_ecarts" ADD CONSTRAINT "passage_ecarts_cible_id_fkey"
    FOREIGN KEY ("cible_id") REFERENCES "users"("id") ON DELETE CASCADE ON UPDATE CASCADE;

-- 9. Décision opérateur (R2) : un compte confirmé de plus de 30 jours est
--    réputé accueilli ; les plus récents deviennent candidats. Un compte jamais
--    confirmé n'a jamais été membre : il reste candidat, sinon un compte dormant
--    contournerait le sas (V8). Ne touche que les lignes encore nulles :
--    idempotent. `accueil_par` reste nul (= migration).
UPDATE "users" SET "accueil_at" = now()
WHERE "createdAt" < now() - interval '30 days' AND "emailVerified" IS NOT NULL AND "accueil_at" IS NULL;

-- 10. Interrupteurs : on ne réécrit RIEN. Cette migration s'applique sur la
--     base partagée dès la prévisualisation, alors que `main` lit encore
--     `square` : réécrire `square` en `passage` rallumerait La Place en
--     production avant le merge, puis livrerait le Passage éteint. La valeur
--     `square` reste dans la liste, ignorée par le nouveau code (`FEATURES`
--     ne la connaît plus) ; `passage`, absent, naît allumé.

-- 11. Décision opérateur (V10) : La Place n'a plus de code, donc plus aucune
--     règle d'effacement, et la politique de confidentialité ne la nomme plus.
--     Ses contenus partent ici. Attention : la migration s'applique sur la base
--     partagée dès la prévisualisation, et vide donc La Place servie par `main`
--     avant le merge. C'est voulu.
DELETE FROM "square_message_reports";
DELETE FROM "square_reactions";
DELETE FROM "square_messages";
