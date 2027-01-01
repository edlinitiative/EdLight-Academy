/**
 * Vercel serverless function: POST /api/challenges/play
 * ────────────────────────────────────────────────────────
 * A duel round played on the server's terms: one question at a time, timed and
 * graded here, the answer disclosed only after the pick is in. Same model as
 * api/arena/answer and api/tournois/play.
 *
 *   { action: 'start', categoryId, size? }     a new duel to send (5 or 10)
 *   { action: 'start', code }                  play a duel received (one attempt)
 *   { action: 'question', sessionId, k }       deals question k and starts its clock
 *   { action: 'answer', sessionId, k, pick }   pick = option index, null = timeout
 *
 * The last answer mints the duel (create) or records the attempt and pays it
 * (accept). Every action is safe to repeat: a dealt question keeps its clock
 * and a graded answer keeps its grade.
 *
 * Sessions live at users/{uid}/duelSessions/{id} (no client rule: denied; gone
 * with the account). An accept session's id is the duel code.
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { Timestamp } from 'firebase-admin/firestore';
import { requireAuthDecoded } from '../_lib/requireAuth';
import { checkRateLimit } from '../_lib/rateLimit';
import { getDb } from '../_lib/firebaseAdmin';
import { blockState } from '../_lib/friends';
import { serverDuelBank } from '../_lib/duelBank';
import { duelIdentity, duelLinks, newCode, settleDuel, TTL_MS } from '../_lib/duels';
import { bankHash, correctText, type GradableQuestion } from '../../shared/duelGrading';
import {
  DUEL_LATE_GRACE_MS, DUEL_LIMIT_MS, DUEL_ROUND_SIZES, duelPoints, duelWinner,
} from '../../shared/duelPlay';

class Refusal extends Error {
  constructor(public status: number, public code: string) { super(code); }
}

const CODE_RE = /^[2-9A-Z]{8}$/;
const SESSION_RE = /^[A-Za-z0-9]{8,40}$/;
const millis = (v: any) => (v && typeof v.toMillis === 'function' ? v.toMillis() : Number(v) || 0);

function shuffled(n: number): number[] {
  const out = Array.from({ length: n }, (_, i) => i);
  for (let i = n - 1; i > 0; i--) {
    const j = Math.floor(Math.random() * (i + 1));
    [out[i], out[j]] = [out[j], out[i]];
  }
  return out;
}

/** The question as stored: option order fixed per session (the bank's is per instance). */
function freeze(raw: any) {
  const correct = correctText(raw as GradableQuestion);
  if (correct == null) throw new Refusal(409, 'bank_mismatch');
  const order = shuffled(raw.options.length);
  const ht = Array.isArray(raw.optionsHt) && raw.optionsHt.length === raw.options.length ? raw.optionsHt : null;
  const extra: Record<string, string> = {};
  for (const k of ['qHt', 'flag', 'flagIso', 'explanation', 'explanationHt']) {
    if (typeof raw[k] === 'string') extra[k] = raw[k];
  }
  return {
    q: String(raw.q),
    ...extra,
    options: order.map((i) => String(raw.options[i])),
    ...(ht ? { optionsHt: order.map((i) => String(ht[i])) } : {}),
    answer: order.indexOf(Number(raw.answer)),
  };
}

