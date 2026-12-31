import React from 'react';
import { MemoryRouter } from 'react-router-dom';
import { fireEvent, render, screen, waitFor } from '@testing-library/react';
import TournoisCreate from '../TournoisCreate';

jest.mock('../../../services/tournoisService', () => ({
  createTournament: jest.fn(async () => ({ ok: true, data: { tid: 't1' } })),
  errorMessage: () => 'erreur',
}));
jest.mock('../../../hooks/useTrivia', () => ({ useTrivia: () => ({ profile: null }) }));
jest.mock('../../../contexts/store', () => {
  const state = { user: { uid: 'u1' }, grade: 'NS4', language: 'fr', toggleAuthModal: () => {} };
  return { __esModule: true, default: (pick: (s: typeof state) => unknown) => pick(state) };
});

const create = jest.requireMock('../../../services/tournoisService').createTournament as jest.Mock;
const view = () => render(<MemoryRouter><TournoisCreate /></MemoryRouter>);
const press = (name: string | RegExp) => fireEvent.click(screen.getByRole('button', { name }));
const chip = (group: string, name: string) =>
  screen.getByRole('group', { name: group }).querySelector(`[aria-pressed="true"]`)?.textContent === name;

beforeEach(() => create.mockClear());

test('a hand-picked count survives a trip through shorter formats', () => {
  view();
  press('En direct');
  press('30');
  press('Fenêtre ouverte');
  expect(chip('Questions par manche', '20')).toBe(true);
  press('En direct');
  expect(chip('Questions', '30')).toBe(true);
});

test('the template goes with the tournament', async () => {
  view();
  fireEvent.change(screen.getByLabelText('Nom du tournoi'), { target: { value: 'Labo des NS' } });
  press(/Sciences$/);
  press('Créer le tournoi');
  await waitFor(() => expect(create).toHaveBeenCalled());
  expect(create.mock.calls[0][0]).toMatchObject({ title: 'Labo des NS', theme: 'sciences' });
});

test('an emptied date stays on screen and is refused', () => {
  view();
  fireEvent.change(screen.getByLabelText('Nom du tournoi'), { target: { value: 'Labo des NS' } });
  press('Choisir');
  fireEvent.change(screen.getByLabelText('Date et heure'), { target: { value: '' } });
  press('Créer le tournoi');
  expect(screen.getByLabelText('Date et heure')).toHaveFocus();
  expect(screen.getByRole('alert')).toHaveTextContent('Au moins 2 minutes');
  expect(create).not.toHaveBeenCalled();
});
