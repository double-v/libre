/**
 * Une ligne du hub pour un candidat (spec 014, US3, T045 ; FR-032).
 *
 * Le bouton « Accueillir » est un bouton frère de la ligne, jamais imbriqué
 * dans elle : un bouton dans un bouton n'est pas du HTML valide, et un clic
 * sur le geste ne doit pas ouvrir la fiche. Après le geste, la ligne garde
 * une trace lisible : « Accueilli » ou « Déjà accueilli ».
 */
import { describe, it, expect, vi, afterEach } from 'vitest';
import { render, screen, cleanup } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import MembreRow, { resumePassage } from '../MembreRow';
import type { MembreListe } from '@/lib/moderation/membres';

const MAINTENANT = new Date('2026-12-05T12:00:00Z');

function candidat(o: Partial<MembreListe> = {}): MembreListe {
  return {
    id: 'c1', pseudo: 'Noa_31', avatar: null, inscritAt: '2026-11-20T00:00:00Z', vuLe: '2026-12-04', verifie: false,
    statut: 'actif', fiabilite: 'fiable',
    cas: [{ type: 'candidat', id: 'c1', gravite: 'info', depuis: '2026-11-20T00:00:00Z' }],
    rencontres: 3, motsEcrits: 4, pouces: { cooptation: 1, verifies: 1, autres: 2 },
    ...o,
  };
}

afterEach(cleanup);

describe('MembreRow, candidat', () => {
  it('un bouton « Accueillir » à côté de la ligne, qui n’ouvre pas la fiche', async () => {
    const user = userEvent.setup();
    const onOuvrir = vi.fn();
    const onAccueillir = vi.fn();
    render(<MembreRow m={candidat()} courant={false} onOuvrir={onOuvrir} maintenant={MAINTENANT} accueil={{ etat: 'pret', onAccueillir }} />);
    const geste = screen.getByRole('button', { name: 'Accueillir Noa_31' });
    const ligne = screen.getByRole('button', { name: /^Noa_31/ });
    expect(ligne.contains(geste)).toBe(false);
    await user.click(geste);
    expect(onAccueillir).toHaveBeenCalledTimes(1);
    expect(onOuvrir).not.toHaveBeenCalled();
    await user.click(ligne);
    expect(onOuvrir).toHaveBeenCalledWith('c1');
  });

  it('pendant l’envoi, le geste est désactivé', () => {
    render(<MembreRow m={candidat()} courant={false} onOuvrir={() => {}} maintenant={MAINTENANT} accueil={{ etat: 'en_cours', onAccueillir: () => {} }} />);
    expect(screen.getByRole('button', { name: 'Accueillir Noa_31' })).toBeDisabled();
  });

  it.each([
    ['fait', 'Accès ouvert'],
    ['deja', 'Accès déjà ouvert'],
  ] as const)('état %s : plus de bouton, l’étiquette « %s »', (etat, texte) => {
    render(<MembreRow m={candidat()} courant={false} onOuvrir={() => {}} maintenant={MAINTENANT} accueil={{ etat, onAccueillir: () => {} }} />);
    expect(screen.queryByRole('button', { name: /^Accueillir/ })).toBeNull();
    expect(screen.getByText(texte)).toBeInTheDocument();
  });

  it('dans la file des candidats, l’étiquette « Candidat » est tue : toutes les lignes le sont', () => {
    const { unmount } = render(<MembreRow m={candidat()} courant={false} onOuvrir={() => {}} maintenant={MAINTENANT} accueil={{ etat: 'pret', onAccueillir: () => {} }} />);
    expect(screen.queryByText('Candidat')).toBeNull();
    unmount();
    render(<MembreRow m={candidat()} courant={false} onOuvrir={() => {}} maintenant={MAINTENANT} />);
    expect(screen.getByText('Candidat')).toBeInTheDocument();
  });

  it('un membre qui n’est pas candidat n’a pas le geste', () => {
    render(<MembreRow m={candidat({ cas: [] })} courant={false} onOuvrir={() => {}} maintenant={MAINTENANT} accueil={{ etat: 'pret', onAccueillir: () => {} }} />);
    expect(screen.queryByRole('button', { name: /^Accueillir/ })).toBeNull();
  });

  it('les agrégats du Passage s’affichent dans la file des candidats, pouces de cooptation et de vérifiés en étiquettes', () => {
    render(<MembreRow m={candidat()} courant={false} onOuvrir={() => {}} maintenant={MAINTENANT} accueil={{ etat: 'pret', onAccueillir: () => {} }} />);
    expect(screen.getByText('3 rencontres · 4 mots · 3 pouces')).toBeInTheDocument();
    expect(screen.getByText('Cooptation ×1')).toBeInTheDocument();
    expect(screen.getByText('Vérifiés ×1')).toBeInTheDocument();
  });

  it('sans pouce de cooptation ni de vérifié, pas d’étiquette de pouce', () => {
    render(<MembreRow m={candidat({ pouces: { cooptation: 0, verifies: 0, autres: 2 } })} courant={false} onOuvrir={() => {}} maintenant={MAINTENANT} />);
    expect(screen.queryByText(/^Cooptation/)).toBeNull();
    expect(screen.queryByText(/^Vérifiés/)).toBeNull();
  });

  it('hors de la file des candidats, pas de ligne d’agrégats', () => {
    render(<MembreRow m={candidat({ rencontres: undefined, motsEcrits: undefined, pouces: undefined })} courant={false} onOuvrir={() => {}} maintenant={MAINTENANT} />);
    expect(screen.queryByText(/rencontre/)).toBeNull();
  });
});

describe('resumePassage', () => {
  it.each([
    [0, 0, { cooptation: 0, verifies: 0, autres: 0 }, 'Aucune rencontre · aucun mot · aucun pouce'],
    [1, 1, { cooptation: 0, verifies: 0, autres: 1 }, '1 rencontre · 1 mot · 1 pouce'],
    [2, 9, { cooptation: 2, verifies: 1, autres: 1 }, '2 rencontres · 9 mots · 3 pouces'],
  ])('%i rencontres, %i mots, %o → « %s »', (r, mots, pouces, attendu) => {
    expect(resumePassage(r, mots, pouces)).toBe(attendu);
  });
});