async function start(db: ReturnType<typeof getDb>, uid: string, body: any) {
  const code = typeof body.code === 'string' ? body.code.trim().toUpperCase() : '';
  let categoryId = typeof body.categoryId === 'string' ? body.categoryId.trim() : '';
  let idxs: number[];
  let duelHash: string | null = null;
  const sessions = db.collection(`users/${uid}/duelSessions`);

  if (code) {
    if (!CODE_RE.test(code)) throw new Refusal(400, 'invalid_code');
    const existing = (await sessions.doc(code).get()).data();
    if (existing) {
      if (existing.answers.length >= existing.questions.length) throw new Refusal(409, 'already_played');
      return { ok: true, sessionId: code, categoryId: existing.categoryId, total: existing.questions.length, k: existing.answers.length };
    }
    const c = (await db.doc(`challenges/${code}`).get()).data();
    if (!c) throw new Refusal(404, 'not_found');
    if (c.challengerUid === uid) throw new Refusal(400, 'self_challenge');
    if (c.opponent || c.status === 'played') throw new Refusal(409, 'already_played');
    const challengerUid = String(c.challengerUid || '');
    if (/^[A-Za-z0-9_-]{1,128}$/.test(challengerUid)) {
      const blocks = await blockState(db, uid, challengerUid);
      if (blocks.iBlocked) throw new Refusal(403, 'blocked');
      if (blocks.blockedMe) throw new Refusal(410, 'expired');
    }
    const expMs = millis(c.expiresAt);
    if (expMs && Date.now() > expMs) throw new Refusal(410, 'expired');
    categoryId = String(c.categoryId || '');
    idxs = Array.isArray(c.questionIdxs) ? c.questionIdxs : [];
    duelHash = typeof c.bankHash === 'string' ? c.bankHash : null;
  }

  const bank = /^[a-z0-9_-]{1,40}$/.test(categoryId) ? serverDuelBank(categoryId) : null;
  if (!bank) throw new Refusal(400, 'invalid_category');
  if (!code) {
    // The web sends 10 questions, the app 5.
    const size = DUEL_ROUND_SIZES.includes(body.size) ? body.size : DUEL_ROUND_SIZES[1];
    idxs = shuffled(bank.length).slice(0, size);
  }
  const hash = bankHash(bank);
  if ((duelHash && duelHash !== hash) || !idxs!.length || idxs!.some((i) => !bank[i])) {
    throw new Refusal(409, 'bank_mismatch');
  }

  const ref = code ? sessions.doc(code) : sessions.doc();
  const questions = idxs!.map((i) => freeze(bank[i]));
  try {
    await ref.create({
      kind: code ? 'accept' : 'create',
      ...(code ? { code } : {}),
      categoryId,
      idxs: idxs!,
      bankHash: hash,
      questions,
      answers: [],
      dealtAt: {},
      createdAt: Date.now(),
    });
  } catch (err: any) {
    // Two taps at once: the session that landed first is the one to play.
    if (!(await ref.get()).exists) throw err;
  }
  return { ok: true, sessionId: ref.id, categoryId, total: questions.length, k: 0 };
}

async function deal(db: ReturnType<typeof getDb>, uid: string, sessionId: string, k: number) {
  const ref = db.doc(`users/${uid}/duelSessions/${sessionId}`);
  return db.runTransaction(async (tx) => {
    const s = (await tx.get(ref)).data();
    if (!s) throw new Refusal(404, 'not_found');
    if (k !== s.answers.length || k >= s.questions.length) throw new Refusal(409, 'out_of_turn');
    const now = Date.now();
    const dealtAt: number = s.dealtAt?.[k] ?? now;
    if (s.dealtAt?.[k] == null) tx.update(ref, { dealtAt: { ...s.dealtAt, [k]: dealtAt } });
    const { answer: _a, explanation: _e, explanationHt: _h, ...question } = s.questions[k];
    return { ok: true, k, question, limitMs: DUEL_LIMIT_MS, elapsedMs: now - dealtAt };
  });
}

