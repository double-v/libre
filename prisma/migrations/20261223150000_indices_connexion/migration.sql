-- Spec 013 (#563) : pays de connexion et pays de la ville. Additif seulement :
-- le code en production avant ce lot ignore ces deux colonnes.
ALTER TABLE "users" ADD COLUMN "pays_connexion_vus" TEXT[] NOT NULL DEFAULT ARRAY[]::TEXT[];
ALTER TABLE "profiles" ADD COLUMN "pays_ville" CHAR(2);

-- Profils existants : les boîtes de `src/lib/connexion/territoires.ts` à cette
-- date. Hors de France, le nom du pays n'a pas été gardé : la valeur reste nulle
-- jusqu'à la prochaine position.
UPDATE "profiles" SET "pays_ville" = 'FR'
WHERE (last_known_lat BETWEEN 49.9 AND 51.15 AND last_known_lng BETWEEN 1.4 AND 4.25) -- Nord et Pas-de-Calais
  OR (last_known_lat BETWEEN 49.7 AND 50.2 AND last_known_lng BETWEEN 4.2 AND 4.95) -- Pointe des Ardennes
  OR (last_known_lat BETWEEN 47.4 AND 50.1 AND last_known_lng BETWEEN -5.3 AND 5.9) -- Moitié nord
  OR (last_known_lat BETWEEN 47.4 AND 49.55 AND last_known_lng BETWEEN 5.8 AND 8.3) -- Lorraine et Alsace
  OR (last_known_lat BETWEEN 46.7 AND 47.5 AND last_known_lng BETWEEN -4 AND 6.7) -- Franche-Comté
  OR (last_known_lat BETWEEN 45 AND 46.75 AND last_known_lng BETWEEN -3 AND 6.1) -- Centre-ouest et Jura
  OR (last_known_lat BETWEEN 46.1 AND 46.45 AND last_known_lng BETWEEN 6.2 AND 6.85) -- Chablais
  OR (last_known_lat BETWEEN 43.9 AND 46.17 AND last_known_lng BETWEEN -2 AND 7.05) -- Savoie et Rhône
  OR (last_known_lat BETWEEN 42.95 AND 45 AND last_known_lng BETWEEN -1.85 AND 7.15) -- Sud
  OR (last_known_lat BETWEEN 43.4 AND 44.4 AND last_known_lng BETWEEN 6.9 AND 7.55) -- Alpes-Maritimes
  OR (last_known_lat BETWEEN 42.6 AND 43.1 AND last_known_lng BETWEEN -0.7 AND 3.25) -- Pyrénées
  OR (last_known_lat BETWEEN 42.3 AND 42.7 AND last_known_lng BETWEEN 1.7 AND 3.25) -- Roussillon et Cerdagne
  OR (last_known_lat BETWEEN 41.3 AND 43.1 AND last_known_lng BETWEEN 8.5 AND 9.6) -- Corse
  OR (last_known_lat BETWEEN 15.8 AND 16.6 AND last_known_lng BETWEEN -61.9 AND -60.9) -- Guadeloupe
  OR (last_known_lat BETWEEN 14.35 AND 14.95 AND last_known_lng BETWEEN -61.3 AND -60.75) -- Martinique
  OR (last_known_lat BETWEEN 2 AND 5.9 AND last_known_lng BETWEEN -54.7 AND -51.5) -- Guyane
  OR (last_known_lat BETWEEN -21.5 AND -20.8 AND last_known_lng BETWEEN 55.1 AND 55.95) -- La Réunion
  OR (last_known_lat BETWEEN -13.1 AND -12.55 AND last_known_lng BETWEEN 44.95 AND 45.4) -- Mayotte
  OR (last_known_lat BETWEEN 46.7 AND 47.2 AND last_known_lng BETWEEN -56.5 AND -56.1) -- Saint-Pierre-et-Miquelon
  OR (last_known_lat BETWEEN 17.85 AND 18 AND last_known_lng BETWEEN -62.95 AND -62.75) -- Saint-Barthélemy
  OR (last_known_lat BETWEEN 18 AND 18.15 AND last_known_lng BETWEEN -63.2 AND -62.95) -- Saint-Martin
  OR (last_known_lat BETWEEN -14.45 AND -13.15 AND last_known_lng BETWEEN -178.25 AND -176.05) -- Wallis-et-Futuna
  OR (last_known_lat BETWEEN -28 AND -7.7 AND last_known_lng BETWEEN -155 AND -134) -- Polynésie française
  OR (last_known_lat BETWEEN -23 AND -19.3 AND last_known_lng BETWEEN 163 AND 168.5) -- Nouvelle-Calédonie
  OR (last_known_lat BETWEEN -50.2 AND -48.4 AND last_known_lng BETWEEN 68.4 AND 70.7) -- Kerguelen
  OR (last_known_lat BETWEEN -46.6 AND -45.9 AND last_known_lng BETWEEN 50 AND 52.5) -- Crozet
  OR (last_known_lat BETWEEN -38.9 AND -37.7 AND last_known_lng BETWEEN 77.4 AND 77.7) -- Saint-Paul et Amsterdam
;
