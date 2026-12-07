// @vitest-environment node
/**
 * Le sas du Passage (spec 014, R3, P1/P2) : garde de fichiers.
 *
 * Chaque route de `src/app/api` doit avoir pris une décision explicite sur
 * les candidats : soit elle appelle `await exigerAccueil(`, soit elle figure
 * dans `OUVERTES_AUX_CANDIDATS` avec sa raison. Une route ajoutée plus tard
 * sans décision fait échouer ce test : pour une frontière d'accès, l'oubli
 * est une faille, et un tableau tenu à la main ne détecte rien.
 *
 * On lit le code sans ses commentaires : une garde commentée n'est pas une
 * garde. Le dernier bloc prouve que la vérification mord, sur des routes
 * factices.
 */
import { describe, it, expect } from 'vitest';
import { readdirSync, readFileSync } from 'fs';
import path from 'path';
import { OUVERTES_AUX_CANDIDATS, ouvertureDe } from '@/lib/passage/acces';

const RACINE = path.resolve(__dirname, '../app/api');

type Route = { chemin: string; source: string };

function routesDuDepot(dossier = RACINE): Route[] {
  const out: Route[] = [];
  for (const e of readdirSync(dossier, { withFileTypes: true })) {
    const p = path.join(dossier, e.name);
    if (e.isDirectory()) {
      if (e.name === '__tests__') continue;
      out.push(...routesDuDepot(p));
    } else if (e.name === 'route.ts') {
      out.push({ chemin: path.relative(RACINE, dossier).split(path.sep).join('/'), source: readFileSync(p, 'utf8') });
    }
  }
  return out;
}

/** Retire les commentaires `//` et `/* … *\/` (assez fidèle pour du code de route). */
function sansCommentaires(source: string): string {
  return source.replace(/\/\*[\s\S]*?\*\//g, '').replace(/(^|[^:'"`\\])\/\/.*$/gm, '$1');
}

const APPEL_GARDE = /await\s+exigerAccueil\(/;

/** Les problèmes d'un lot de routes : vide = chaque route a décidé. */
function analyser(routes: Route[]): string[] {
  const problemes: string[] = [];
  for (const { chemin, source } of routes) {
    const code = sansCommentaires(source);
    const garde = APPEL_GARDE.test(code);
    const ouverture = ouvertureDe(chemin);
    if (!garde && !ouverture) problemes.push(`${chemin} : aucune décision (ni exigerAccueil, ni OUVERTES_AUX_CANDIDATS)`);
    if (garde && ouverture) problemes.push(`${chemin} : contradiction (gardée et déclarée ouverte)`);
    if (ouverture?.exige && !code.includes(ouverture.exige)) {
      problemes.push(`${chemin} : déclarée ouverte à condition d'appeler ${ouverture.exige}, qui manque`);
    }
  }
  return problemes;
}

const ROUTES = routesDuDepot();

describe('sas du Passage : chaque route API décide pour les candidats', () => {
  it('trouve les routes, y compris les segments dynamiques', () => {
    expect(ROUTES.length).toBeGreaterThan(80);
    expect(ROUTES.some((r) => r.chemin.includes('['))).toBe(true);
  });

  it('aucune route sans décision, aucune contradiction', () => {
    expect(analyser(ROUTES)).toEqual([]);
  });

  it('chaque ouverture porte une raison écrite', () => {
    for (const [motif, { raison }] of Object.entries(OUVERTES_AUX_CANDIDATS)) {
      expect(raison.trim().length, motif).toBeGreaterThanOrEqual(20);
    }
  });

  it('aucune ouverture exacte ne vise une route disparue', () => {
    const chemins = new Set(ROUTES.map((r) => r.chemin));
    const perimees = Object.keys(OUVERTES_AUX_CANDIDATS).filter((m) => !m.endsWith('/**') && !chemins.has(m));
    expect(perimees).toEqual([]);
  });

  it('les routes fermées par la spec appellent bien la garde', () => {
    const fermees = ['discover', 'likes', 'matches', 'chat/[conversationId]', 'chat/[conversationId]/messages', 'users/[id]', 'geoloc/nearby', 'geoloc/crossings', 'circle/contacts'];
    for (const chemin of fermees) {
      const r = ROUTES.find((x) => x.chemin === chemin);
      expect(r, chemin).toBeDefined();
      expect(APPEL_GARDE.test(sansCommentaires(r!.source)), chemin).toBe(true);
      expect(ouvertureDe(chemin), chemin).toBeNull();
    }
  });

  it('se protéger reste possible : bloquer et signaler sont ouverts', () => {
    expect(ouvertureDe('blocks')).not.toBeNull();
    expect(ouvertureDe('moderation/report')).not.toBeNull();
  });
});

describe('la garde mord (routes factices)', () => {
  const GET = 'export async function GET() { return new Response(null); }';

  it('une route nouvelle sans décision est signalée', () => {
    expect(analyser([{ chemin: 'factice/inventee', source: GET }])).toEqual([
      'factice/inventee : aucune décision (ni exigerAccueil, ni OUVERTES_AUX_CANDIDATS)',
    ]);
  });

  it('une route nouvelle sous un segment dynamique aussi', () => {
    expect(analyser([{ chemin: 'factice/[id]/sous', source: GET }])).toHaveLength(1);
  });

  it('une garde en commentaire ne compte pas', () => {
    const source = `// const refus = await exigerAccueil(id);\n/* await exigerAccueil(id) */\n${GET}`;
    expect(analyser([{ chemin: 'factice/commentee', source }])).toHaveLength(1);
  });

  it('une garde appelée passe', () => {
    const source = `export async function GET() { const refus = await exigerAccueil('x'); if (refus) return refus; return new Response(null); }`;
    expect(analyser([{ chemin: 'factice/gardee', source }])).toEqual([]);
  });

  it('une route admin sans requireAdmin est signalée', () => {
    expect(analyser([{ chemin: 'admin/factice', source: GET }])).toHaveLength(1);
  });
});
