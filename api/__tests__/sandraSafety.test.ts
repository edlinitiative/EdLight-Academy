/**
 * Sandra safety: the exam / game lock in front of /api/chat, the "Signaler"
 * endpoint, and the minor-safety and scope rules of her prompt.
 */
type Data = Record<string, any>;
const store = new Map<string, Data>();
let autoId = 0;
let broken = false;

const snap = (path: string) => ({ id: path.split('/').pop() as string, exists: store.has(path), data: () => store.get(path) });
const docRef = (path: string) => ({
  id: path.split('/').pop() as string,
  get: async () => { if (broken) throw new Error('down'); return snap(path); },
  set: async (d: Data) => { store.set(path, d); },
  delete: async () => { store.delete(path); },
});

function query(path: string, filters: Array<[string, string, any]> = []): any {
  return {
    doc: (id?: string) => docRef(`${path}/${id || `auto${(autoId += 1)}`}`),
    add: async (d: Data) => { store.set(`${path}/auto${(autoId += 1)}`, d); },
    where: (f: string, op: string, v: any) => query(path, [...filters, [f, op, v]]),
    orderBy: () => query(path, filters),
    limit: () => query(path, filters),
    get: async () => {
      if (broken) throw new Error('down');
      const docs = [...store.keys()]
        .filter((k) => k.startsWith(`${path}/`) && !k.slice(path.length + 1).includes('/'))
        .filter((k) => filters.every(([f, op, v]) => {
          const x = store.get(k)![f];
          return op === 'in' ? v.includes(x) : op === '<=' ? x <= v : x === v;
        }))
        .map(snap);
      return { docs };
    },
  };
}
const mockDb = { collection: (p: string) => query(p), doc: (p: string) => docRef(p) };
const mockChat = jest.fn();
const mockRate = jest.fn();

jest.mock('firebase-admin/firestore', () => ({ FieldValue: { serverTimestamp: () => 'ts' } }));
jest.mock('../_lib/firebaseAdmin', () => ({ getDb: () => mockDb }));
jest.mock('../_lib/requireAuth', () => ({
  requireAuth: async () => 'u1',
  requireAdminUser: async (_q: unknown, res: any) => { res.status(403).json({ error: 'forbidden' }); return null; },
}));
jest.mock('../_lib/rateLimit', () => ({ checkRateLimit: (...a: unknown[]) => mockRate(...a) }));
jest.mock('../_lib/llm', () => ({ chatWithTools: () => mockChat(), embed: async () => [[0]], resolveLLMConfig: () => ({}), LLMError: class extends Error {} }));
jest.mock('../_lib/sandraTools', () => ({ SANDRA_TOOL_DEFS: [], createToolExecutor: () => () => null }));
jest.mock('../_lib/sandraProbes', () => ({ resolveOrigin: () => 'https://example.test' }));

import chat from '../chat';
import safety from '../sandra-safety';
import { EXAM_IDLE_MS, EXAM_MAX_MS, ROUND_TTL_MS, findOpenAssessment, LOCK_MESSAGE } from '../_lib/assessmentLock';
import { buildCanonicalExplainPrompt, buildSandraSystemPrompt } from '../_lib/sandraPrompt';

const NOW = 1_800_000_000_000;
const MIN = 60_000;
const find = (now = NOW) => findOpenAssessment(mockDb as any, 'u1', now);
const attempt = (id: string, over: Data = {}) =>
  store.set(`users/u1/examAttempts/${id}`, { status: 'in_progress', updated_at_ms: NOW, ...over });

function call(handler: typeof chat, body: Data, method = 'POST') {
  const out: { status?: number; body?: any } = {};
  const r: any = {
    setHeader: () => r,
    status: (s: number) => { out.status = s; return r; },
    json: (b: unknown) => { out.body = b; return r; },
  };
  return handler({ method, headers: {}, body } as any, r).then(() => out);
}

beforeEach(() => {
  store.clear();
  broken = false;
  mockChat.mockReset();
  mockRate.mockReset().mockResolvedValue({ allowed: true, remaining: 9, resetAt: 0 });
  jest.spyOn(console, 'error').mockImplementation(() => undefined);
});

