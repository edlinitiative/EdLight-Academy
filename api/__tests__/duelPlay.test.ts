/**
 * Server-played duels (api/challenges/play): no answer leaves the server before
 * the pick, the server's clock prices delay, and a seen round cannot be
 * restated through the older accept endpoint.
 */
import { FakeDb } from './helpers/fakeFirestore';
import { duelPoints, duelWinner } from '../../shared/duelPlay';

const mockBank = Array.from({ length: 12 }, (_, i) => ({
  q: `Question ${i} ?`, options: [`bon${i}`, `faux${i}a`, `faux${i}b`, `faux${i}c`], answer: 0, explanation: `secret${i}`,
}));

const mockDb = new FakeDb();
let mockUid = 'chal';
jest.mock('../_lib/firebaseAdmin', () => ({ getDb: () => mockDb }));
jest.mock('../_lib/requireAuth', () => ({ requireAuthDecoded: async () => ({ uid: mockUid, name: 'Ana B' }) }));
jest.mock('../_lib/rateLimit', () => ({ checkRateLimit: async () => ({ allowed: true, remaining: 5, resetAt: 0 }) }));
jest.mock('../_lib/expoPush', () => ({ sendExpoPushToUser: async () => undefined }));
jest.mock('../_lib/duelBank', () => ({ serverDuelBank: (id: string) => (id === 'capitals' ? mockBank : null) }));
jest.mock('firebase-admin/firestore', () => {
  class Timestamp {
    mockMs: number;
    constructor(v: number) { this.mockMs = v; }
    static fromMillis(ms: number) { return new Timestamp(ms); }
    static now() { return new Timestamp(Date.now()); }
    toMillis() { return this.mockMs; }
    toJSON() { return this.mockMs; }
  }
  return { Timestamp, FieldValue: { increment: (n: number) => n, serverTimestamp: () => 0 } };
});

import playHandler from '../challenges/play';
import acceptHandler from '../challenges/accept';
import createHandler from '../challenges/create';

function call(h: any, body: Record<string, unknown>) {
  const out: { status?: number; body?: any } = {};
  const r: any = {
    setHeader: () => r,
    status: (s: number) => { out.status = s; return r; },
    json: (b: unknown) => { out.body = b; return r; },
  };
  return h({ method: 'POST', headers: {}, body }, r).then(() => out);
}
const play = (body: Record<string, unknown>) => call(playHandler, body);

let now = 1_800_000_000_000;
beforeEach(() => {
  mockDb.store.clear();
  jest.spyOn(Date, 'now').mockImplementation(() => now);
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
  delete process.env.DUEL_SERVER_PLAY_ONLY;
});
afterEach(() => jest.restoreAllMocks());

/** Plays a whole session; `right` says which questions to get right, each after `ms`. */
async function round(sessionId: string, total: number, right: (k: number) => boolean, ms = 2_000) {
  let last: any;
  for (let k = 0; k < total; k++) {
    const dealt = await play({ action: 'question', sessionId, k });
    const correct = dealt.body.question.options.findIndex((o: string) => o.startsWith('bon'));
    now += ms;
    last = await play({ action: 'answer', sessionId, k, pick: right(k) ? correct : (correct + 1) % 4 });
  }
  return last.body;
}

async function mint(ms = 2_000, right: (k: number) => boolean = () => true) {
  mockUid = 'chal';
  const s = await play({ action: 'start', categoryId: 'capitals', size: 5 });
  return (await round(s.body.sessionId, 5, right, ms)).result;
}

it('speed points fall with delay and a wrong answer is worth nothing', () => {
  expect([duelPoints(true, 3_000), duelPoints(true, 9_000), duelPoints(true, 14_000), duelPoints(false, 100)])
    .toEqual([1000, 700, 500, 0]);
  expect(duelWinner({ score: 5, points: 2500 }, { score: 4, points: 4000 })).toBe('opponent');
  expect(duelWinner({ score: 5 }, { score: 4, points: 4000 })).toBe('challenger');
});

