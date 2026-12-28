/**
 * Bac blanc (Mon Bac phase 2, SPEC-BACBLANC): everything the hub / report
 * shows as ONE view model (utils/bacBlanc BacBlancView), plus the actions.
 *
 *   composition  what a new Bac blanc holds: Mon Bac's scope + catalogue,
 *                papers already seen (results, drafts, earlier Bac blancs)
 *   sessions     services/bacBlancStore (phone first, then the account)
 *   clock        wall clock, every second while a timed paper runs, and on
 *                every return to the app
 *   hand-in      a paper whose time ran out while away is handed in on the
 *                next open (mount, focus, app active), no alert
 *   regrade      written items' AI grades are re-read while pending
 *   close        an ended session is stamped (moyenne) and its 3 costliest
 *                chapters lead the daily for 14 days
 */
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { AppState } from 'react-native';
import { useFocusEffect } from '@react-navigation/native';
import useStore from '../contexts/store';
import { useMonBacCore } from './useMonBac';
import { subjectDisplayName } from '../utils/examUtils';
import { chapterTitleClean } from '../utils/monBac';
import { chapterInfo } from '../data/questionChapters';
import { listRecentExamAttempts } from '../services/userActivity';
import {
  composeBacBlanc, bacBlancView, currentSessionOf, sessionExamIds, sessionStatus, isRunning, expiredPapers, snapshotPending,
  type BacBlancSession, type BacBlancView, type BacBlancTakeParam, type Composition,
} from '../utils/bacBlanc';
import {
  loadSessions, subscribeBacBlanc, openSession, startSitting, abandonSitting, refreshPendingGrades, closeIfEnded, readExamResult,
} from '../services/bacBlancStore';
import { handInExpiredPapers } from '../services/bacBlancHandIn';
import { scheduleSittingAlerts, cancelSittingAlerts } from '../services/notificationService';

export type ExamTakeBacBlancParams = {
  level: 'terminale';
  examId: string;
  autostart: true;
  feedbackMode: 'end';
  paperName: string;
  bacBlanc: BacBlancTakeParam;
};

export type UseBacBlanc = {
  view: BacBlancView;
  loading: boolean;
  /** The open session, else the newest closed one. */
  session: BacBlancSession | null;
  /** Closed sessions, newest first (history rows). */
  history: BacBlancSession[];
  /** What a NEW Bac blanc would hold; null outside the Bac with a filière. */
  composition: Composition | null;
  start: (subject: string) => Promise<ExamTakeBacBlancParams | null>;
  resumeParams: (subject: string) => ExamTakeBacBlancParams | null;
  abandon: (subject: string) => Promise<void>;
  handInExpired: () => Promise<number>;
  refresh: () => void;
};

const paperNameOf = (subject: string, year: number | null) => [subjectDisplayName(subject), year ? String(year) : ''].filter(Boolean).join(' ');