describe('findOpenAssessment', () => {
  it('nothing open', async () => { expect(await find()).toBeNull(); });

  it('an exam in progress locks, then expires; a submitted one never does', async () => {
    attempt('bac-math-2019');
    expect(await find()).toBe('exam');
    expect(await find(NOW + EXAM_IDLE_MS + 1)).toBeNull();
    attempt('bac-math-2019', { status: 'submitted' });
    expect(await find()).toBeNull();
  });

  it('a timed paper stays locked for its remaining time, capped', async () => {
    attempt('bac-math-2019', { secondsLeft: 2 * 3600 });
    expect(await find(NOW + 90 * MIN)).toBe('exam');
    expect(await find(NOW + 121 * MIN)).toBeNull();
    attempt('bac-math-2019', { secondsLeft: 999_999 });
    expect(await find(NOW + EXAM_MAX_MS + 1)).toBeNull();
  });

  it('prefers the server timestamp over a wrong phone clock', async () => {
    attempt('bac-math-2019', { updated_at: { toMillis: () => NOW }, updated_at_ms: 0 });
    expect(await find()).toBe('exam');
  });

  it('practice sets do not lock (they carry "Explique-moi")', async () => {
    attempt('custom-daily-2026-12-31');
    attempt('custom-similar-abc');
    expect(await find()).toBeNull();
  });

  it('an arena championship the student is registered in', async () => {
    store.set('tournaments/t1', { state: 'live', startsAt: NOW });
    expect(await find()).toBeNull();
    store.set('tournaments/t1/players/u1', {});
    expect(await find()).toBe('competition');
    expect(await find(NOW + 7 * 60 * MIN)).toBeNull();
  });

  it('a live tournament room, only inside its window', async () => {
    store.set('users/u1/myTournaments/a', { tid: 'a', startsAt: NOW });
    store.set('userTournaments/a', { state: 'running', format: 'live', schedule: { startsAt: NOW, endsAt: NOW + 10 * MIN } });
    expect(await find()).toBe('competition');
    expect(await find(NOW + 30 * MIN)).toBeNull();
  });

  it('a week-long tournament locks only while an attempt is being played', async () => {
    const week = 7 * 24 * 60 * MIN;
    store.set('users/u1/myTournaments/b', { tid: 'b', startsAt: NOW });
    store.set('userTournaments/b', {
      state: 'running', format: 'window',
      schedule: { startsAt: NOW, endsAt: NOW + week, questionMs: 30_000, rounds: [{ index: 0, opensAt: NOW, closesAt: NOW + week }] },
    });
    expect(await find(NOW + MIN)).toBeNull();
    store.set('userTournaments/b/attempts/0_u1', { done: false, startedAt: NOW, servedAt: [NOW + MIN, 0] });
    expect(await find(NOW + 2 * MIN)).toBe('competition');
    expect(await find(NOW + 60 * MIN)).toBeNull();
    store.set('userTournaments/b/attempts/0_u1', { done: true, startedAt: NOW, servedAt: [NOW] });
    expect(await find(NOW + MIN)).toBeNull();
    store.set('userTournaments/b/claims/u1', { entryId: 'team1' });
    store.set('userTournaments/b/teamAttempts/0_team1', { done: false, startedAt: NOW, servedAt: [NOW] });
    expect(await find(NOW + MIN)).toBe('competition');
  });

  it('locks for the new round while the previous one is still inside its grace', async () => {
    store.set('users/u1/myTournaments/c', { tid: 'c', startsAt: NOW });
    store.set('userTournaments/c', {
      state: 'running', format: 'window',
      schedule: { startsAt: NOW, endsAt: NOW + 60 * MIN, questionMs: 30_000, rounds: [
        { index: 0, opensAt: NOW, closesAt: NOW + 10 * MIN }, { index: 1, opensAt: NOW + 10 * MIN, closesAt: NOW + 20 * MIN },
      ] },
    });
    store.set('userTournaments/c/attempts/1_u1', { done: false, startedAt: NOW + 10 * MIN, servedAt: [NOW + 10 * MIN] });
    expect(await find(NOW + 10 * MIN + 1_000)).toBe('competition');
  });

  it('a game signalled by the device, which expires and cannot be set far ahead', async () => {
    store.set('sandraRounds/u1', { until: NOW + ROUND_TTL_MS });
    expect(await find()).toBe('competition');
    expect(await find(NOW + ROUND_TTL_MS + 1)).toBeNull();
    store.set('sandraRounds/u1', { until: NOW + 365 * 24 * 60 * MIN });
    expect(await find()).toBeNull();
  });
});

