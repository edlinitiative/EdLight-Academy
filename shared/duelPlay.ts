/**
 * Server-played duels (api/challenges/play): the server deals one question at a
 * time, times it, grades it, and only then says what the answer was. Shared by
 * the API, the web and the app.
 */

/** Seconds on screen per question. */
export const DUEL_LIMIT_MS = 15_000;
/** Taken off the server's measure, so a slow network is not taxed. */
export const DUEL_NETWORK_ALLOWANCE_MS = 3_000;
/** A pick received later than limit + this is a timeout. */
export const DUEL_LATE_GRACE_MS = 3_000;
export const DUEL_ROUND_SIZES = [5, 10];

/** Speed points: a correct answer is worth less the longer it took. */
export function duelPoints(correct: boolean, elapsedMs: number): number {
  if (!correct) return 0;
  const ms = Math.max(0, elapsedMs - DUEL_NETWORK_ALLOWANCE_MS);
  if (ms <= 5_000) return 1000;
  if (ms <= 10_000) return 700;
  return 500;
}

export type DuelWinner = 'challenger' | 'opponent' | 'tie';

/**
 * Who won. Points decide when BOTH sides were timed by the server; a duel with
 * one untimed side (an older build) is decided on correct answers, as before.
 */
export function duelWinner(
  challenger: { score: number; points?: number | null },
  opponent: { score: number; points?: number | null },
): DuelWinner {
  const timed = typeof challenger.points === 'number' && typeof opponent.points === 'number';
  const a = timed ? (challenger.points as number) : challenger.score;
  const b = timed ? (opponent.points as number) : opponent.score;
  return a > b ? 'challenger' : b > a ? 'opponent' : 'tie';
}

/** A question as dealt: no answer, no explanation. */
export interface DealtQuestion {
  q: string;
  qHt?: string;
  options: string[];
  optionsHt?: string[];
  flag?: string;
  flagIso?: string;
}

export interface DuelPlayStart {
  ok: true;
  sessionId: string;
  categoryId: string;
  total: number;
  /** The next question to answer (> 0 when resuming). */
  k: number;
}

export interface DuelPlayResult {
  /** 'create': the duel just minted. 'accept': how it ended. */
  code: string;
  score: number;
  points: number;
  total: number;
  url?: string;
  appUrl?: string;
  expiresAt?: number;
  result?: 'won' | 'lost' | 'tie';
  challengerScore?: number;
  challengerPoints?: number | null;
  opponentScore?: number;
  xpAwarded?: number;
}

export interface DuelPlayGrade {
  ok: true;
  k: number;
  correct: boolean;
  timedOut: boolean;
  answerIndex: number;
  explanation?: string;
  explanationHt?: string;
  points: number;
  /** Present on the last question. */
  result?: DuelPlayResult;
  /** The last question was graded but the duel could not be recorded. */
  resultError?: string;
}

/* ─── Client side ─────────────────────────────────────────────────────────── */

/** POSTs to /api/challenges/play: the reply, `{ error }` on refusal, null offline. */
export type DuelPost = (payload: Record<string, unknown>) => Promise<any | null>;

export interface DuelDriver {
  total: number;
  /** First unanswered question (> 0 when resuming). */
  startK: number;
  question(k: number): Promise<{ question?: DealtQuestion; elapsedMs?: number; error?: string }>;
  /** Safe to call again after a failure: the first grade stands. */
  answer(k: number, pick: number | null): Promise<{ grade?: DuelPlayGrade; error?: string }>;
}

export async function startDuel(
  post: DuelPost,
  target: { code: string } | { categoryId: string; size: number },
): Promise<{ driver?: DuelDriver; error?: string }> {
  const call = async (payload: Record<string, unknown>): Promise<any> => {
    try {
      const r = await post(payload);
      if (!r) return { error: 'network' };
      return r.error || !r.ok ? { error: String(r.error || 'unknown') } : r;
    } catch {
      return { error: 'network' };
    }
  };
  const s = await call({ action: 'start', ...target });
  if (s.error) return { error: s.error };
  const { sessionId, total } = s as DuelPlayStart;
  return {
    driver: {
      total,
      startK: (s as DuelPlayStart).k,
      question: async (k) => {
        const r = await call({ action: 'question', sessionId, k });
        return r.error ? { error: r.error } : { question: r.question, elapsedMs: r.elapsedMs };
      },
      answer: async (k, pick) => {
        const r = await call({ action: 'answer', sessionId, k, pick });
        return r.error ? { error: r.error } : { grade: r as DuelPlayGrade };
      },
    },
  };
}
