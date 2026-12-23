/**
 * Bandeau de mise à jour de la politique de confidentialité (§13) : une
 * information, fermée pour de bon sur l'appareil, éteinte un mois après.
 */
import { describe, it, expect, beforeEach } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import PolitiqueMajBanner, { COPY_POLITIQUE_MAJ, MAJ_POLITIQUE } from '../PolitiqueMajBanner';
import { DATE_INDICES_CONNEXION } from '@/lib/maj-politique';

const AVANT = new Date('2026-12-20T10:00:00Z');

beforeEach(() => localStorage.clear());

describe('PolitiqueMajBanner', () => {
  it('annonce la mise à jour, avec un lien vers la politique', async () => {
    render(<PolitiqueMajBanner maintenant={AVANT} />);
    const region = await screen.findByRole('region', { name: 'Mise à jour de la politique de confidentialité et des CGU' });
    expect(region).toHaveTextContent(COPY_POLITIQUE_MAJ.texte);
    expect(screen.getByRole('link', { name: COPY_POLITIQUE_MAJ.lien })).toHaveAttribute('href', '/confidentialite');
    expect(screen.getByRole('link', { name: COPY_POLITIQUE_MAJ.lienCgu })).toHaveAttribute('href', '/cgu');
  });

  it('fermé, il ne revient plus sur cet appareil', async () => {
    const { unmount } = render(<PolitiqueMajBanner maintenant={AVANT} />);
    fireEvent.click(await screen.findByRole('button', { name: COPY_POLITIQUE_MAJ.fermer }));
    expect(screen.queryByRole('region')).toBeNull();
    expect(localStorage.getItem(MAJ_POLITIQUE.cle)).toBe('1');
    unmount();
    render(<PolitiqueMajBanner maintenant={AVANT} />);
    await waitFor(() => expect(screen.queryByRole('region')).toBeNull());
  });

  it('passé la date de fin, il ne s’affiche plus', async () => {
    render(<PolitiqueMajBanner maintenant={MAJ_POLITIQUE.jusquAu} />);
    await waitFor(() => expect(screen.queryByRole('region')).toBeNull());
  });

  it('annonce la date d’entrée en vigueur, celle que le code respecte, et aucun autre chiffre', () => {
    expect(DATE_INDICES_CONNEXION).toBe('8 janvier 2027');
    expect(COPY_POLITIQUE_MAJ.texte).toContain(`À partir du ${DATE_INDICES_CONNEXION}`);
    expect(COPY_POLITIQUE_MAJ.texte.replace(DATE_INDICES_CONNEXION, '')).not.toMatch(/\d/);
  });
});
