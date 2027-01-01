import React from 'react';
import { act, fireEvent, render, screen, waitFor } from '@testing-library/react';
import { MemoryRouter, Route, Routes } from 'react-router-dom';
import useStore from '../../contexts/store';

const mockGet = jest.fn();
const mockPost = jest.fn();
/** A stand-in for api/challenges/play: deals, then grades option 0 as right. */
function playServer(texts: string[], end: Record<string, unknown>, extra: Record<string, unknown> = {}) {
  mockPost.mockImplementation(async (p: any) => {
    if (p.action === 'start') return { ok: true, sessionId: p.code, total: texts.length, k: 0, categoryId: 'capitals' };
    if (p.action === 'question') return { ok: true, k: p.k, elapsedMs: 0, question: { q: `Capitale ${texts[p.k]} ?`, options: [`${texts[p.k]}1`, `${texts[p.k]}2`] } };
    return {
      ok: true, k: p.k, correct: p.pick === 0, timedOut: false, answerIndex: 0, points: p.pick === 0 ? 1000 : 0,
      ...(p.k === texts.length - 1 ? { result: end, ...extra } : {}),
    };
  });
}
const mockRemember = jest.fn();
jest.mock('../../services/challengeWebService', () => ({
  getChallenge: (...a: any[]) => mockGet(...a),
  startServerDuel: (target: any) => jest.requireActual('../../../shared/duelPlay').startDuel(mockPost, target),
  rememberReceived: (...a: any[]) => mockRemember(...a),
  listMyChallenges: jest.fn().mockResolvedValue([]),
  listReceivedChallenges: jest.fn().mockResolvedValue([]),
  referralCodeForShare: jest.fn().mockResolvedValue(null),
}));
jest.mock('../../services/answerEventsService', () => ({ logAnswerEvent: jest.fn() }));
jest.mock('../../utils/telemetry', () => ({ trackEvent: jest.fn() }));
jest.mock('../../hooks/useTrivia', () => ({ useTrivia: () => ({ recordResult: jest.fn(), level: {}, daily: { completedToday: false }, isAuthed: true, profile: {} }) }));
jest.mock('../../components/Leaderboard', () => () => null);

import Defi from '../Defi';

const open = {
  code: 'AB2CD3EF', challengerUid: 'ana', challengerName: 'Ana B.', categoryId: 'capitals',
  questionIdxs: [2, 0], total: 2, challengerScore: 1, createdAt: 1, expiresAt: Date.now() + 1e6,
  opponent: null, status: 'open',
};

function renderAt(code = 'AB2CD3EF') {
  return render(
    <MemoryRouter initialEntries={[`/defi/${code}`]}>
      <Routes><Route path="/defi/:code" element={<Defi />} /></Routes>
    </MemoryRouter>,
  );
}

beforeEach(() => {
  window.scrollTo = jest.fn();
  mockGet.mockReset(); mockPost.mockReset(); mockRemember.mockReset();
  useStore.setState({ language: 'fr', user: null, showAuthModal: false });
});

it('explains the duel to a signed-out visitor and opens sign-in', () => {
  renderAt();
  expect(screen.getByRole('heading', { name: 'On te défie !' })).toBeInTheDocument();
  expect(mockGet).not.toHaveBeenCalled();
  fireEvent.click(screen.getByRole('button', { name: /Se connecter pour jouer/ }));
  expect(useStore.getState().showAuthModal).toBe(true);
  // The app is a secondary link, never the main action.
  expect(screen.getByRole('link', { name: /Ouvrir dans l’app/ })).toHaveAttribute('href', 'edlight://defi/AB2CD3EF');
});

async function openRound() {
  fireEvent.click(await screen.findByRole('button', { name: /Relever le défi/ }));
  // The duel's opening (reveal → 3-2-1); "Commencer" goes straight to the round.
  expect(await screen.findByRole('region', { name: 'Début du défi' })).toBeInTheDocument();
  // Nothing has been dealt yet, so no clock is running.
  expect(mockPost.mock.calls.map((c) => c[0].action)).toEqual(['start']);
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Commencer' })); });
}
const pick = (name: RegExp) => act(async () => { fireEvent.click(screen.getByRole('button', { name })); });

