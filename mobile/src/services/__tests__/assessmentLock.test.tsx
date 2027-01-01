import React from 'react';
import { Text } from 'react-native';
import {
  lockAssessment, openAssessment, unlockAssessment, useAssessmentLock, useCompetitiveRound,
} from '../assessmentLock';

const renderer = require('react-test-renderer');
const { act } = renderer;

jest.mock('../firebase', () => ({ auth: { currentUser: { getIdToken: async () => 'tok' } } }));

const fetchMock = jest.fn(() => Promise.resolve({ ok: true } as any));
const flush = () => act(async () => { await Promise.resolve(); await Promise.resolve(); });
const sent = () => fetchMock.mock.calls.map((c: any) => JSON.parse(c[1].body).open);

beforeEach(() => {
  (global as any).fetch = fetchMock;
  fetchMock.mockClear();
});
afterEach(() => { jest.useRealTimers(); });

it('an exam outranks a game, and each lock expires or is released', () => {
  const now = Date.now();
  lockAssessment('round:x', 'competition', now + 1000);
  lockAssessment('exam:x', 'exam', now + 5000);
  expect(openAssessment(now)).toBe('exam');
  unlockAssessment('exam:x');
  expect(openAssessment(now)).toBe('competition');
  expect(openAssessment(now + 2000)).toBeNull();
  unlockAssessment('round:x');
});

const render = (el: React.ReactElement) => {
  let r: any;
  act(() => { r = renderer.create(el); });
  return {
    text: () => JSON.stringify(r.toJSON()),
    rerender: (next: React.ReactElement) => act(() => { r.update(next); }),
    unmount: () => act(() => { r.unmount(); }),
  };
};

function Watch() { return <Text>{useAssessmentLock() ?? 'free'}</Text>; }

it('a screen re-reads when the lock is taken and when it runs out', () => {
  jest.useFakeTimers();
  const view = render(<Watch />);
  expect(view.text()).toContain('free');
  act(() => lockAssessment('exam:y', 'exam', Date.now() + 60_000));
  expect(view.text()).toContain('exam');
  act(() => { jest.advanceTimersByTime(61_000); });
  expect(view.text()).toContain('free');
  view.unmount(); // a mounted watcher would arm a real expiry timer for the next locks
  unlockAssessment('exam:y');
});

function Round({ playing }: { playing: boolean }) { useCompetitiveRound(playing); return null; }

it('a finished round releases the lock and tells the server both times', async () => {
  const view = render(<Round playing />);
  await flush();
  expect(openAssessment()).toBe('competition');
  view.rerender(<Round playing={false} />);
  await flush();
  expect(openAssessment()).toBeNull();
  expect(sent()).toEqual([true, false]);
});

it('leaving the screen mid-round keeps the lock until it expires', async () => {
  const view = render(<Round playing />);
  await flush();
  view.unmount();
  expect(openAssessment()).toBe('competition');
  expect(openAssessment(Date.now() + 11 * 60_000)).toBeNull();
});
