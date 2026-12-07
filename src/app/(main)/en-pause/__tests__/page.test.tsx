/**
 * La page « en pause » (#418), et la phrase d'attente du candidat quand le
 * Passage est coupé (spec 014, US7-2).
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { COPY_EN_PAUSE } from '@/lib/features';

const statut = vi.hoisted(() => ({ candidat: false }));
vi.mock('@/hooks/useUnread', () => ({ useUnread: () => ({ candidat: statut.candidat }) }));

const { default: EnPausePage } = await import('../page');

afterEach(() => {
  statut.candidat = false;
});

describe('/en-pause', () => {
  it('un membre lit la copie commune et retourne à Découvrir', () => {
    render(<EnPausePage />);
    expect(screen.getByText(COPY_EN_PAUSE.membre)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Retour à Découvrir' })).toHaveAttribute('href', '/discover');
  });

  it('un candidat lit que son inscription tient, et va vers son profil, pas vers Découvrir', () => {
    statut.candidat = true;
    render(<EnPausePage />);
    expect(screen.getByText(COPY_EN_PAUSE.candidat)).toBeInTheDocument();
    expect(screen.getByRole('link', { name: 'Remplir mon profil' })).toHaveAttribute('href', '/profile');
    expect(screen.queryByRole('link', { name: /Découvrir/ })).toBeNull();
  });

  it('aucune copie ne nomme l’admin ni ne donne de chiffre', () => {
    for (const phrase of Object.values(COPY_EN_PAUSE)) {
      expect(phrase).not.toMatch(/admin|désactiv|\d/i);
      expect(phrase).not.toMatch(/accueilli/);
    }
  });
});
