/**
 * What the duel endpoints share (api/challenges/create, accept, play): the
 * public name on a duel card, the XP payout and the "it came back" push.
 */
import { randomBytes } from 'node:crypto';
import { FieldValue } from 'firebase-admin/firestore';
import type { getDb } from './firebaseAdmin';
import { cleanAvatar } from '../../src/arena-art/avatars/avatarConfig';
import { sendExpoPushToUser } from './expoPush';
import { duelWinner, type DuelWinner } from '../../shared/duelPlay';

type Db = ReturnType<typeof getDb>;

/** Duel stakes — winner takes WIN_XP, a tie pays TIE_XP to each side. */
export const WIN_XP = 20;
export const TIE_XP = 10;
/** Challenge links stay valid this long. */
export const TTL_MS = 7 * 24 * 60 * 60 * 1000;
/** Paid duels per day won on a score no server ever checked (older builds). */
export const UNVERIFIED_PAID_PER_DAY = 3;

/**
 * Phase 2 of the rollout: once the builds that post their own score are gone,
 * set DUEL_SERVER_PLAY_ONLY=true and only server-played rounds are accepted.
 */
export const serverPlayOnly = (): boolean => process.env.DUEL_SERVER_PLAY_ONLY === 'true';

function isValidAlias(name: unknown): boolean {
  return /\p{L}/u.test(String(name ?? ''));
}

/** "Ted Olivier Jacquet" → "Ted J." (same derivation as leaderboard/award). */
function defaultAlias(name: string | undefined): string | null {
  const parts = String(name || '').trim().split(/\s+/).filter(Boolean);
  if (!parts.length || !isValidAlias(parts[0])) return null;
  const first = parts[0].slice(0, 30);
  const lastInitial = parts.length > 1 ? ` ${parts[parts.length - 1][0].toUpperCase()}.` : '';
  return `${first}${lastInitial}`;
}

/** Stored board alias first, else derived from the verified token name; avatar re-sanitized. */
export async function duelIdentity(db: Db, uid: string, tokenName: string | undefined) {
  let name: string | null = null;
  try {
    const entry = (await db.doc(`leaderboards/all-time/entries/${uid}`).get()).data();
    if (entry && entry.hidden !== true && isValidAlias(entry.displayName)) {
      name = String(entry.displayName).slice(0, 40);
    }
  } catch {
    /* best-effort */
  }
  if (!name) name = defaultAlias(tokenName);
  let avatar: string | null = null;
  try {
    avatar = cleanAvatar((await db.doc(`users/${uid}`).get()).data()?.avatar);
  } catch {
    /* best-effort */
  }
  return { name, avatar };
}

/** 8-char code from an unambiguous alphabet (no 0/O/1/I/L). */
const CODE_ALPHABET = '23456789ABCDEFGHJKMNPQRSTUVWXYZ';
export function newCode(): string {
  const bytes = randomBytes(8);
  let out = '';
  for (let i = 0; i < 8; i++) out += CODE_ALPHABET[bytes[i] % CODE_ALPHABET.length];
  return out;
}

export function duelLinks(code: string) {
  return { url: `https://academy.edlight.org/defi/${code}`, appUrl: `edlight://defi/${code}` };
}

/** ISO-8601 week id — identical logic to leaderboardService/award.ts. */
function weekId(date = new Date()): string {
  const d = new Date(Date.UTC(date.getFullYear(), date.getMonth(), date.getDate()));
  const dayNum = (d.getUTCDay() + 6) % 7;
  d.setUTCDate(d.getUTCDate() - dayNum + 3);
  const firstThursday = new Date(Date.UTC(d.getUTCFullYear(), 0, 4));
  const firstDayNum = (firstThursday.getUTCDay() + 6) % 7;
  firstThursday.setUTCDate(firstThursday.getUTCDate() - firstDayNum + 3);
  const week = 1 + Math.round((d.getTime() - firstThursday.getTime()) / (7 * 86_400_000));
  return `${d.getUTCFullYear()}-W${String(week).padStart(2, '0')}`;
}

