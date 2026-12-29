/**
 * usePercentile (SPEC-PERCENTILE §5): the row hides with no doc, a group under
 * 50 or the switch off; shows "Top X %" with the real n, or the student's own
 * gain while no group exists; Kreyòl strings.
 */
import React from 'react';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';

const renderer: { create(el: React.ReactElement): { unmount(): void } } = require('react-test-renderer');
const { act }: { act(cb: () => unknown): Promise<void> } = require('react-test-renderer');

const DAY = 86_400_000;
const NOW = Date.now();
const mockState: any = { language: 'fr', isAuthenticated: true, user: { uid: 'u1' } };
const mockEnv: any = { doc: null, optedIn: true, exam: { kind: 'bac', own: true, track: 'SMP' }, pct: 95, q: 40 };

jest.mock('../../contexts/store', () => ({ __esModule: true, default: (sel: any) => sel(mockState) }));
jest.mock('../../services/firebase', () => ({ db: {} }));
jest.mock('firebase/firestore', () => ({
  doc: jest.fn(() => ({})),
  getDoc: jest.fn(async () => ({ exists: () => !!mockEnv.doc, data: () => mockEnv.doc })),
}));
jest.mock('../useTrivia', () => ({ useTrivia: () => ({ profile: { leaderboard: { optedIn: mockEnv.optedIn } } }) }));
jest.mock('../../utils/examReadinessHistory', () => ({
  buildReadinessHistory: () => ({ bySubject: { 'Mathématiques': 'series' } }),
  trendOver: (series: any) => (series === 'series' ? mockEnv.trend ?? null : null),
}));
jest.mock('../useMonBac', () => ({
  useMonBacCore: () => ({
    exam: mockEnv.exam,
    prep: { rows: [{ subject: 'Mathématiques', pct: mockEnv.pct, questions: mockEnv.q, exams: 1, lastAt: mockEnv.lastAt }] },
    prepInputs: {},
  }),
}));

import { usePercentile } from '../usePercentile';
import { histogramOf, STANDING_VERSION } from '../../../../shared/percentile';

/** 63 SMP students spread over 0..99 in Maths: 95 % is in the top 5 %. */
const smpDoc = (n = 63, over: any = {}) => ({
  v: STANDING_VERSION, generatedAtMs: NOW - DAY, windowDays: 30, minN: 50,
  groups: { 'bac:SMP:Mathématiques': { n, hist: histogramOf(Array.from({ length: n }, (_, i) => (99 * i) / (n - 1))) } },
  ...over,
});

async function seen(subject = 'Mathématiques') {
  let out: any = 'unset';
  const qc = new QueryClient({ defaultOptions: { queries: { retry: false, gcTime: Infinity } } });
  function Probe() { out = usePercentile()(subject); return null; }
  let r: any;
  await act(async () => { r = renderer.create(<QueryClientProvider client={qc}><Probe /></QueryClientProvider>); });
  await act(async () => { await new Promise((res) => setTimeout(res, 0)); });
  await act(async () => { r.unmount(); });
  qc.clear();
  return out;
}

beforeEach(() => {
  mockState.language = 'fr'; mockState.isAuthenticated = true; mockState.user = { uid: 'u1' };
  Object.assign(mockEnv, { doc: null, optedIn: true, exam: { kind: 'bac', own: true, track: 'SMP' }, pct: 95, q: 40, trend: null, lastAt: NOW - DAY });
});

describe('usePercentile', () => {
  it('Top X % with the real n', async () => {
    mockEnv.doc = smpDoc();
    const p = await seen();
    expect(p.label).toMatchObject({ value: 'Top 5 %', meta: 'parmi 63 élèves SMP' });
  });

  it('Kreyòl', async () => {
    mockEnv.doc = smpDoc();
    mockState.language = 'ht';
    expect((await seen()).label.meta).toBe('pami 63 elèv SMP');
    mockEnv.doc = null; mockEnv.trend = 6;
    expect((await seen()).label.value).toBe('+6 pwen nan 30 j');
  });

  it('hides with no doc, a group under 50, or the board switch off (no gain to show)', async () => {
    expect(await seen()).toBeNull();
    mockEnv.doc = smpDoc(40, { groups: { 'bac:SMP:Mathématiques': { n: 40, hist: histogramOf(Array(40).fill(10)) } } });
    expect(await seen()).toBeNull();
    mockEnv.doc = smpDoc(); mockEnv.optedIn = false;
    expect(await seen()).toBeNull();
  });

  it('the dark launch: own gain when ≥ 2 points, else nothing', async () => {
    mockEnv.doc = smpDoc(0, { groups: {} });
    mockEnv.trend = 6;
    expect((await seen()).label.value).toBe('+6 pts en 30 j');
    mockEnv.trend = 1;
    expect(await seen()).toBeNull();
  });

  it('guests and non-Bac exams see nothing', async () => {
    mockEnv.doc = smpDoc(); mockEnv.trend = 6;
    mockState.isAuthenticated = false; mockState.user = null;
    expect(await seen()).toBeNull();
    mockState.isAuthenticated = true; mockState.user = { uid: 'u1' };
    mockEnv.exam = { kind: '9e', own: true, track: null };
    expect(await seen()).toBeNull();
  });
});
