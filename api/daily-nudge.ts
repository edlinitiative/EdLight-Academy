/**
 * GET|POST /api/daily-nudge  (cron dispatcher)
 * ---------------------------------------------------------------------------
 * The every-morning habit nudge: at 6am Haiti time, email (and push, where a
 * token exists) every learner who hasn't practised yet today.
 *
 * Two flavours, chosen per user by classifyNudge():
 *   • streak-at-risk → they played YESTERDAY but not today, so their streak is
 *     on the line this morning.
 *   • daily          → everyone else who hasn't played today.
 * Someone who already played today gets nothing.
 *
 * Why this exists alongside its two siblings:
 *   • send-reminders.ts delivers reminders users scheduled THEMSELVES. Nothing
 *     ever wrote to that queue, so it has never sent anything.
 *   • reengagement.ts calls back IDLE users (3+ / 7+ days) at midday, at most
 *     one email per 14 days.
 *   • this job is the daily habit loop, and is the only one that runs at 6am.
 *
 * Reach note: 104 of 105 users have an email address; only 8 have a push token.
 * Email is the primary channel here, push is the bonus.
 *
 * Timing: Vercel crons are UTC and Haiti observes DST, so this is scheduled at
 * BOTH 10:00Z and 11:00Z and no-ops unless it is actually the 6am Haiti hour
 * (see isNudgeHour). Pass `?force=1` to bypass that gate when testing.
 *
 * Consent: opt-out, not opt-in — `settings/notifications.studyReminders` and
 * `.emailNotifications` both default to on (matching send-reminders.ts), and
 * every email carries the manage-preferences link from reminderEmail.ts.
 *
 * Anti-spam: one nudge per user per Haiti day, stamped at
 * `users/{uid}.dailyNudge.lastSentAt`.
 *
 * Security: same CRON_SECRET bearer scheme as send-reminders / reengagement.
 * `?dryRun=1`      — return the full plan, send nothing, stamp nothing.
 * `?onlyEmail=x`   — restrict the run to one account (used for the first test).
 *
 * KILL SWITCH: a broad send requires `DAILY_NUDGE_ENABLED=true` in the
 * environment. Without it the cron no-ops, so deploying this route can never
 * start mailing the whole user base on its own — the flag is the deliberate
 * "go" step. `?onlyEmail=` is exempt so single-account tests work while the
 * broad send is still switched off.
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getDb, getAuthAdmin, isAdminConfigured } from './_lib/firebaseAdmin';
import { sendExpoPushToUser } from './_lib/expoPush';
import { sendReminderEmail, isEmailConfigured, type ReminderEmailLang } from './_lib/reminderEmail';
import {
  haitiDateKey,
  isNudgeHour,
  classifyNudge,
  nudgeCopy,
  alreadyNudgedToday,
  nudgeChannels,
  type NudgeKind,
} from './_lib/dailyNudge';
import { pickTeaser, teaserCopy } from './_lib/teaserQuestion';
import { loadEmailPersonalization } from './_lib/emailPersonalization';

/** Backlog cap per run, mirroring the other crons. */
const MAX_SENDS_PER_RUN = 300;

function timingSafeEqual(a: string, b: string): boolean {
  if (a.length !== b.length) return false;
  let mismatch = 0;
  for (let i = 0; i < a.length; i += 1) mismatch |= a.charCodeAt(i) ^ b.charCodeAt(i);
  return mismatch === 0;
}

function authorized(req: VercelRequest): boolean {
  const secret = process.env.CRON_SECRET || '';
  if (!secret) return false; // refuse to run unprotected
  const bearer = (req.headers.authorization || '').replace(/^Bearer\s+/i, '');
  const headerSecret = (req.headers['x-cron-secret'] as string) || '';
  return (
    (!!bearer && timingSafeEqual(bearer, secret)) ||
    (!!headerSecret && timingSafeEqual(headerSecret, secret))
  );
}

