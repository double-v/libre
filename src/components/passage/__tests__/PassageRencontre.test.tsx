/**
 * Tests — PassageRencontre et PorteBoite (spec 014, US1, T035 ; pouce T061).
 *
 * - La mention FR-025 est rendue **telle quelle** depuis `MENTION_PASSAGE`, à
 *   chaque ouverture (garde de la promesse côté écran).
 * - Les refus arrivent en phrase, dans une alerte liée au champ.
 * - Signaler et « Ne plus croiser » passent par une confirmation.
 * - Le pouce n'apparaît que si le serveur l'ouvre, et sa confirmation ne
 *   compte rien. La boîte ne montre jamais de nombre.
 */
import { describe, it, expect, vi } from 'vitest';
import { render, screen, fireEvent, waitFor } from '@testing-library/react';
import PassageRencontre, { LONGUEUR_MAX_MOT } from '../PassageRencontre';
import PorteBoite from '../PorteBoite';
import PassageChezToi from '../PassageChezToi';
import { MENTION_PASSAGE } from '@/lib/passage/mention';
import type { RencontreOuverte, VoisinScene } from '@/hooks/usePassage';

const voisin: VoisinScene = { id: 'v1', pseudo: 'Galet', avatar: { v: 2 }, phrase: 'Je marche le soir.', palier: 'ville', rencontreId: null };
const rencontre = (over: Partial<RencontreOuverte> = {}): RencontreOuverte => ({
  voisinId: 'v1', rencontreId: null, messages: [], peutDonnerPouce: false, pouceDonne: false, chargement: false, refus: null, ...over,
});

function monter(over: Partial<Parameters<typeof PassageRencontre>[0]> = {}) {
  const props = {
    voisin,
    eveil: false,
    rencontre: rencontre(),
    onFermer: vi.fn(),
    onEnvoyer: vi.fn().mockResolvedValue({ ok: true }),
    onSignaler: vi.fn().mockResolvedValue({ ok: true }),
    onEcarter: vi.fn().mockResolvedValue({ ok: true }),
    onPouce: vi.fn().mockResolvedValue({ ok: true }),
    ...over,
  };
  render(<PassageRencontre {...props} />);
  return props;
}