/** Takes one of the day's paid unverified wins; false when they are used up. */
async function claimUnverifiedWin(db: Db, uid: string): Promise<boolean> {
  const ref = db.doc(`users/${uid}/serverOps/duelUnverified`);
  const day = new Date().toISOString().slice(0, 10);
  return db.runTransaction(async (tx) => {
    const prev = (await tx.get(ref)).data();
    const n = prev?.day === day ? Number(prev.n) || 0 : 0;
    if (n >= UNVERIFIED_PAID_PER_DAY) return false;
    tx.set(ref, { day, n: n + 1 });
    return true;
  });
}

interface Side {
  score: number;
  points?: number | null;
  /** 'client' = the number came from the device and nothing checked it. */
  source?: string;
}

/**
 * Pay the duel and tell the challenger. Best-effort, after the result is
 * recorded. Returns the verdict and what the opponent (the caller) earned.
 */
export async function settleDuel(db: Db, duel: {
  code: string;
  challengerUid: string;
  opponentUid: string;
  opponentName: string | null;
  challenger: Side;
  opponent: Side;
  total: number;
}): Promise<{ winner: DuelWinner; xpAwarded: number }> {
  const winner = duelWinner(duel.challenger, duel.opponent);
  const tie = winner === 'tie';
  const id = weekId();
  const payout = async (toUid: string, side: Side, xp: number): Promise<number> => {
    if (side.source === 'client' && !(await claimUnverifiedWin(db, toUid))) return 0;
    const patch = { uid: toUid, xp: FieldValue.increment(xp), updatedAt: FieldValue.serverTimestamp() };
    await Promise.all([
      db.doc(`leaderboards/${id}/entries/${toUid}`).set({ ...patch, weekId: id }, { merge: true }),
      db.doc(`leaderboards/all-time/entries/${toUid}`).set(patch, { merge: true }),
      // The gamification profile drives the level the student SEES, and every
      // other XP path writes it client-side, so it must be bumped here too.
      db.doc(`users/${toUid}/gamification/profile`).set(
        { xp: FieldValue.increment(xp), updatedAt: FieldValue.serverTimestamp() },
        { merge: true },
      ),
    ]);
    return xp;
  };

  let xpAwarded = 0;
  try {
    if (tie) {
      [xpAwarded] = await Promise.all([
        payout(duel.opponentUid, duel.opponent, TIE_XP),
        payout(duel.challengerUid, duel.challenger, TIE_XP),
      ]);
    } else if (winner === 'opponent') {
      xpAwarded = await payout(duel.opponentUid, duel.opponent, WIN_XP);
    } else {
      await payout(duel.challengerUid, duel.challenger, WIN_XP);
    }
  } catch (err) {
    console.error('[duels] payout error:', err);
  }

  // Without this the duel only ran one way: you sent a link and never found
  // out what happened unless you thought to re-open your own link.
  try {
    const u = (await db.doc(`users/${duel.challengerUid}`).get()).data() as any ?? {};
    const ht = (u?.prefs?.language || u?.language) === 'ht';
    const who = duel.opponentName || (ht ? 'Yon zanmi' : 'Un ami');
    const line = `${duel.opponent.score}/${duel.total} ${ht ? 'kont' : 'contre'} ${duel.challenger.score}/${duel.total}`;
    const beaten = winner === 'opponent';
    await sendExpoPushToUser(duel.challengerUid, {
      title: tie
        ? (ht ? `Egalite ak ${who}` : `Égalité avec ${who}`)
        : beaten
          ? (ht ? `${who} bat ou` : `${who} t'a battu`)
          : (ht ? `Ou bat ${who}` : `Tu as battu ${who}`),
      body: beaten
        ? `${line} · ${ht ? 'Pran revanj ou' : 'Prends ta revanche'}`
        : `${line} · ${ht ? 'Defye yon lòt moun' : 'Défie quelqu\'un d\'autre'}`,
      data: { type: 'duel-result', code: duel.code, tab: 'trivia' },
    });
  } catch (err) {
    console.error('[duels] push error:', err);
  }

  return { winner, xpAwarded };
}
