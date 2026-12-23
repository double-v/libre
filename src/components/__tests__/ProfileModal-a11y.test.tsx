/**
 * Tests — la fiche profil est une vraie fenêtre pour le clavier et les
 * lecteurs d'écran : annoncée, focus gardé dedans, puis rendu à l'ouverture.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, fireEvent } from '@testing-library/react';
import ProfileModal from '../ProfileModal';

const A = 'aaaaaaaa-aaaa-4aaa-8aaa-aaaaaaaaaaaa';
const fiche = {
  id: A, displayName: 'Noor', isVerified: false, lastActive: new Date().toISOString(), photos: [], veiledPhotos: [],
};

beforeEach(() => {
  vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify(fiche))));
});
afterEach(() => vi.unstubAllGlobals());

function Page({ open }: { open: boolean }) {
  return (
    <>
      <button type="button">Derrière</button>
      <ProfileModal userId={A} open={open} onClose={vi.fn()} />
    </>
  );
}

async function ouvrir() {
  const vue = render(<Page open={false} />);
  const derriere = screen.getByRole('button', { name: 'Derrière' });
  derriere.focus();
  vue.rerender(<Page open />);
  const signaler = await screen.findByRole('button', { name: 'Signaler ou bloquer' });
  return { ...vue, derriere, signaler, fermer: screen.getByRole('button', { name: 'Fermer' }) };
}

describe('<ProfileModal /> — accessibilité', () => {
  it('est annoncée comme une fenêtre, avec le nom de la personne', async () => {
    await ouvrir();
    expect(screen.getByRole('dialog', { name: 'Fiche de Noor' })).toHaveAttribute('aria-modal', 'true');
  });

  it('Tab et Maj+Tab restent dans la fiche', async () => {
    const { signaler, fermer } = await ouvrir();
    expect(fermer).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(signaler).toHaveFocus();
    fireEvent.keyDown(document, { key: 'Tab' });
    expect(fermer).toHaveFocus();
  });

  it('rend le focus à l’élément d’origine en se fermant', async () => {
    const { rerender, derriere } = await ouvrir();
    rerender(<Page open={false} />);
    expect(derriere).toHaveFocus();
  });

  it('laisse le clavier à la fenêtre de signalement, puis le reprend', async () => {
    const { signaler } = await ouvrir();
    fireEvent.click(signaler);
    const fenetre = screen.getByRole('dialog', { name: 'Noor' });
    expect(fenetre).toContainElement(document.activeElement as HTMLElement);
    fireEvent.keyDown(document, { key: 'Tab', shiftKey: true });
    expect(fenetre).toContainElement(document.activeElement as HTMLElement);
    // Une seule fenêtre modale annoncée à la fois.
    expect(screen.getByRole('dialog', { name: 'Fiche de Noor' })).toHaveAttribute('aria-modal', 'false');

    fireEvent.keyDown(document, { key: 'Escape' });
    expect(screen.queryByRole('dialog', { name: 'Noor' })).toBeNull();
    expect(screen.getByRole('dialog', { name: 'Fiche de Noor' })).toContainElement(document.activeElement as HTMLElement);
  });
});