describe('PassageRencontre', () => {
  it('affiche la mention FR-025 telle quelle, à l’ouverture', () => {
    monter();
    expect(screen.getByTestId('mention-passage').textContent).toBe(MENTION_PASSAGE);
  });

  it('un voisin qui se repose : on dépose un mot, la phrase de rue est rappelée', () => {
    monter();
    expect(screen.getByText('Galet se repose. Ton mot l’attendra ici, devant sa porte, pendant un mois au plus.')).toBeInTheDocument();
    expect(screen.getByText('« Je marche le soir. »')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Déposer mon mot' })).toBeInTheDocument();
  });

  it('un voisin là en ce moment : on envoie', () => {
    monter({ eveil: true });
    expect(screen.getByText('Là en ce moment')).toBeInTheDocument();
    expect(screen.getByRole('button', { name: 'Envoyer' })).toBeInTheDocument();
  });

  it('le champ plafonne à 280 caractères et a son nom accessible', () => {
    monter();
    const champ = screen.getByLabelText('Ton mot') as HTMLTextAreaElement;
    expect(champ.maxLength).toBe(LONGUEUR_MAX_MOT);
    fireEvent.change(champ, { target: { value: 'x'.repeat(400) } });
    expect(champ.value).toHaveLength(280);
  });

  it('envoie le texte, puis vide le champ', async () => {
    const p = monter();
    const champ = screen.getByLabelText('Ton mot') as HTMLTextAreaElement;
    fireEvent.change(champ, { target: { value: '  Bonjour toi  ' } });
    fireEvent.click(screen.getByRole('button', { name: 'Déposer mon mot' }));
    await waitFor(() => expect(p.onEnvoyer).toHaveBeenCalledWith('Bonjour toi'));
    await waitFor(() => expect(champ.value).toBe(''));
  });

  it('un mot vide ne part pas', () => {
    const p = monter();
    fireEvent.click(screen.getByRole('button', { name: 'Déposer mon mot' }));
    expect(p.onEnvoyer).not.toHaveBeenCalled();
  });

  it('un refus s’affiche en phrase, dans une alerte liée au champ, et le texte reste', async () => {
    monter({ onEnvoyer: vi.fn().mockResolvedValue({ ok: false, phrase: 'Ton mot dépasse 280 caractères.' }) });
    const champ = screen.getByLabelText('Ton mot') as HTMLTextAreaElement;
    fireEvent.change(champ, { target: { value: 'Bonjour' } });
    fireEvent.click(screen.getByRole('button', { name: 'Déposer mon mot' }));
    const alerte = await screen.findByRole('alert');
    expect(alerte.textContent).toBe('Ton mot dépasse 280 caractères.');
    expect(champ.getAttribute('aria-describedby')).toBe(alerte.id);
    expect(champ.value).toBe('Bonjour');
  });

  it('les mots échangés se lisent, chacun de son côté', () => {
    monter({ rencontre: rencontre({ rencontreId: 'r', messages: [{ id: '1', deMoi: false, texte: 'Salut', createdAt: '' }, { id: '2', deMoi: true, texte: 'Coucou', createdAt: '' }] }) });
    expect(screen.getByText('Salut').closest('[data-de-moi]')?.getAttribute('data-de-moi')).toBe('false');
    expect(screen.getByText('Coucou').closest('[data-de-moi]')?.getAttribute('data-de-moi')).toBe('true');
  });

  it('signaler : le bouton attend un motif, puis remercie', async () => {
    const p = monter({ rencontre: rencontre({ rencontreId: 'r' }) });
    fireEvent.click(screen.getByRole('button', { name: 'Signaler' }));
    const envoyer = screen.getByRole('button', { name: 'Envoyer le signalement' });
    expect(envoyer).toBeDisabled();
    expect(screen.getByText(/derniers échanges sont joints/)).toBeInTheDocument();
    fireEvent.click(screen.getByLabelText('Des propos blessants ou insistants'));
    fireEvent.change(screen.getByLabelText(/Ce que tu veux ajouter/), { target: { value: ' insiste ' } });
    fireEvent.click(envoyer);
    await waitFor(() => expect(p.onSignaler).toHaveBeenCalledWith('harassment', 'insiste'));
    expect(await screen.findByText(/Ton signalement est bien parti/)).toBeInTheDocument();
  });

  it('sans échange, le signalement ne promet pas de joindre des mots', () => {
    monter();
    fireEvent.click(screen.getByRole('button', { name: 'Signaler' }));
    expect(screen.queryByText(/derniers échanges/)).toBeNull();
  });

  it('ne plus croiser passe par une confirmation', async () => {
    const p = monter();
    fireEvent.click(screen.getByRole('button', { name: 'Ne plus croiser' }));
    expect(p.onEcarter).not.toHaveBeenCalled();
    expect(screen.getByText(/Personne n’en est averti/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ne plus croiser Galet' }));
    await waitFor(() => expect(p.onEcarter).toHaveBeenCalledTimes(1));
  });

  it('le pouce n’apparaît que si le serveur l’ouvre, et sa confirmation ne compte rien', async () => {
    const p = monter({ rencontre: rencontre({ rencontreId: 'r', peutDonnerPouce: false }) });
    expect(screen.queryByRole('button', { name: /fait du bien/ })).toBeNull();
    document.body.innerHTML = '';
    const q = monter({ rencontre: rencontre({ rencontreId: 'r', peutDonnerPouce: true }) });
    fireEvent.click(screen.getByRole('button', { name: 'Cette rencontre m’a fait du bien' }));
    const note = await screen.findByText(/C’est noté, merci/);
    expect(note.textContent).not.toMatch(/\d/);
    expect(q.onPouce).toHaveBeenCalledTimes(1);
    expect(p.onPouce).not.toHaveBeenCalled();
  });

  it('Échap ferme le panneau', () => {
    const p = monter();
    fireEvent.keyDown(window, { key: 'Escape' });
    expect(p.onFermer).toHaveBeenCalled();
  });
});

describe('PorteBoite', () => {
  it('le drapeau se lève quand un mot attend, sans aucun nombre ni texte', () => {
    const { rerender } = render(<PorteBoite levee={false} />);
    const boite = screen.getByTestId('ta-boite');
    expect(boite.getAttribute('data-levee')).toBe('false');
    rerender(<PorteBoite levee />);
    expect(boite.getAttribute('data-levee')).toBe('true');
    expect(boite.className).toMatch(/ps-boite-levee/);
    expect(boite.textContent).toBe('');
    expect(boite.getAttribute('aria-hidden')).toBe('true');
  });
});

describe('PassageChezToi', () => {
  const props = { moiAvatar: { v: 2 }, onLire: vi.fn(), onAtelier: vi.fn(), onFermer: vi.fn() };

  it('liste les auteurs sans les compter, et ouvre leur mot', () => {
    render(<PassageChezToi {...props} auteurs={[voisin, { ...voisin, id: 'v2', pseudo: 'Plume' }]} motHorsRue={false} />);
    expect(screen.getByText('Galet t’a laissé un mot.')).toBeInTheDocument();
    expect(screen.getByTestId('passage-chez-toi').textContent!.replace(MENTION_PASSAGE, '')).not.toMatch(/\d/);
    fireEvent.click(screen.getAllByRole('button', { name: 'Lire son mot' })[1]);
    expect(props.onLire).toHaveBeenCalledWith('v2');
  });

  it('boîte vide : une phrase, et l’atelier reste à portée', () => {
    render(<PassageChezToi {...props} auteurs={[]} motHorsRue={false} />);
    expect(screen.getByText(/Ta boîte est vide pour l’instant/)).toBeInTheDocument();
    fireEvent.click(screen.getByRole('button', { name: 'Ouvrir l’atelier' }));
    expect(props.onAtelier).toHaveBeenCalled();
  });

  it('un mot hors de la rue se dit sans nom', () => {
    render(<PassageChezToi {...props} auteurs={[]} motHorsRue />);
    expect(screen.getByText(/Un autre mot t’attend/)).toBeInTheDocument();
    expect(screen.queryByText(/Ta boîte est vide/)).toBeNull();
  });
});