describe('/api/chat while something is open', () => {
  it('answers with a notice in the chosen language: no model call, no quota, nothing stored', async () => {
    attempt('bac-math-2019', { updated_at_ms: Date.now() });
    const res = await call(chat, { message: 'Réponds à la question 3', lang: 'ht', conversationId: 'c1' });
    expect(res.status).toBe(200);
    expect(res.body).toMatchObject({ reply: LOCK_MESSAGE.exam.ht, blocked: 'exam', conversationId: 'c1' });
    expect(mockChat).not.toHaveBeenCalled();
    expect(mockRate).not.toHaveBeenCalled();
    expect([...store.keys()].some((k) => k.startsWith('chatConversations'))).toBe(false);
  });

  it('refuses, retryable, when the check itself fails', async () => {
    broken = true;
    const res = await call(chat, { message: 'Bonjou' });
    expect(res.status).toBe(503);
    expect(mockChat).not.toHaveBeenCalled();
  });
});

describe('/api/sandra-safety', () => {
  const reports = () => [...store.entries()].filter(([k]) => k.startsWith('sandraReports/')).map(([, v]) => v);

  it('stores a report and says whether the reply is really in the caller\'s conversation', async () => {
    store.set('chatConversations/c1', { uid: 'u1', messages: [{ role: 'assistant', text: 'Mauvaise réponse' }] });
    store.set('chatConversations/c2', { uid: 'other', messages: [{ role: 'assistant', text: 'Mauvaise réponse' }] });
    await call(safety, { action: 'report', replyText: 'Mauvaise réponse', prompt: 'Q', conversationId: 'c1' });
    await call(safety, { action: 'report', replyText: 'Mauvaise réponse', conversationId: 'c2' });
    expect(reports().map((r) => [r.uid, r.verified])).toEqual([['u1', true], ['u1', false]]);
  });

  it('rejects an empty report and an unknown action', async () => {
    expect((await call(safety, { action: 'report', replyText: ' ' })).status).toBe(400);
    expect((await call(safety, { action: 'x' })).status).toBe(400);
    expect(reports()).toHaveLength(0);
  });

  it('opens and closes a game signal', async () => {
    await call(safety, { action: 'round', open: true });
    expect(await findOpenAssessment(mockDb as any, 'u1')).toBe('competition');
    await call(safety, { action: 'round', open: false });
    expect(await findOpenAssessment(mockDb as any, 'u1')).toBeNull();
  });

  it('only admins read reports', async () => {
    expect((await call(safety, {}, 'GET')).status).toBe(403);
  });
});

describe('Sandra prompt rules', () => {
  const prompts = [
    buildSandraSystemPrompt({ lang: 'fr', chunks: [] }),
    buildSandraSystemPrompt({ lang: 'ht', chunks: [] }),
    buildCanonicalExplainPrompt({ lang: 'fr', chunks: [], question: { question: 'Q' } }).system,
  ];
  it('carries the safety rules on every student-facing path', () => {
    for (const p of prompts) {
      expect(p).toContain('N\'invente JAMAIS de numéro d\'urgence');
      expect(p).toContain('adulte de confiance');
      expect(p).toContain('Aucun contenu sexuel ni violent');
      expect(p).toContain('N\'arrange aucune rencontre');
    }
  });
  it('limits chat to school, studies, orientation and EdLight, without refusing a subject', () => {
    expect(prompts[0]).toContain('UNIQUEMENT');
    expect(prompts[0]).toContain('ne la refuse jamais');
  });
});
