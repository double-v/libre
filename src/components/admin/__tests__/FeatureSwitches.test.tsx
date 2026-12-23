/**
 * #418 — les trois interrupteurs côté admin.
 * Chargés au montage, écrits d'un clic, effet immédiat (état optimiste
 * confirmé par la réponse), et retour en arrière visible si le serveur refuse.
 */
import { describe, it, expect, vi, beforeEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import FeatureSwitches from '../FeatureSwitches';

let puts: Record<string, boolean>[];

function stubFetch(initial: Record<string, boolean>, putStatus = 200) {
  puts = [];
  vi.stubGlobal(
    'fetch',
    vi.fn((url: string, init?: RequestInit) => {
      const json = (body: unknown, status = 200) => Promise.resolve({ ok: status < 300, status, json: async () => body } as Response);
      if (url === '/api/admin/features' && init?.method === 'PUT') {
        const body = JSON.parse(init.body as string);
        puts.push(body);
        return json(putStatus === 200 ? body : { error: 'x' }, putStatus);
      }
      if (url === '/api/admin/features') return json(initial);
      return json({}, 404);
    }),
  );
}

beforeEach(() => vi.clearAllMocks());

describe('FeatureSwitches', () => {
  it('montre les trois interrupteurs avec l’état du serveur', async () => {
    stubFetch({ checkin: true, crossings: false, passage: true });
    render(<FeatureSwitches />);
    const croisements = await screen.findByRole('switch', { name: /croisements/i });
    await waitFor(() => expect(croisements).toHaveAttribute('aria-checked', 'false'));
    expect(screen.getByRole('switch', { name: /check-in/i })).toHaveAttribute('aria-checked', 'true');
    expect(screen.getByRole('switch', { name: /le passage/i })).toHaveAttribute('aria-checked', 'true');
  });

  it('un clic coupe la fonctionnalité et envoie les trois booléens', async () => {
    stubFetch({ checkin: true, crossings: true, passage: true });
    const user = userEvent.setup();
    render(<FeatureSwitches />);
    const passage = await screen.findByRole('switch', { name: /le passage/i });
    await user.click(passage);
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]).toEqual({ checkin: true, crossings: true, passage: false, journal_comments: false, accueil_auto: false });
    expect(passage).toHaveAttribute('aria-checked', 'false');
  });

  it('les commentaires du journal : coupés par défaut, allumables (spec 007, FR-023)', async () => {
    stubFetch({ checkin: true, crossings: true, passage: true, journal_comments: false, accueil_auto: false });
    const user = userEvent.setup();
    render(<FeatureSwitches />);
    const commentaires = await screen.findByRole('switch', { name: /commentaires du journal/i });
    expect(commentaires).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByText(/À venir/)).toBeInTheDocument();
    await user.click(commentaires);
    await waitFor(() => expect(puts).toHaveLength(1));
    expect(puts[0]).toEqual({ checkin: true, crossings: true, passage: true, journal_comments: true, accueil_auto: false });
  });

  it('avant la réponse du serveur, chaque interrupteur montre son défaut', () => {
    vi.stubGlobal('fetch', vi.fn(() => new Promise(() => {})));
    render(<FeatureSwitches />);
    expect(screen.getByRole('switch', { name: /commentaires du journal/i })).toHaveAttribute('aria-checked', 'false');
    expect(screen.getByRole('switch', { name: /le passage/i })).toHaveAttribute('aria-checked', 'true');
  });

  it('si le serveur refuse, l’interrupteur revient et le dit', async () => {
    stubFetch({ checkin: true, crossings: true, passage: true }, 500);
    const user = userEvent.setup();
    render(<FeatureSwitches />);
    const checkin = await screen.findByRole('switch', { name: /check-in/i });
    await user.click(checkin);
    expect(await screen.findByRole('alert')).toHaveTextContent(/impossible/i);
    expect(checkin).toHaveAttribute('aria-checked', 'true');
  });
});