async function answer(
  db: ReturnType<typeof getDb>,
  uid: string,
  tokenName: string | undefined,
  sessionId: string,
  k: number,
  pick: number | null,
) {
  const ref = db.doc(`users/${uid}/duelSessions/${sessionId}`);
  const me = await duelIdentity(db, uid, tokenName);
  const out = await db.runTransaction(async (tx) => {
    const s = (await tx.get(ref)).data() as any;
    if (!s) throw new Refusal(404, 'not_found');
    const total: number = s.questions.length;
    if (!Number.isInteger(k) || k < 0 || k >= total) throw new Refusal(400, 'invalid_question');
    const q = s.questions[k];
    const reveal = (a: any) => ({
      ok: true,
      k,
      correct: a.correct,
      timedOut: a.timedOut,
      points: a.points,
      answerIndex: q.answer,
      ...(q.explanation ? { explanation: q.explanation } : {}),
      ...(q.explanationHt ? { explanationHt: q.explanationHt } : {}),
    });
    if (k < s.answers.length) {
      return {
        body: {
          ...reveal(s.answers[k]),
          ...(k === total - 1 && s.result ? { result: s.result } : {}),
          ...(k === total - 1 && s.resultError ? { resultError: s.resultError } : {}),
        },
        settle: null,
      };
    }
    const dealtAt = s.dealtAt?.[k];
    if (k !== s.answers.length || dealtAt == null) throw new Refusal(409, 'out_of_turn');

    const elapsed = Date.now() - dealtAt;
    const timedOut = pick === null || elapsed > DUEL_LIMIT_MS + DUEL_LATE_GRACE_MS;
    const correct = !timedOut && pick === q.answer;
    const graded = { pick, correct, timedOut, points: duelPoints(correct, elapsed), ms: elapsed };
    const answers = [...s.answers, graded];
    if (k < total - 1) {
      tx.update(ref, { answers });
      return { body: reveal(graded), settle: null };
    }

    // The last answer: the round is the duel.
    const score = answers.filter((a) => a.correct).length;
    const points = answers.reduce((sum, a) => sum + a.points, 0);
    const now = Date.now();

    if (s.kind === 'create') {
      const code = newCode();
      const codeRef = db.doc(`challenges/${code}`);
      if ((await tx.get(codeRef)).exists) throw new Refusal(503, 'code_collision');
      const result = { code, score, points, total, ...duelLinks(code), expiresAt: now + TTL_MS };
      tx.set(codeRef, {
        code,
        challengerUid: uid,
        challengerName: me.name,
        ...(me.avatar ? { challengerAvatar: me.avatar } : {}),
        categoryId: s.categoryId,
        questionIdxs: s.idxs,
        total,
        challengerScore: score,
        challengerPoints: points,
        challengerScoreSource: 'server',
        bankHash: s.bankHash,
        createdAt: Timestamp.fromMillis(now),
        expiresAt: Timestamp.fromMillis(now + TTL_MS),
        opponent: null,
        status: 'open',
      });
      tx.update(ref, { answers, result });
      return { body: { ...reveal(graded), result }, settle: null };
    }

    const codeRef = db.doc(`challenges/${s.code}`);
    const c = (await tx.get(codeRef)).data() as any;
    if (!c || c.opponent || c.status === 'played') {
      // Someone else finished first.
      tx.update(ref, { answers, resultError: 'already_played' });
      return { body: { ...reveal(graded), resultError: 'already_played' }, settle: null };
    }
    const challenger = {
      score: Number(c.challengerScore) || 0,
      points: typeof c.challengerPoints === 'number' ? c.challengerPoints : null,
      source: c.challengerScoreSource,
    };
    const opponent = { score, points, source: 'server' };
    const winner = duelWinner(challenger, opponent);
    const result = {
      code: s.code,
      score,
      points,
      total,
      result: winner === 'tie' ? 'tie' : winner === 'opponent' ? 'won' : 'lost',
      challengerScore: challenger.score,
      challengerPoints: challenger.points,
      opponentScore: score,
      xpAwarded: 0,
    };
    tx.update(codeRef, {
      opponent: {
        uid, name: me.name, ...(me.avatar ? { avatar: me.avatar } : {}),
        score, points, scoreSource: 'server', playedAt: Timestamp.now(),
      },
      status: 'played',
    });
    tx.update(ref, { answers, result });
    return {
      body: { ...reveal(graded), result },
      settle: {
        code: s.code, challengerUid: String(c.challengerUid), opponentUid: uid,
        opponentName: me.name, challenger, opponent, total,
      },
    };
  });

  if (out.settle) {
    const { xpAwarded } = await settleDuel(db, out.settle);
    const result = { ...(out.body as any).result, xpAwarded };
    await ref.update({ result }).catch(() => {});
    return { ...out.body, result };
  }
  return out.body;
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'method_not_allowed' });
    return;
  }
  const decoded = await requireAuthDecoded(req, res);
  if (!decoded) return;
  const { uid, name } = decoded;

  try {
    const body: any = typeof req.body === 'string' ? JSON.parse(req.body || '{}') : req.body || {};
    const action = body.action;
    // A new round also spends the create/accept allowance, so rounds cannot be rerolled without end.
    const buckets = action === 'start' ? ['challenge-play', body.code ? 'challenge-accept' : 'challenge-create'] : ['challenge-play'];
    for (const bucket of buckets) {
      const { allowed, resetAt } = await checkRateLimit(uid, bucket);
      if (!allowed) {
        res.setHeader('Retry-After', String(Math.ceil((resetAt - Date.now()) / 1000)));
        res.status(429).json({ error: 'rate_limit_exceeded' });
        return;
      }
    }
    const db = getDb();
    if (action === 'start') {
      res.status(200).json(await start(db, uid, body));
      return;
    }
    const sessionId = String(body.sessionId || '');
    const k = Number(body.k);
    if (!SESSION_RE.test(sessionId) || !Number.isInteger(k) || k < 0) throw new Refusal(400, 'invalid_request');
    if (action === 'question') {
      res.status(200).json(await deal(db, uid, sessionId, k));
      return;
    }
    if (action === 'answer') {
      const pick = Number.isInteger(body.pick) ? (body.pick as number) : null;
      res.status(200).json(await answer(db, uid, name, sessionId, k, pick));
      return;
    }
    throw new Refusal(400, 'invalid_action');
  } catch (err) {
    if (err instanceof Refusal) {
      res.status(err.status).json({ error: err.code });
      return;
    }
    console.error('[challenges/play] error:', err);
    res.status(500).json({ error: 'write_failed' });
  }
}
