/**
 * Tests — le Passage dans les CGU et la politique de confidentialité (spec 014, T075).
 *
 * Corollaire de #328 : chaque promesse de la copie est adossée au code. La
 * durée vient de la règle de purge, la copie jointe à un signalement disparaît
 * avec lui, et l'accueil automatique ne fait qu'ouvrir.
 */
import { describe, it, expect } from 'vitest';
import { render, screen } from '@testing-library/react';
import { readFileSync } from 'node:fs';
import { join } from 'node:path';
import CGU from '@/app/(legal)/cgu/page';
import Confidentialite from '@/app/(legal)/confidentialite/page';
import { regle } from '@/lib/retention/regles';

const read = (p: string) => readFileSync(join(process.cwd(), p), 'utf8');
const JOURS = regle('messagesPassage').jours;

describe('le Passage dans les pages légales', () => {
  it('CGU : une section dit que les mots ne sont pas chiffrés, leur durée et la lecture sur signalement', () => {
    const { container } = render(<CGU />);
    expect(screen.getByRole('heading', { name: '9.2 Le Passage' })).toBeInTheDocument();
    const texte = container.textContent ?? '';
    expect(texte).toContain(`pendant ${JOURS} jours après leur envoi`);
    expect(texte).toMatch(/peut lire leurs derniers\s+échanges/);
    expect(texte).toMatch(/n.est visible que de\s+l.équipe/);
    expect(texte).toMatch(/accordé automatiquement à un compte confirmé/);
    expect(texte).toMatch(/L.application ne refuse jamais un\s+accueil/);
    expect(texte).not.toMatch(/Carré/);
  });

  it('Confidentialité : le Passage en clair, l’avatar, les pouces et l’accueil, jamais refusé par l’application', () => {
    const { container } = render(<Confidentialite />);
    const texte = container.textContent ?? '';
    expect(texte).toMatch(/Le Passage, lui, n.est pas chiffré/);
    expect(texte).toContain(`pendant ${JOURS} jours, puis effacés`);
    expect(texte).toMatch(/Pouces donnés après un échange au Passage, visibles de l.équipe seulement/);
    expect(texte).toMatch(/Elle ne refuse jamais un accueil/);
    expect(texte).not.toMatch(/toujours décidé par une personne/);
    expect(texte).not.toMatch(/Carré/);
  });

  it('la copie jointe à un signalement suit la purge des signalements', () => {
    expect(read('src/app/api/passage/signalements/route.ts')).toMatch(/passageSnapshot/);
    expect(read('src/lib/retention/purge.ts')).toMatch(/db\.report\.deleteMany/);
  });

  it('l’accueil est un geste d’admin, journalisé avec son auteur', () => {
    expect(read('src/app/api/admin/membres/[id]/accueil/route.ts')).toMatch(/requireAdmin\(/);
    expect(read('src/lib/moderation/gestes.ts')).toMatch(/accueilPar/);
  });
});
