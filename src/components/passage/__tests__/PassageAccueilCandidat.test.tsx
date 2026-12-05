/**
 * L'accueil du candidat au Passage (spec 014, T046) : la phrase d'accueil
 * toujours, la phrase douce seulement après un renvoi du proxy.
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen } from '@testing-library/react';
import { ACCUEIL_CANDIDAT, phraseSectionFermee } from '@/lib/passage/copie';

const params = vi.hoisted(() => ({ valeur: new URLSearchParams() }));
vi.mock('next/navigation', () => ({ useSearchParams: () => params.valeur }));

const { default: PassageAccueilCandidat } = await import('../PassageAccueilCandidat');

afterEach(() => {
  params.valeur = new URLSearchParams();
});

describe('<PassageAccueilCandidat />', () => {
  it('sans renvoi : le titre et le texte d’accueil, sans annonce', () => {
    render(<PassageAccueilCandidat />);
    // `textContent` brut : la normalisation de Testing Library écraserait les espaces insécables.
    expect(screen.getByRole('region', { name: ACCUEIL_CANDIDAT.titre }).textContent).toContain(ACCUEIL_CANDIDAT.texte);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('renvoyé depuis une conversation : la phrase de la messagerie, annoncée', () => {
    params.valeur = new URLSearchParams('ferme=chat');
    render(<PassageAccueilCandidat />);
    expect(screen.getByRole('status')).toHaveTextContent(phraseSectionFermee('messages')!);
  });

  it('renvoyé depuis Découvrir : pas de phrase de refus, l’accueil suffit', () => {
    params.valeur = new URLSearchParams('ferme=discover');
    render(<PassageAccueilCandidat />);
    expect(screen.queryByRole('status')).toBeNull();
  });

  it('la valeur de l’URL ne s’affiche jamais', () => {
    params.valeur = new URLSearchParams('ferme=pirate');
    const { container } = render(<PassageAccueilCandidat />);
    expect(container.textContent).not.toContain('pirate');
    expect(screen.getByRole('status')).toHaveTextContent(/^Cette partie de Libre/);
  });
});
