/** The trust mounts inside the duel surfaces of src/components/games/Duels.tsx. */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
import { MemoryRouter } from 'react-router-dom';
import useStore from '../../../../contexts/store';

jest.mock('../../../../services/challengeWebService', () => ({
  listMyChallenges: jest.fn().mockResolvedValue([]),
  listReceivedChallenges: jest.fn().mockResolvedValue([]),
  referralCodeForShare: jest.fn().mockResolvedValue(null),
  acceptChallenge: jest.fn(),
  getChallenge: jest.fn(),
}));
jest.mock('../../../../utils/telemetry', () => ({ trackEvent: jest.fn() }));

import { DuelPanel, MyDuels } from '../../../games/Duels';

beforeEach(() => {
  useStore.setState({ language: 'fr', user: { uid: 'me' }, showAuthModal: false });
});

it('confirms a duel only when the server handed back its code', async () => {
  const panel = (minted: { code: string } | null) => (
    <MemoryRouter>
      <DuelPanel category="capitals" minted={minted} score={1} total={1} isAuthed isCreole={false}
        onStartDuelRound={jest.fn()} onPickDuel={jest.fn()} />
    </MemoryRouter>
  );
  let view!: ReturnType<typeof render>;
  await act(async () => { view = render(panel(null)); });
  expect(screen.queryByText('Défi enregistré ✓')).toBeNull();
  await act(async () => { view.rerender(panel({ code: 'AB2CD3EF' })); });
  expect(screen.getByText('Défi enregistré ✓')).toBeInTheDocument();
  expect(screen.getByText(/reste ouvert 7 jours/)).toBeInTheDocument();
});

it('Mes défis links to how the winner is decided', async () => {
  await act(async () => {
    render(<MemoryRouter><MyDuels isCreole={false} /></MemoryRouter>);
  });
  fireEvent.click(screen.getByRole('button', { name: /Comment le gagnant est décidé/ }));
  expect(screen.getByRole('dialog').textContent).toContain('les points de vitesse décident');
});