it('plays the round on the server: no answer on screen before the pick is in', async () => {
  useStore.setState({ user: { uid: 'me' } });
  mockGet.mockResolvedValue({ challenge: open });
  playServer(['C', 'A'], { code: 'AB2CD3EF', result: 'won', score: 2, challengerScore: 1, opponentScore: 2, total: 2, xpAwarded: 20 });
  renderAt();
  expect(await screen.findByRole('heading', { name: /Ana B\. a fait 1\/2/ })).toBeInTheDocument();
  expect(mockRemember).toHaveBeenCalledWith('me', 'AB2CD3EF');
  await openRound();
  expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Capitale C ?');
  expect(screen.queryByText(/Bonne réponse|Juste/)).toBeNull();
  await pick(/C1/);
  await pick(/Question suivante/);
  expect(screen.getByRole('heading', { level: 2 })).toHaveTextContent('Capitale A ?');
  await pick(/A1/);
  await pick(/Voir les résultats/);
  expect(mockPost).toHaveBeenCalledWith({ action: 'answer', sessionId: 'AB2CD3EF', k: 1, pick: 0 });
  expect(await screen.findByRole('heading', { name: 'Tu as gagné !' })).toBeInTheDocument();
  expect(screen.getByText('+20 XP')).toBeInTheDocument();
});

it('a pick that did not leave can be sent again', async () => {
  useStore.setState({ user: { uid: 'me' } });
  mockGet.mockResolvedValue({ challenge: open });
  playServer(['C'], { code: 'AB2CD3EF', result: 'won', score: 1, challengerScore: 0, opponentScore: 1, total: 1, xpAwarded: 20 });
  const server = mockPost.getMockImplementation()!;
  let drop = true;
  mockPost.mockImplementation(async (p: any) => {
    if (p.action === 'answer' && drop) { drop = false; return null; }
    return server(p);
  });
  renderAt();
  await openRound();
  await pick(/C1/);
  expect(screen.getByRole('alert')).toHaveTextContent(/pas partie/);
  await pick(/Renvoyer/);
  await pick(/Voir les résultats/);
  expect(await screen.findByRole('heading', { name: 'Tu as gagné !' })).toBeInTheDocument();
});

it('says why when someone else finished first', async () => {
  useStore.setState({ user: { uid: 'me' } });
  mockGet.mockResolvedValue({ challenge: open });
  playServer(['B'], undefined as any, { result: undefined, resultError: 'already_played' });
  renderAt();
  await openRound();
  await pick(/B1/);
  await pick(/Voir les résultats/);
  expect(await screen.findByRole('alert')).toHaveTextContent(/déjà été relevé/);
});

it('explains a duel the server cannot deal', async () => {
  useStore.setState({ user: { uid: 'me' } });
  mockGet.mockResolvedValue({ challenge: open });
  mockPost.mockResolvedValue({ error: 'bank_mismatch' });
  renderAt();
  fireEvent.click(await screen.findByRole('button', { name: /Relever le défi/ }));
  expect(await screen.findByRole('alert')).toHaveTextContent(/autre version des questions/);
});

it('shows the challenger their own duel with the link to send again', async () => {
  useStore.setState({ user: { uid: 'ana' } });
  mockGet.mockResolvedValue({ challenge: open });
  renderAt();
  expect(await screen.findByRole('heading', { name: 'En attente de ton ami' })).toBeInTheDocument();
  expect(screen.getByDisplayValue('https://academy.edlight.org/defi/AB2CD3EF')).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Envoyer sur WhatsApp/ }).getAttribute('href')).toMatch(/^https:\/\/wa\.me\/\?text=/);
  expect(mockRemember).not.toHaveBeenCalled();
});

it('reads a played duel from the challenger’s side', async () => {
  useStore.setState({ user: { uid: 'ana' } });
  mockGet.mockResolvedValue({ challenge: { ...open, status: 'played', opponent: { uid: 'me', name: 'Léo', score: 2, playedAt: 5 } } });
  renderAt();
  expect(await screen.findByRole('heading', { name: 'Ton ami t’a battu' })).toBeInTheDocument();
});

it('handles a bad or unknown code', async () => {
  useStore.setState({ user: { uid: 'me' } });
  renderAt('nope');
  expect(await screen.findByRole('heading', { name: 'Défi introuvable' })).toBeInTheDocument();
  expect(mockGet).not.toHaveBeenCalled();
});

it('puts Revanche first after a lost duel, on the same theme', async () => {
  useStore.setState({ user: { uid: 'me' } });
  mockGet.mockResolvedValue({ challenge: open });
  playServer(['C'], { code: 'AB2CD3EF', result: 'lost', score: 0, challengerScore: 1, opponentScore: 0, total: 1, xpAwarded: 0 });
  renderAt();
  await openRound();
  await pick(/C2/);
  await pick(/Voir les résultats/);
  expect(await screen.findByRole('heading', { name: 'Perdu de peu…' })).toBeInTheDocument();
  const rematch = screen.getByRole('link', { name: /Revanche/ });
  expect(rematch).toHaveAttribute('href', '/jeux/trivia');
  expect(rematch).toHaveClass('duel-pill--primary');
  expect(screen.getByRole('button', { name: /Partager/ })).toBeInTheDocument();
});
