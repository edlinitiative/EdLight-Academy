/**
 * /defi/:code — what the student is told once the server has recorded, or
 * refused, the attempt. Resending a pick is covered in Defi.test.tsx.
 */
import React from 'react';
import { act, fireEvent, render, screen } from '@testing-library/react';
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
jest.mock('../../services/challengeWebService', () => ({
  getChallenge: (...a: any[]) => mockGet(...a),
  startServerDuel: (target: any) => jest.requireActual('../../../shared/duelPlay').startDuel(mockPost, target),
  rememberReceived: jest.fn(),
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
  questionIdxs: [0], total: 1, challengerScore: 0, createdAt: 1, expiresAt: Date.now() + 3 * 86_400_000 + 60_000,
  opponent: null, status: 'open',
};

beforeEach(() => {
  window.scrollTo = jest.fn();
  mockGet.mockReset(); mockPost.mockReset();
  useStore.setState({ language: 'fr', user: { uid: 'me' }, showAuthModal: false });
});

async function playOnce() {
  render(
    <MemoryRouter initialEntries={['/defi/AB2CD3EF']}>
      <Routes><Route path="/defi/:code" element={<Defi />} /></Routes>
    </MemoryRouter>,
  );
  fireEvent.click(await screen.findByRole('button', { name: /Relever le défi/ }));
  // The duel's opening (reveal → 3-2-1); "Commencer" goes straight to the round.
  expect(await screen.findByRole('region', { name: 'Début du défi' })).toBeInTheDocument();
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: 'Commencer' })); });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: /A1/ })); });
  await act(async () => { fireEvent.click(screen.getByRole('button', { name: /Voir les résultats/ })); });
}

it('states expiry and what the challenger will see before playing', async () => {
  mockGet.mockResolvedValue({ challenge: open });
  render(
    <MemoryRouter initialEntries={['/defi/AB2CD3EF']}>
      <Routes><Route path="/defi/:code" element={<Defi />} /></Routes>
    </MemoryRouter>,
  );
  expect(await screen.findByText(/Expire dans 3 jours/)).toBeInTheDocument();
  expect(screen.getByText(/Ton score est envoyé à ton ami à la fin de la dernière question/)).toBeInTheDocument();
  expect(screen.getByRole('button', { name: /Comment le gagnant est décidé/ })).toBeInTheDocument();
  expect(screen.getByRole('link', { name: /Signaler un problème/ }).getAttribute('href')).toMatch(/^mailto:info@edlight\.org/);
});

it('confirms a saved round and says what the challenger now sees', async () => {
  mockGet.mockResolvedValue({ challenge: open });
  playServer(['A'], { code: 'AB2CD3EF', result: 'won', score: 1, challengerScore: 0, opponentScore: 1, total: 1, xpAwarded: 20 });
  await playOnce();
  expect(await screen.findByText('Manche enregistrée ✓')).toBeInTheDocument();
  expect(screen.getByText(/Ana B\. voit maintenant ton score, 1\/1/)).toBeInTheDocument();
});

it('a refusal from the server is explained and not retried', async () => {
  mockGet.mockResolvedValue({ challenge: open });
  playServer(['A'], undefined as any, { result: undefined, resultError: 'expired' });
  await playOnce();
  expect(await screen.findByText(/Ce défi a expiré \(7 jours\)/)).toBeInTheDocument();
  expect(screen.queryByRole('button', { name: /Réessayer/ })).toBeNull();
});