export function useBacBlanc(): UseBacBlanc {
  const { uid, exam, inScope, coefficients, index, catalogQ, results, targetScore } = useMonBacCore();
  const language = useStore((s) => s.language);
  const guest = !uid;
  const track = exam.kind === 'bac' && exam.track ? exam.track : '';

  // ── Sessions ─────────────────────────────────────────────────────────────
  const [sessions, setSessions] = useState<BacBlancSession[]>([]);
  const [loaded, setLoaded] = useState(false);
  const uidRef = useRef(uid);
  uidRef.current = uid;
  useEffect(() => subscribeBacBlanc((owner, list) => { if ((owner ?? null) === (uidRef.current ?? null)) setSessions(list); }), []);

  // Drafts in progress (they count as seen: never composed into a Bac blanc).
  const [attempts, setAttempts] = useState<any[]>([]);

  const reload = useCallback(() => {
    let live = true;
    loadSessions(uid).then((list) => { if (live) { setSessions(list); setLoaded(true); } }).catch(() => { if (live) setLoaded(true); });
    if (uid) listRecentExamAttempts(uid, 100).then((a) => { if (live) setAttempts(a as any[]); }).catch(() => {});
    return () => { live = false; };
  }, [uid]);
  useEffect(() => { setLoaded(false); setSessions([]); setAttempts([]); return reload(); }, [reload]);

  // ── Clock ────────────────────────────────────────────────────────────────
  const [now, setNow] = useState(() => Date.now());
  const current = useMemo(() => currentSessionOf(sessions, now), [sessions, now]);
  const ticking = !!current && current.papers.some((p) => isRunning(p));
  useEffect(() => {
    setNow(Date.now());
    const id = setInterval(() => setNow(Date.now()), ticking ? 1000 : 30_000);
    return () => clearInterval(id);
  }, [ticking]);

  // ── Hand-in, regrade, close: on open, focus and return to the app ───────
  const busy = useRef(false);
  const handInExpired = useCallback(async (): Promise<number> => {
    if (!uid) return 0;
    const n = await handInExpiredPapers(uid, { track: track || null }).catch(() => 0);
    setNow(Date.now());
    return n;
  }, [uid, track]);

  const housekeeping = useCallback(async () => {
    if (busy.current || !uid) return;
    busy.current = true;
    try {
      await handInExpired();
      const list = await loadSessions(uid);
      const cur = currentSessionOf(list, Date.now());
      if (cur && cur.papers.some((p) => snapshotPending(p.snapshot))) {
        await refreshPendingGrades(uid, cur.id, (examId) => readExamResult(uid, examId));
      }
    } finally {
      busy.current = false;
    }
  }, [uid, handInExpired]);

  useEffect(() => { if (loaded) void housekeeping(); }, [loaded, housekeeping]);
  useFocusEffect(useCallback(() => { void housekeeping(); }, [housekeeping]));
  useEffect(() => {
    const sub = AppState.addEventListener('change', (st) => {
      if (st !== 'active') return;
      setNow(Date.now());
      void housekeeping();
    });
    return () => sub.remove();
  }, [housekeeping]);
  // The clock ran out with the hub open: hand it in right away.
  const expiredCount = current ? expiredPapers(current, now).length : 0;
  useEffect(() => { if (expiredCount > 0) void housekeeping(); }, [expiredCount, housekeeping]);

  const titleOf = useCallback((id: string) => {
    const info = chapterInfo(id);
    const raw = (language === 'ht' && info?.titleHt) || info?.title || '';
    return raw ? chapterTitleClean(raw) : null;
  }, [language]);

  // An ended session: stamp it, write its chapters to the daily's focus.
  const currentStatus = current ? sessionStatus(current, now) : 'none';
  useEffect(() => {
    if (!current || currentStatus !== 'closed' || (current.closedAtMs != null && current.focusWritten)) return;
    void closeIfEnded(uid, current.id, { titleOf });
  }, [current, currentStatus, uid, titleOf]);

  // ── Composition ──────────────────────────────────────────────────────────
  const composition = useMemo<Composition | null>(() => {
    if (exam.kind !== 'bac' || !exam.track || !Object.keys(coefficients).length || !index.length) return null;
    const seen = new Set<string>([
      ...results.map((r: any) => String(r?.exam_id ?? r?.id ?? '')),
      ...attempts.map((a: any) => String(a?.id ?? '')),
      ...sessionExamIds(sessions),
    ].filter(Boolean));
    const lastSeenAt: Record<string, number> = {};
    for (const r of results) { const id = String(r?.exam_id ?? r?.id ?? ''); const at = Number(r?.submitted_at_ms) || 0; if (id && at > (lastSeenAt[id] ?? 0)) lastSeenAt[id] = at; }
    for (const a of attempts) { const id = String(a?.id ?? ''); const at = Number(a?.updated_at_ms) || 0; if (id && at > (lastSeenAt[id] ?? 0)) lastSeenAt[id] = at; }
    return composeBacBlanc({ index, coefficients, inScope, seen, lastSeenAt, nameOf: subjectDisplayName });
  }, [exam.kind, exam.track, coefficients, index, inScope, results, attempts, sessions]);

  // ── View ─────────────────────────────────────────────────────────────────
  const view = useMemo(() => bacBlancView({
    session: current, sessions, composition, guest, track: current?.track ?? track, now,
    target20: targetScore, titleOf, nameOf: subjectDisplayName,
  }), [current, sessions, composition, guest, track, now, targetScore, titleOf]);

  const history = useMemo(
    () => sessions.filter((s) => sessionStatus(s, now) === 'closed').sort((a, b) => (b.closedAtMs ?? b.createdAtMs) - (a.closedAtMs ?? a.createdAtMs)),
    [sessions, now],
  );

  // ── Actions ──────────────────────────────────────────────────────────────
  const paramsOf = useCallback((session: BacBlancSession, subject: string): ExamTakeBacBlancParams | null => {
    const p = session.papers.find((x) => x.subject === subject);
    if (!p || p.handedInAtMs != null || p.abandonedAtMs != null) return null;
    return {
      level: 'terminale', examId: p.examId, autostart: true, feedbackMode: 'end',
      paperName: paperNameOf(p.subject, p.year), bacBlanc: { sessionId: session.id, subject },
    };
  }, []);

  const resumeParams = useCallback((subject: string) => {
    if (!current || sessionStatus(current, Date.now()) !== 'open') return null;
    const p = current.papers.find((x) => x.subject === subject);
    return p && isRunning(p) ? paramsOf(current, subject) : null;
  }, [current, paramsOf]);

  const start = useCallback(async (subject: string): Promise<ExamTakeBacBlancParams | null> => {
    if (!uid) return null;
    const t0 = Date.now();
    let session = current && sessionStatus(current, t0) === 'open' ? current : null;
    if (!session) {
      if (!composition || !composition.papers.some((p) => p.subject === subject)) return null;
      session = await openSession(uid, { track, composition, now: t0 });
      if (!session) return null;
    }
    const before = session.papers.find((p) => p.subject === subject);
    if (!before || before.handedInAtMs != null || before.abandonedAtMs != null) return null;
    // Another paper running: one sitting at a time, resume that one instead.
    const other = session.papers.find((p) => p.subject !== subject && isRunning(p));
    if (other) return paramsOf(session, other.subject);
    const after = before.startedAtMs != null ? session : await startSitting(uid, session.id, subject, t0);
    if (!after) return null;
    const p = after.papers.find((x) => x.subject === subject);
    if (before.startedAtMs == null && p?.deadlineMs != null) {
      void scheduleSittingAlerts(p.deadlineMs, { paper: paperNameOf(p.subject, p.year) });
    }
    setNow(Date.now());
    return paramsOf(after, subject);
  }, [uid, current, composition, track, paramsOf]);

  const abandon = useCallback(async (subject: string) => {
    if (!current) return;
    await abandonSitting(uid, current.id, subject);
    void cancelSittingAlerts();
    setNow(Date.now());
  }, [uid, current]);

  return {
    view,
    loading: !loaded || catalogQ.isLoading,
    session: current,
    history,
    composition,
    start,
    resumeParams,
    abandon,
    handInExpired,
    refresh: () => { reload(); void housekeeping(); },
  };
}