it('deals a question without its answer and grades only after the pick', async () => {
  const s = await play({ action: 'start', categoryId: 'capitals' });
  expect(s.body).toMatchObject({ total: 10, k: 0 });
  expect(JSON.stringify(s.body)).not.toMatch(/Question|bon|secret/);
  const dealt = await play({ action: 'question', sessionId: s.body.sessionId, k: 0 });
  expect(Object.keys(dealt.body.question).sort()).toEqual(['options', 'q']);
  expect(JSON.stringify(dealt.body)).not.toMatch(/secret|answer/);
  // The next question is not for the asking.
  expect((await play({ action: 'question', sessionId: s.body.sessionId, k: 1 })).status).toBe(409);
  const graded = await play({ action: 'answer', sessionId: s.body.sessionId, k: 0, pick: 0 });
  expect(graded.body.explanation).toMatch(/secret/);
});

it('keeps the first grade and the first clock', async () => {
  const s = await play({ action: 'start', categoryId: 'capitals', size: 5 });
  const id = s.body.sessionId;
  const a = await play({ action: 'question', sessionId: id, k: 0 });
  const right = a.body.question.options.findIndex((o: string) => o.startsWith('bon'));
  now += 9_000;
  expect((await play({ action: 'question', sessionId: id, k: 0 })).body.elapsedMs).toBe(9_000);
  const first = await play({ action: 'answer', sessionId: id, k: 0, pick: (right + 1) % 4 });
  const again = await play({ action: 'answer', sessionId: id, k: 0, pick: right });
  expect(first.body.correct).toBe(false);
  expect(again.body).toEqual(first.body);
});

it('a pick after the limit is a timeout', async () => {
  const result = await mint(30_000);
  expect(result).toMatchObject({ score: 0, points: 0 });
});

it('the same correct answers score less when they arrive late, and lose', async () => {
  const minted = await mint(2_000);
  expect(mockDb.store.get(`challenges/${minted.code}`)).toMatchObject({
    challengerScore: 5, challengerPoints: 5000, challengerScoreSource: 'server', total: 5,
  });
  mockUid = 'opp';
  const s = await play({ action: 'start', code: minted.code });
  const done = await round(s.body.sessionId, 5, () => true, 9_000);
  expect(done.result).toMatchObject({ result: 'lost', opponentScore: 5, challengerScore: 5, points: 3500, xpAwarded: 0 });
  expect((mockDb.store.get(`challenges/${minted.code}`) as any).opponent).toMatchObject({ points: 3500, scoreSource: 'server' });
  expect((await play({ action: 'start', code: minted.code })).body.error).toBe('already_played');
});

it('pays the faster opponent once, even if the last answer is sent twice', async () => {
  const minted = await mint(9_000);
  mockUid = 'opp';
  const s = await play({ action: 'start', code: minted.code });
  const done = await round(s.body.sessionId, 5, () => true, 2_000);
  expect(done.result).toMatchObject({ result: 'won', xpAwarded: 20 });
  const xp = () => (mockDb.store.get('leaderboards/all-time/entries/opp') as any).xp;
  const again = await play({ action: 'answer', sessionId: s.body.sessionId, k: 4, pick: 0 });
  expect(again.body.result).toEqual(done.result);
  expect(xp()).toBe(20); // the fake stores the increment itself
});

it('once a server round has started, the older endpoint cannot record a score for it', async () => {
  const minted = await mint();
  mockUid = 'opp';
  await play({ action: 'start', code: minted.code });
  const a = await call(acceptHandler, { code: minted.code, score: 5 });
  expect(a.status).toBe(409);
  expect((mockDb.store.get(`challenges/${minted.code}`) as any).opponent).toBeNull();
});

it('phase 2: score-posting builds are refused, server rounds still work', async () => {
  process.env.DUEL_SERVER_PLAY_ONLY = 'true';
  mockUid = 'chal';
  expect((await call(createHandler, { categoryId: 'capitals', questionIdxs: [0], score: 1 })).status).toBe(426);
  expect((await call(acceptHandler, { code: 'ABCDEFGH', score: 1 })).status).toBe(426);
  expect((await mint()).code).toMatch(/^[2-9A-Z]{8}$/);
});

it('wins on an unchecked score are paid three times a day', async () => {
  const paid: number[] = [];
  for (let i = 0; i < 4; i++) {
    mockUid = 'chal';
    const c = await call(createHandler, { categoryId: 'capitals', questionIdxs: [0, 1], score: 0 });
    mockUid = 'opp';
    paid.push((await call(acceptHandler, { code: c.body.code, score: 2 })).body.xpAwarded);
  }
  expect(paid).toEqual([20, 20, 20, 0]);
});
