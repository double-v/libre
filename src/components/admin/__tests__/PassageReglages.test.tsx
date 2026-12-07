/**
 * PassageReglages (spec 014, US5, T060) : seuil du pouce et quota de
 * cooptation sur /admin/features. Charge les réglages, envoie les deux
 * valeurs en entier, refuse hors bornes sans appeler le serveur, et dit
 * l'échec sans perdre la saisie.
 */
import { describe, it, expect, vi, beforeEach, afterEach } from 'vitest';
import { render, screen, waitFor } from '@testing-library/react';
import userEvent from '@testing-library/user-event';
import PassageReglages from '../PassageReglages';

const BORNES = { seuilPouce: [1, 50], quotaCooptation: [0, 20] };
const appels: Array<{ method: string; corps: unknown }> = [];
let reponsePut: { status: number; corps: unknown } = { status: 200, corps: { reglages: { seuilPouce: 8, quotaCooptation: 1 } } };

beforeEach(() => {
  appels.length = 0;
  reponsePut = { status: 200, corps: { reglages: { seuilPouce: 8, quotaCooptation: 1 } } };
  vi.stubGlobal('fetch', vi.fn(async (_url: string, init?: RequestInit) => {
    const method = init?.method ?? 'GET';
    appels.push({ method, corps: init?.body ? JSON.parse(String(init.body)) : null });
    if (method === 'GET') return new Response(JSON.stringify({ reglages: { seuilPouce: 5, quotaCooptation: 3 }, bornes: BORNES }), { status: 200 });
    return new Response(JSON.stringify(reponsePut.corps), { status: reponsePut.status });
  }));
});
afterEach(() => vi.unstubAllGlobals());

async function monter() {
  render(<PassageReglages />);
  const seuil = await screen.findByLabelText(/Messages avant le pouce/);
  await waitFor(() => expect(seuil).toHaveValue(5));
  return { seuil: seuil as HTMLInputElement, quota: screen.getByLabelText(/Cooptations par semaine/) as HTMLInputElement };
}

describe('PassageReglages', () => {
  it('affiche les réglages chargés', async () => {
    const { quota } = await monter();
    expect(quota).toHaveValue(3);
  });

  it('enregistre les deux valeurs en entiers, puis le confirme', async () => {
    const user = userEvent.setup();
    const { seuil, quota } = await monter();
    await user.clear(seuil);
    await user.type(seuil, '8');
    await user.clear(quota);
    await user.type(quota, '1');
    await user.click(screen.getByRole('button', { name: 'Enregistrer les réglages' }));
    await screen.findByText('Réglages enregistrés.');
    expect(appels.at(-1)).toEqual({ method: 'PUT', corps: { seuilPouce: 8, quotaCooptation: 1 } });
  });

  it('hors bornes : refusé sur place, sans appel au serveur', async () => {
    const user = userEvent.setup();
    const { seuil } = await monter();
    await user.clear(seuil);
    await user.type(seuil, '60');
    await user.click(screen.getByRole('button', { name: 'Enregistrer les réglages' }));
    expect(await screen.findByText('Choisis un nombre entier entre 1 et 50.')).toBeInTheDocument();
    expect(appels.filter((a) => a.method === 'PUT')).toEqual([]);
  });

  it('refus du serveur : le dit, et garde la saisie', async () => {
    reponsePut = { status: 500, corps: { error: 'x' } };
    const user = userEvent.setup();
    const { seuil } = await monter();
    await user.clear(seuil);
    await user.type(seuil, '7');
    await user.click(screen.getByRole('button', { name: 'Enregistrer les réglages' }));
    expect(await screen.findByRole('alert')).toHaveTextContent('Les réglages n’ont pas été enregistrés. Réessaie dans un instant.');
    expect(seuil).toHaveValue(7);
  });
});
