import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import useStore from '../../../contexts/store';

const mockSent = jest.fn();
const mockReceived = jest.fn();
jest.mock('../../../services/challengeWebService', () => ({
  listMyChallenges: (...a: any[]) => mockSent(...a),
  listReceivedChallenges: (...a: any[]) => mockReceived(...a),
  referralCodeForShare: jest.fn().mockResolvedValue('REF42'),
}));
jest.mock('../../../utils/telemetry', () => ({ trackEvent: jest.fn() }));

import { DuelPanel, MyDuels } from '../Duels';

const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });

beforeEach(() => {
  mockSent.mockReset(); mockReceived.mockReset();
  useStore.setState({ language: 'fr', user: { uid: 'me' }, showAuthModal: false });
});

function panel(category = 'capitals', isAuthed = true, minted: { code: string } | null = null) {
  const startRound = jest.fn();
  const pick = jest.fn();
  render(
    <MemoryRouter>
      <DuelPanel category={category} score={1} total={2} isAuthed={isAuthed} isCreole={false} minted={minted}
        onStartDuelRound={startRound} onPickDuel={pick} />
    </MemoryRouter>,
  );
  return { startRound, pick };
}

it('shows the share sheet for the duel the server minted', async () => {
  panel('capitals', true, { code: 'AB2CD3EF' });
  await flush();
  expect(screen.getByDisplayValue('https://academy.edlight.org/defi/AB2CD3EF')).toBeInTheDocument();
  const wa = decodeURIComponent(screen.getByRole('link', { name: /WhatsApp/ }).getAttribute('href')!);
  expect(wa).toContain('https://academy.edlight.org/defi/AB2CD3EF');
  expect(wa).toContain('REF42');
});

it('a practice round never becomes a duel: it offers a server-played duel round', async () => {
  const { startRound } = panel();
  await flush();
  expect(screen.queryByRole('button', { name: /^Défier un ami$/ })).not.toBeInTheDocument();
  fireEvent.click(screen.getByRole('button', { name: /Jouer une manche défi/ }));
  expect(startRound).toHaveBeenCalledWith('capitals');
});

it('sends a mixed round to the theme picker', async () => {
  const { pick } = panel('mixed');
  await flush();
  fireEvent.click(screen.getByRole('button', { name: /Choisir un thème pour défier/ }));
  expect(pick).toHaveBeenCalled();
});

it('asks a guest to sign in first', async () => {
  panel('capitals', false);
  await flush();
  fireEvent.click(screen.getByRole('button', { name: /Se connecter pour défier/ }));
  expect(useStore.getState().showAuthModal).toBe(true);
});

it('lists duels to play first, with the result from my side', async () => {
  mockSent.mockResolvedValue([
    { code: 'SENT0001', challengerUid: 'me', challengerName: 'Moi', categoryId: 'capitals', questionIdxs: [0], total: 10, challengerScore: 6, createdAt: 5, expiresAt: Date.now() + 1e6, status: 'played', opponent: { uid: 'x', name: 'Léo', score: 8, playedAt: 9 } },
  ]);
  mockReceived.mockResolvedValue([
    { code: 'RECV0001', challengerUid: 'ana', challengerName: 'Ana', categoryId: 'flags', questionIdxs: [0], total: 10, challengerScore: 7, createdAt: 1, expiresAt: Date.now() + 1e6, status: 'open', opponent: null },
  ]);
  render(<MemoryRouter><MyDuels isCreole={false} /></MemoryRouter>);
  await flush();
  const rows = screen.getAllByRole('link').filter((a) => a.getAttribute('href')?.startsWith('/defi/'));
  expect(rows.map((r) => r.getAttribute('href'))).toEqual(['/defi/RECV0001', '/defi/SENT0001']);
  expect(rows[0]).toHaveTextContent('À toi de jouer');
  expect(rows[1]).toHaveTextContent('Perdu'); // Léo scored 8 against my 6
  expect(screen.getByText(/1 à jouer/)).toBeInTheDocument();
});

it('opens a duel from a typed code only when the code is valid', async () => {
  mockSent.mockResolvedValue([]);
  mockReceived.mockResolvedValue([]);
  render(<MemoryRouter><MyDuels isCreole={false} /></MemoryRouter>);
  await flush();
  expect(screen.getByText(/Aucun défi pour l’instant/)).toBeInTheDocument();
  const open = screen.getByRole('button', { name: /Ouvrir/ });
  expect(open).toBeDisabled();
  fireEvent.change(screen.getByLabelText(/Code d’un défi reçu/), { target: { value: 'ab2c d3ef' } });
  expect(open).not.toBeDisabled();
});
