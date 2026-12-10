-- Écarts et blocages hérités par un nouveau compte du même appareil.
-- Additive, avec valeur par défaut : le code de `main` l'ignore sans risque.
-- Une ligne héritée n'est pas un geste de son auteur : elle sort de son
-- export, et une décision « rien à signaler » sur le nouveau compte l'efface.
ALTER TABLE "blocks" ADD COLUMN "herite" BOOLEAN NOT NULL DEFAULT false;
ALTER TABLE "passage_ecarts" ADD COLUMN "herite" BOOLEAN NOT NULL DEFAULT false;