/** First name only, and never the placeholder names the auth layer substitutes. */
function firstNameOf(fullName?: string | null): string {
  const first = String(fullName || '').trim().split(/\s+/)[0] || '';
  return /^(élève|eleve|elèv|elev|étudiant|etudiant|student)$/i.test(first) ? '' : first;
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  if (!authorized(req)) return res.status(401).json({ error: 'unauthorized' });

  const dryRun = req.query.dryRun === '1' || req.query.dryRun === 'true';
  const force = req.query.force === '1' || req.query.force === 'true';
  const onlyEmail = typeof req.query.onlyEmail === 'string' ? req.query.onlyEmail.toLowerCase() : '';

  const emailOn = isEmailConfigured();
  if (!isAdminConfigured() || !emailOn) {
    return res.status(200).json({
      skipped: 'not-configured',
      detail: 'Needs Firebase admin credentials and RESEND_API_KEY.',
    });
  }

  const now = new Date();
  const today = haitiDateKey(now);
  if (!isNudgeHour(now) && !force) {
    return res.status(200).json({ skipped: 'not-nudge-hour', haitiDate: today });
  }

  /*
    One question for the whole run, and for the whole day.

    Computed here rather than per user for two reasons. It is the same question
    for everybody, so doing it inside the loop would repeat identical work a
    hundred times; and because it is derived from the Haiti date, this job can
    run at both 10:00Z and 11:00Z — which it does, since Haiti observes DST —
    without any risk of asking the same person two different questions an hour
    apart.

    null is a normal outcome, not an error: if no category yields a question
    short enough for a lock screen, every user falls back to the ordinary nudge
    copy. A missing teaser must never cost somebody their morning reminder.
  */
  const teaser = pickTeaser(today);

  // A run that could touch more than one account needs the explicit flag.
  const enabled = process.env.DAILY_NUDGE_ENABLED === 'true';
  if (!enabled && !onlyEmail) {
    return res.status(200).json({
      skipped: 'disabled',
      detail: 'Set DAILY_NUDGE_ENABLED=true to allow sending to all users. Single-account tests: pass ?onlyEmail=.',
      haitiDate: today,
    });
  }

  const db = getDb();
  const users = await db.collection('users').get();

  const summary = {
    haitiDate: today,
    dryRun,
    scanned: users.size,
    eligible: 0,
    emailed: 0,
    pushed: 0,
    skippedPlayedToday: 0,
    skippedAlreadyNudged: 0,
    skippedOptedOut: 0,
    skippedNoEmail: 0,
    errors: 0,
  };
  const plan: Array<{ uid: string; email: string; kind: NudgeKind; lang: string }> = [];

  for (const doc of users.docs) {
    if (summary.emailed >= MAX_SENDS_PER_RUN) break;
    const uid = doc.id;
    const u = doc.data() || {};

    try {
      const email = String(u.email || '').trim();
      if (onlyEmail && email.toLowerCase() !== onlyEmail) continue;

      // One nudge per Haiti day.
      if (alreadyNudgedToday(u.dailyNudge?.lastSentAt, today)) {
        summary.skippedAlreadyNudged += 1;
        continue;
      }

      // The streak signal lives on the gamification profile, not the user doc.
      const gp = await db.collection('users').doc(uid).collection('gamification').doc('profile').get();
      const lastPlayedDate = gp.exists ? (gp.data()?.lastPlayedDate as string | undefined) : undefined;

      const kind = classifyNudge({ lastPlayedDate, today });
      if (!kind) {
        summary.skippedPlayedToday += 1;
        continue;
      }

      // Preferences: same doc and same opt-out defaults as send-reminders.ts.
      const prefSnap = await db.collection('users').doc(uid).collection('settings').doc('notifications').get();
      const prefs = prefSnap.exists ? prefSnap.data() || {} : {};
      // Reminders off (here or in the app) → no nudge; the app sending its own
      // daily reminder → no push (email unchanged). See nudgeChannels.
      const channels = nudgeChannels(prefs);
      if (channels.skip) {
        summary.skippedOptedOut += 1;
        continue;
      }
      const wantsEmail = channels.email;
      const lang: ReminderEmailLang = (prefs.language || u.language) === 'ht' ? 'ht' : 'fr';

      // Resolve the address from Auth when the user doc has none.
      let to = email;
      if (!to) {
        try { to = (await getAuthAdmin().getUser(uid)).email || ''; } catch { to = ''; }
      }
      if (!to) {
        summary.skippedNoEmail += 1;
        continue;
      }

      summary.eligible += 1;

      /*
        Lead with the day's question instead of "come and practise".

        A reminder asks somebody to do homework; a question they cannot answer
        makes them want to. The teaser carries the question and NOT the answer
        (see _lib/teaserQuestion.ts), so finishing the thought means opening
        the app — which is the whole point.

        The streak-at-risk flavour keeps its own copy. Someone about to lose a
        streak already has a reason to open the app, and burying that under a
        trivia question would trade a strong, specific, time-bound hook for a
        weaker general one.
      */
      const copy = kind === 'streak-at-risk' || !teaser
        ? nudgeCopy(kind, lang, firstNameOf(u.full_name))
        : teaserCopy(teaser, lang, firstNameOf(u.full_name));
      plan.push({ uid, email: to, kind, lang });

      if (dryRun) continue;

      if (wantsEmail) {
        // Each nudge has its own email layout: the question as the hero, the
        // streak count, or the plain morning quiz. Only streak-at-risk needs
        // the extra reads (the real streak count); the others need the name.
        const firstName = firstNameOf(u.full_name) || null;
        const isStreak = kind === 'streak-at-risk';
        const personalization = isStreak
          ? { ...(await loadEmailPersonalization(db, uid, u.full_name)), firstName }
          : { firstName };
        const r = await sendReminderEmail({
          to,
          title: copy.title,
          message: copy.message,
          // Straight into the category the question came from, so answering
          // it is the first thing they can do rather than something to go and
          // find from the dashboard.
          url: teaser && !isStreak ? `/quiz/${teaser.categoryId}` : '/dashboard',
          lang,
          variant: isStreak ? 'streak' : teaser ? 'question' : 'morning',
          teaser: teaser && !isStreak
            ? {
                question: lang === 'ht' ? teaser.questionHt : teaser.question,
                category: lang === 'ht' ? teaser.categoryNameHt : teaser.categoryName,
              }
            : null,
          personalization,
        });
        if ('sent' in r) summary.emailed += 1;
        else summary.errors += 1;
      } else {
        summary.skippedOptedOut += 1;
      }

      // Push is a bonus channel — only 8 users have a token today — and is
      // skipped when the phone already schedules its own study reminder.
      if (channels.push) {
        const p = await sendExpoPushToUser(uid, {
          title: copy.title,
          body: copy.message,
          data: {
            type: 'daily-quiz',
            kind: 'daily-nudge',
            ...(teaser && kind !== 'streak-at-risk' ? { categoryId: teaser.categoryId } : {}),
          },
        });
        summary.pushed += p.sent;
      }

      await doc.ref.set(
        { dailyNudge: { lastSentAt: new Date().toISOString(), lastKind: kind } },
        { merge: true },
      );
    } catch {
      summary.errors += 1;
    }
  }

  return res.status(200).json({ ...summary, plan: dryRun ? plan : plan.length });
}
