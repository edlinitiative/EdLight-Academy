import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { courseCover, courseCoverStyle } from '../../utils/courseCovers';
import { lessonFrame, isWeakStill } from '../../utils/lessonFrames';
import useStore from '../../contexts/store';
import { listRecentExamAttempts } from '../../services/userActivity';
import { loadReviewMapResult } from '../../services/reviewService';
import { dueQuestionIds } from '../../utils/review';
import { normalizeExamCatalog } from '../../utils/examCatalog';
import { buildExamIndex, displayStoredExamTitle, isListedExam } from '../../utils/examUtils';
import { sessionRowName } from '../../utils/examNaming';
import { useExamAttempts } from '../../hooks/useExamAttempts';
import { useStreak } from '../../hooks/useStreak';
import { useTriviaProfile } from '../../hooks/useTriviaProfile';
import { useSchoolRace } from '../../hooks/useSchoolRace';
import { normalizeName } from '../../../shared/leaderboardAgg';
import { gradeProfile } from '../../config/trackConfig';
import { resolveExamCountdown } from '../../components/ExamCountdown';
import DailyQuests from '../../components/DailyQuests';
import { useCourseMastery } from '../../hooks/useMastery';
import HomeContinuation from '../../components/journey/home/HomeContinuation';
import {
  resolveContinuation, summarizeCourse, readResumeSeconds, parseLessonPath, progressSets, lessonEvidence,
} from '../../components/journey/home/homeJourney';
import type { HomePreview } from '../../components/journey/home/homePreview';
import { evidenceLabel } from '../../utils/learningJourney';
import type { ReviewMap } from '../../utils/review';
import '../../styles/bd-home.css';

/**
 * The signed-in Home workspace ("/" and /dashboard), Boards redesign (Ted,
 * 2026-12-27), wired to the student's own data and nothing else:
 *
 *   greeting      the date, their first name, and real figures: the streak
 *                 (streakService), their XP (trivia profile) and the lessons
 *                 done in the course they are in
 *   Reprendre     LJ-01: the one next action, on the lesson's own board, with
 *                 the chapter shown lesson by lesson (HomeContinuation)
 *   Pour aujourd'hui  one sheet: missed questions due for review, today's
 *                 quests (DailyQuests, each counted from a real record) and
 *                 the Arène, with their school's real place when known
 *   Prochain examen   an unfinished paper first, then the newest official paper
 *                 of their exam level they have not tried, then their
 *                 corrected papers (users/{uid}/examAttempts + the index)
 *   Mes cours     the courses they have worked in (else the ones of their
 *                 class), with lessons done over the real total
 *
 * Each section loads and fails on its own: a catalogue failure never takes
 * the exams or the review list down with it.
 */

type Stats = { pct: number; completed: number; total: number; remaining: number };

const SUBJECT_ORDER = ['MATH', 'PHYS', 'CHEM', 'ECON', 'HIST'];
const LEVEL_ORDER = ['NSI', 'NSII', 'NSIII', 'NSIV'];
const EXAM_LEVEL_TO_SLUG: Record<string, string> = { baccalaureat: 'terminale', '9eme_af': '9e', universite: 'university' };

function levelToUrl(levelLabel?: string) {
  const s = String(levelLabel || '').toLowerCase();
  if (s.includes('baccala')) return 'terminale';
  if (s.includes('9')) return '9e';
  if (s.includes('univers')) return 'university';
  return '';
}

const nf = (n: number) => new Intl.NumberFormat('fr-FR').format(Math.round(n || 0)).replace(/\u202f/g, '\u00a0');

export default function LearnWorkspace({
  courses, courseLevel, subjectName, levelLabel, myLevel: myLevelProp, progressByCourseId: realProgress, L,
  coursesLoading = false, coursesFailed = false, onRetryCourses, retryingCourses = false, progressLoading = false,
  progressFailed = false, onRetryProgress, preview = null, spotlight = null,
}: {
  courses: any[];
  /** Kept for the caller's signature; stats are computed here from the same progress. */
  courseStats?: (c: any) => Stats;
  courseLevel: (c: any) => string;
  subjectName: (code: string) => string;
  levelLabel: (lv: string) => string;
  myLevel?: string;
  progressByCourseId: Map<string, any>;
  /** Kept for older callers; unused. */
  SubjectTile?: React.ComponentType<{ code: string; size?: string }>;
  L: (fr: string, ht: string) => string;
  coursesLoading?: boolean;
  coursesFailed?: boolean;
  onRetryCourses?: () => void;
  retryingCourses?: boolean;
  progressLoading?: boolean;
  /** The progress read failed — NOT "no progress yet". */
  progressFailed?: boolean;
  onRetryProgress?: () => void;
  /** Dev-only fixtures (/dashboard?preview=…); never set in production. */
  preview?: HomePreview | null;
  /** An open championship or tournament, shown under the greeting. */
  spotlight?: React.ReactNode;
}) {
  const navigate = useNavigate();
  const user = useStore((s) => s.user);
  const language = useStore((s) => s.language);
  const storeGrade = useStore((s) => s.grade);
  const storeGradeChosen = useStore((s) => s.gradeChosen);
  const storeLastActivity = useStore((s) => s.lastActivity);
  const setGradeChosen = useStore((s) => s.setGradeChosen);
  const isCreole = language === 'ht';
  const uid = preview ? null : (user?.uid || null);

  // Preview fixtures replace the student's records; the catalogue stays real.
  const grade = preview ? preview.grade : storeGrade;
  const gradeChosen = preview ? preview.gradeChosen : storeGradeChosen;
  const lastActivity = preview ? preview.lastActivity : storeLastActivity;
  const myLevel = preview ? ({ NS1: 'NSI', NS2: 'NSII', NS3: 'NSIII', NS4: 'NSIV' } as Record<string, string>)[preview.grade || ''] : myLevelProp;
  const progressByCourseId = useMemo(() => {
    if (!preview) return realProgress;
    const m = new Map<string, any>();
    for (const p of preview.progress) m.set(p.courseId, p);
    return m;
  }, [preview, realProgress]);
  const { mastery: realMastery, loading: masteryLoading, failed: masteryFailed, refresh: refreshMastery } = useCourseMastery(null);
  const mastery = preview ? preview.mastery : realMastery;
  const [classSkipped, setClassSkipped] = useState(false);

  // ── The greeting's figures and the school's place ─────────────────────────
  const { streak, isLoading: streakLoading } = useStreak();
  const profile = useTriviaProfile() as any;
  const schoolKey = profile?.leaderboard?.school ? normalizeName(profile.leaderboard.school) : null;
  const { race } = useSchoolRace(!!uid && !!schoolKey);
  const mySchool = schoolKey ? race.find((s) => s.key === schoolKey) || null : null;

  const courseStats = useCallback((course: any): Stats => {
    const total = (course?.modules || []).reduce((n: number, u: any) => n + (u?.lessons?.length || 0), 0);
    const done = Math.min(progressByCourseId.get(course.id)?.completedLessons?.length || 0, total);
    return { pct: total ? Math.round((done / total) * 100) : 0, completed: done, total, remaining: Math.max(0, total - done) };
  }, [progressByCourseId]);

  const live = useMemo(() => courses.filter((c) => !c.comingSoon), [courses]);

  // ── One course per subject: the one at their level, else the one they have
  //    progress in, else the first ─────────────────────────────────────────
  const subjects = useMemo(() => {
    const bySubject = new Map<string, any[]>();
    for (const c of live) {
      if (!bySubject.has(c.subject)) bySubject.set(c.subject, []);
      bySubject.get(c.subject)!.push(c);
    }
    return [...bySubject.entries()]
      .sort((a, b) => SUBJECT_ORDER.indexOf(a[0]) - SUBJECT_ORDER.indexOf(b[0]))
      .map(([code, list]) => {
        const sorted = [...list].sort((a, b) => LEVEL_ORDER.indexOf(courseLevel(a)) - LEVEL_ORDER.indexOf(courseLevel(b)));
        const atLevel = myLevel ? sorted.find((c) => courseLevel(c) === myLevel) : null;
        const withProgress = sorted
          .filter((c) => progressByCourseId.has(c.id))
          .sort((a, b) => courseStats(b).pct - courseStats(a).pct)[0];
        return { code, course: atLevel || withProgress || sorted[0] };
      });
  }, [live, myLevel, progressByCourseId, courseStats, courseLevel]);

  // ── Exams: the student's attempts, named from the catalogue ───────────────
  const { data: realAttempts = [], isError: attemptsFailed, refetch: refetchAttempts } = useQuery({
    queryKey: ['dashboard-exam-attempts', uid],
    queryFn: () => listRecentExamAttempts(uid, 25),
    enabled: !!uid,
    staleTime: 60 * 1000,
  });
  const attempts = preview ? preview.attempts : realAttempts;
  const { data: examCatalog } = useQuery({
    queryKey: ['exam-catalog-index'],
    queryFn: async () => {
      const res = await fetch('/exam_catalog_index.json');
      if (!res.ok) throw new Error('catalog index unavailable');
      return normalizeExamCatalog(await res.json());
    },
    staleTime: Infinity,
  });
  const examIndex = useMemo(() => (examCatalog ? buildExamIndex(examCatalog).exams : []), [examCatalog]);
  const examByKey = useMemo(() => {
    const m = new Map();
    for (const e of examIndex) m.set(String(e.exam_id ?? e._idx), e);
    return m;
  }, [examIndex]);
  const best = useExamAttempts();

  // ── Due review: missed questions still due, grouped by subject + unit ────
  // null = loading, 'failed' = the review map could not be read.
  const [weak, setWeak] = useState<{ code: string; unitNo?: number; count: number }[] | null | 'failed'>(null);
  const [reviewTry, setReviewTry] = useState(0);
  useEffect(() => {
    const group = (map: ReviewMap) => {
      const groups = new Map<string, { code: string; unitNo?: number; count: number }>();
      for (const id of dueQuestionIds(map)) {
        const e = map[id];
        const code = e?.subjectCode || '';
        const key = `${code}:${e?.unitNo ?? ''}`;
        const g = groups.get(key) || { code, unitNo: e?.unitNo, count: 0 };
        g.count += 1;
        groups.set(key, g);
      }
      return [...groups.values()].sort((a, b) => b.count - a.count);
    };
    if (preview) { setWeak(preview.reviewMap === 'failed' ? 'failed' : group(preview.reviewMap)); return undefined; }
    if (!uid) return undefined;
    let alive = true;
    setWeak(null);
    // An unreadable list is said to be unreadable — never "nothing due".
    loadReviewMapResult(uid).then((res) => {
      if (alive) setWeak(res.status === 'ok' ? group(res.data) : 'failed');
    }).catch(() => { if (alive) setWeak('failed'); });
    return () => { alive = false; };
  }, [uid, preview, reviewTry]);
  const weakList = Array.isArray(weak) ? weak : [];
  const dueCount = Array.isArray(weak) ? weakList.reduce((n, w) => n + w.count, 0) : null;

  // Review entries store a course code like "MATH-NSI"; students see
  // "Mathématiques NS I, chapitre 1", never the code.
  const weakName = (code: string, unitNo?: number) => {
    const [sub = '', lvl = ''] = String(code || '').split('-');
    const name = `${subjectName(sub)}${lvl ? ` ${levelLabel(lvl.toUpperCase())}` : ''}`;
    return unitNo ? L(`${name}, chapitre ${unitNo}`, `${name}, chapit ${unitNo}`) : name;
  };

  // ── Exams: one row per paper (the newest attempt wins) ─────────────────────
  const examRows = useMemo(() => {
    const seen = new Set<string>();
    const rows: any[] = [];
    for (const a of attempts as any[]) {
      const id = String(a?.exam_id || '');
      if (!id || seen.has(id)) continue;
      seen.add(id);
      const submitted = a?.status === 'submitted';
      const ex = examByKey.get(id);
      const named = ex ? sessionRowName(ex, isCreole ? 'ht' : 'fr') : null;
      const stored = displayStoredExamTitle(a?.exam_title || a?.examTitle, a, '');
      const levelName = /univers/i.test(String(a?.level)) ? L('Concours université', 'Konkou inivèsite')
        : /9/.test(String(a?.level)) ? L('Examen de 9ᵉ AF', 'Egzamen 9yèm AF') : L('Épreuve du Bac', 'Eprèv Bak');
      const title = named ? `${ex._subject ? `${ex._subject}, ` : ''}${named.title}` : (stored && stored !== 'Examen' ? stored : levelName);
      const lvl = levelToUrl(a?.level);
      const pct = best[id]?.percentage;
      const answered = a?.answers ? Object.keys(a.answers).length : 0;
      rows.push({
        key: id,
        title,
        submitted,
        detail: [
          ex?.year && /^\d{4}$/.test(String(ex.year)) ? String(ex.year) : '',
          submitted
            ? (typeof pct === 'number' ? L(`meilleur score : ${Math.round(pct)} %`, `pi bon nòt : ${Math.round(pct)} %`) : L('rendu', 'remèt'))
            : L(`en cours, ${answered} réponse${answered > 1 ? 's' : ''} enregistrée${answered > 1 ? 's' : ''}`, `an kou, ${answered} repons anrejistre`),
        ].filter(Boolean).join(', '),
        cta: submitted ? L('Voir le corrigé', 'Gade koreksyon an') : L('Reprendre', 'Kontinye'),
        open: () => {
          if (!lvl) return navigate('/exams');
          if (submitted) return navigate(`/exams/${lvl}/${id}/results`);
          return navigate(`/exams/${lvl}/${id}/take`, { state: { autostart: true, resume: true } });
        },
      });
      if (rows.length === 3) break;
    }
    return rows;
  }, [attempts, examByKey, best, isCreole, L, navigate]);

  // ── LJ-01: the one continuation ─────────────────────────────────────────
  const recordsLoading = preview ? !!preview.loading : (progressLoading || masteryLoading);
  const catalogLoading = preview ? !!preview.loading : (coursesLoading && courses.length === 0);
  const catalogFailed = preview ? !!preview.coursesFailed : (coursesFailed && courses.length === 0);
  // The student's own records could not be read: the continuation and course
  // rows would otherwise draw a fresh start over work the student has done.
  const recordsFailed = !catalogFailed && !recordsLoading && (preview ? !!preview.recordsFailed : (progressFailed || masteryFailed));
  const retryRecords = useCallback(() => {
    if (preview) return;
    if (progressFailed) onRetryProgress?.();
    if (masteryFailed) void refreshMastery();
  }, [preview, progressFailed, masteryFailed, onRetryProgress, refreshMastery]);
  const continuation = useMemo(() => {
    if (catalogLoading || catalogFailed || recordsLoading || recordsFailed) return null;
    return resolveContinuation({
      courses,
      courseLevel,
      lastActivity,
      progressByCourseId,
      mastery,
      grade,
      classSkipped: classSkipped || (gradeChosen && !grade),
      readPosition: (cid, lid) => {
        // A position is promised only for the lesson THIS account last had
        // open (lastActivity is cleared on logout).
        const last = parseLessonPath(lastActivity?.type === 'lesson' ? lastActivity.path : null);
        if (!last || last.courseId !== cid || last.lessonId !== lid) return 0;
        return preview ? (preview.positionSec || 0) : readResumeSeconds(cid, lid, uid);
      },
    });
  }, [catalogLoading, catalogFailed, recordsLoading, recordsFailed, courses, courseLevel, lastActivity, progressByCourseId, mastery, grade, classSkipped, gradeChosen, preview, uid]);

  const continuationCourse = continuation?.kind === 'lesson' ? continuation.course : null;
  const doneIds = useMemo(() => {
    const out = new Set<string>();
    if (!continuationCourse) return out;
    const sets = progressSets(progressByCourseId.get(continuationCourse.id));
    for (const u of continuationCourse.modules || []) {
      for (const l of u?.lessons || []) {
        const e = lessonEvidence(l.id, sets, mastery);
        if (e === 'completed' || e === 'practised' || e === 'mastered') out.add(l.id);
      }
    }
    return out;
  }, [continuationCourse, progressByCourseId, mastery]);

  const examAnswered = useMemo(() => {
    if (continuation?.kind !== 'exam') return null;
    const id = /\/exams\/[^/]+\/([^/]+)\/take/.exec(continuation.path)?.[1];
    const a = (attempts as any[]).find((x) => String(x?.exam_id) === id && x?.status !== 'submitted');
    return a?.answers ? Object.keys(a.answers).length : null;
  }, [continuation, attempts]);

  // ── Mes cours: the courses they have worked in, else their class's ───────
  const myCourses = useMemo(() => {
    if (catalogLoading || catalogFailed) return [];
    const focus = continuationCourse?.id || null;
    const worked = recordsLoading || recordsFailed ? [] : live
      .map((course) => ({ course, summary: summarizeCourse(course, progressByCourseId.get(course.id), mastery) }))
      .filter((r) => r.summary.opened > 0)
      .sort((a, b) => (a.course.id === focus ? -1 : b.course.id === focus ? 1 : 0) || b.summary.opened - a.summary.opened)
      .map((r) => r.course);
    const list = worked.length > 0 ? worked : subjects.map((s) => s.course);
    return list.slice(0, 4);
  }, [catalogLoading, catalogFailed, recordsLoading, recordsFailed, live, progressByCourseId, mastery, subjects, continuationCourse]);

  // ── The next paper to try: newest official paper of their level, untried ──
  const examLevel = gradeProfile(grade).examLevel || 'baccalaureat';
  const tried = useMemo(() => new Set((attempts as any[]).map((a) => String(a?.exam_id || ''))), [attempts]);
  const nextPaper = useMemo(() => {
    const wantSubject = continuationCourse ? subjectName(continuationCourse.subject) : null;
    const pool = examIndex.filter((e: any) => isListedExam(e) && e.level === examLevel && /^\d{4}$/.test(String(e.year))
      && !tried.has(String(e.exam_id ?? e._idx)));
    const sorted = [...pool].sort((a: any, b: any) => (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0));
    return (wantSubject && sorted.find((e: any) => e._subject === wantSubject)) || sorted[0] || null;
  }, [examIndex, examLevel, tried, continuationCourse, subjectName]);
  const countdown = resolveExamCountdown(grade);

  const [questSummary, setQuestSummary] = useState<{ total: number; done: number } | null>(null);
  const onQuestSummary = useCallback((total: number, done: number) => setQuestSummary({ total, done }), []);

  // ── Greeting ──────────────────────────────────────────────────────────────
  const firstName = String(user?.name || '').trim().split(/\s+/)[0] || '';
  const hour = new Date().getHours();
  const hello = hour < 18 ? L('Bonjour', 'Bonjou') : L('Bonsoir', 'Bonswa');
  const today = (() => {
    const s = new Date().toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' });
    return s.charAt(0).toUpperCase() + s.slice(1);
  })();
  const days = Number(streak?.currentStreak) || 0;
  const xp = typeof profile?.xp === 'number' ? profile.xp : null;
  const focusStats = continuationCourse ? courseStats(continuationCourse) : null;

  const reviewRow = weak === 'failed' ? (
    <div className="bd-row" id="lws-weak">
      <span className="bd-home-sheet-row-dot bd-home-sheet-row-dot--review" aria-hidden="true" />
      <span className="bd-row__main">
        <span className="bd-row__title bd-home-block">{L('Tes erreurs à revoir', 'Erè ou pou revize')}</span>
        <span className="bd-tiny">{L('Ta liste de révision n’a pas pu se charger.', 'Lis revizyon ou pa t ka chaje.')}</span>
      </span>
      <button type="button" className="bd-link bd-link--sm" onClick={() => setReviewTry((n) => n + 1)}>{L('Réessayer', 'Eseye ankò')}</button>
    </div>
  ) : dueCount && dueCount > 0 ? (
    <Link
      to="/revision"
      className="bd-row bd-row--link"
      id="lws-weak"
      aria-label={L(`Revoir ${dueCount} question${dueCount > 1 ? 's' : ''}`, `Revize ${dueCount} kesyon`)}
      title={L('Les revoir quelques jours plus tard aide à retenir : ce n’est pas une note.', 'Revize yo kèk jou apre ede w sonje : se pa yon nòt.')}
    >
      <span className="bd-home-sheet-row-dot bd-home-sheet-row-dot--review" aria-hidden="true" />
      <span className="bd-row__main">
        <span className="bd-row__title bd-home-block">
          {L(`${dueCount} erreur${dueCount > 1 ? 's' : ''} à revoir`, `${dueCount} erè pou revize`)}
        </span>
        <span className="bd-tiny">
          {[...new Set(weakList.slice(0, 2).map((w) => (w.code ? weakName(w.code, w.unitNo) : L('Divers', 'Divès'))))].join(' ; ')}
          {weakList.length > 2 ? L(' et d’autres', ' ak lòt') : ''}
        </span>
      </span>
      <span className="bd-home-rowact">{L('Revoir', 'Revize')}</span>
    </Link>
  ) : null;

  const placeWord = (n: number) => (isCreole ? `${n}yèm` : n === 1 ? '1re' : `${n}e`);
  const arenaRow = (
    <Link to="/arena" className="bd-row bd-row--link">
      <span className="bd-home-sheet-row-dot bd-home-sheet-row-dot--arena" aria-hidden="true" />
      <span className="bd-row__main">
        <span className="bd-row__title bd-home-block">{L('L’Arène', 'Arèn nan')}</span>
        <span className="bd-tiny">
          {mySchool
            ? L(`Ton école est ${placeWord(mySchool.place)} au classement des écoles`, `Lekòl ou ${placeWord(mySchool.place)} nan klasman lekòl yo`)
            : L('Chaque bonne réponse fait monter ton école', 'Chak bon repons fè lekòl ou monte')}
        </span>
      </span>
      <span className="bd-home-rowact">{L('Jouer', 'Jwe')}</span>
    </Link>
  );

  const unfinished = examRows.filter((r) => !r.submitted);
  const finished = examRows.filter((r) => r.submitted);
  let paperRow: React.ReactNode = null;
  if (nextPaper) {
    const slug = EXAM_LEVEL_TO_SLUG[nextPaper.level] || 'terminale';
    const id = String(nextPaper.exam_id ?? nextPaper._idx);
    const named = sessionRowName(nextPaper, isCreole ? 'ht' : 'fr');
    const levelWord = nextPaper.level === '9eme_af' ? L('9e AF', '9yèm AF') : nextPaper.level === 'universite' ? L('Concours', 'Konkou') : 'Bac';
    const mins = Number(nextPaper.duration_minutes) || 0;
    const qn = Number(nextPaper._questionCount) || 0;
    const facts = [
      qn ? L(`${qn} questions`, `${qn} kesyon`) : '',
      mins ? (mins % 60 === 0 ? `${mins / 60} h` : `${Math.floor(mins / 60)} h ${String(mins % 60).padStart(2, '0')}`) : '',
      L('corrigé à la fin', 'korije nan fen'),
    ].filter(Boolean).join(', ');
    paperRow = (
      <Link key="next-paper" to={`/exams/${slug}/${id}`} className="bd-row bd-row--link">
        <span className="bd-row__main">
          <span className="bd-home-block">
            <b>{nextPaper._subject ? `${nextPaper._subject}, ` : ''}{levelWord} {nextPaper.year}</b>
            {named?.title && !/^\d{4}$/.test(named.title) ? <span className="bd-mute"> {named.title}</span> : null}
          </span>
          <span className="bd-tiny">{facts}</span>
        </span>
        <span className="bd-home-rowact">{L('Passer le sujet', 'Pase sijè a')}</span>
      </Link>
    );
  }
  const examList: (any | null)[] = [...unfinished, ...(paperRow ? [null] : []), ...finished].slice(0, 3);

  return (
    <div className="bd-home-dash">
      <header className="bd-home-greet">
        <div>
          <div className="bd-tiny">{today}</div>
          <h1 className="bd-h1">{firstName ? `${hello}, ${firstName}` : hello}</h1>
        </div>
        <div className="bd-stats">
          {uid && !streakLoading && (
            <div className="bd-stat">
              <div className="bd-stat__label">{L('Série', 'Seri')}</div>
              <div className="bd-stat__value">{L(`${days} jour${days > 1 ? 's' : ''}`, `${days} jou`)}</div>
            </div>
          )}
          {xp !== null && (
            <div className="bd-stat">
              <div className="bd-stat__label">{L('Tes points', 'Pwen ou')}</div>
              <div className="bd-stat__value">{nf(xp)} XP</div>
            </div>
          )}
          {continuationCourse && focusStats && focusStats.total > 0 && (
            <div className="bd-stat bd-home-desk">
              <div className="bd-stat__label">{subjectName(continuationCourse.subject)} {levelLabel(courseLevel(continuationCourse))}</div>
              <div className="bd-stat__value">{focusStats.completed} / {focusStats.total}</div>
            </div>
          )}
        </div>
      </header>

      {spotlight}

      {/* ── The one next action (LJ-01) ─────────────────────────────────── */}
      <HomeContinuation
        state={continuation}
        loading={catalogLoading || (!catalogFailed && recordsLoading)}
        failed={catalogFailed || recordsFailed}
        failedKind={catalogFailed ? 'catalog' : 'records'}
        onRetry={() => (catalogFailed ? onRetryCourses?.() : retryRecords())}
        retrying={catalogFailed ? retryingCourses : false}
        dueCount={dueCount}
        examAnswered={examAnswered}
        grade={grade}
        onSkipClass={() => { setClassSkipped(true); if (!preview) setGradeChosen(true); }}
        subjectName={subjectName}
        levelLabel={levelLabel}
        courseLevel={courseLevel}
        L={L}
        doneIds={doneIds}
      />

      <div className="bd-split bd-sec">
        <div>
          <section aria-labelledby="lws-today">
            <div className="bd-sech">
              <h2 id="lws-today" className="bd-h2">{L('Pour aujourd’hui', 'Pou jodi a')}</h2>
              {questSummary && questSummary.total > 0 && (
                <span className="bd-tiny">
                  {questSummary.done === questSummary.total
                    ? L('Quêtes du jour faites', 'Kèt jodi a fèt')
                    : L(`${questSummary.done} quête${questSummary.done > 1 ? 's' : ''} sur ${questSummary.total} faite${questSummary.done > 1 ? 's' : ''}`, `${questSummary.done} kèt sou ${questSummary.total} fèt`)}
                </span>
              )}
            </div>
            {uid ? (
              <DailyQuests lead={reviewRow} trail={arenaRow} onSummary={onQuestSummary} />
            ) : (
              <div className="bd-sheet">{reviewRow}{arenaRow}</div>
            )}
          </section>

          <section className="bd-sec" aria-labelledby="lws-exams">
            <div className="bd-sech">
              <h2 id="lws-exams" className="bd-h2">{L('Prochain examen à tenter', 'Pwochen egzamen pou eseye')}</h2>
              <Link to="/exams" className="bd-link bd-link--sm">{L('Tous les sujets', 'Tout sijè yo')}</Link>
            </div>
            {countdown && (
              <p className="bd-tiny" style={{ margin: '-8px 0 12px' }}>
                {countdown.phase === 'upcoming'
                  ? L(`${countdown.session.label} dans ${countdown.days} jours`, `${countdown.session.labelHt} nan ${countdown.days} jou`)
                  : countdown.phase === 'tomorrow'
                    ? L(`${countdown.session.label}, c’est demain`, `${countdown.session.labelHt}, se demen`)
                    : L(`${countdown.session.label}, c’est aujourd’hui`, `${countdown.session.labelHt}, se jodi a`)}
                {!countdown.session.confirmed ? L(', date indicative', ', dat endikatif') : ''}
              </p>
            )}
            <div className="bd-sheet">
              {attemptsFailed && !preview && (
                <p className="bd-home-note">
                  {L('Tes épreuves n’ont pas pu se charger. Les sujets restent ouverts.', 'Eprèv ou yo pa t ka chaje. Sijè yo toujou louvri.')}
                  <button type="button" className="bd-link bd-link--sm" onClick={() => refetchAttempts()}>{L('Réessayer', 'Eseye ankò')}</button>
                </p>
              )}
              {examList.map((row) => (row === null ? paperRow : (
                <button key={row.key} type="button" className="bd-row bd-row--link bd-home-row-btn" onClick={row.open}>
                  <span className="bd-row__main">
                    <span className="bd-home-block"><b>{row.title}</b></span>
                    {row.detail && <span className="bd-tiny">{row.detail}</span>}
                  </span>
                  <span className="bd-home-rowact">{row.cta}</span>
                </button>
              )))}
              {examList.length === 0 && !(attemptsFailed && !preview) && (
                <Link to="/exams" className="bd-row bd-row--link">
                  <span className="bd-row__main">
                    <span className="bd-row__title bd-home-block">{L('Les vrais sujets du Bac', 'Vrè sijè Bak yo')}</span>
                    <span className="bd-tiny">{L('Avec leur durée officielle, corrigés à la fin', 'Ak dire ofisyèl yo, korije nan fen')}</span>
                  </span>
                  <span className="bd-home-rowact">{L('Choisir un sujet', 'Chwazi yon sijè')}</span>
                </Link>
              )}
            </div>
          </section>
        </div>

        <section aria-labelledby="lws-courses">
          <div className="bd-sech">
            <h2 id="lws-courses" className="bd-h2">{L('Mes cours', 'Kou mwen yo')}</h2>
            <Link to="/courses" className="bd-link bd-link--sm">{L('Catalogue', 'Katalòg')}</Link>
          </div>
          <div className="bd-sheet">
            {catalogLoading ? (
              [0, 1, 2].map((i) => (
                <div key={i} className="bd-home-skelrow" aria-hidden="true">
                  <span className="bd-skel" style={{ width: 96, height: 54 }} />
                  <span style={{ flex: 1 }}>
                    <span className="bd-skel" style={{ display: 'block', width: '50%' }} />
                    <span className="bd-skel" style={{ display: 'block', width: '80%', height: 4, marginTop: 10 }} />
                  </span>
                </div>
              ))
            ) : catalogFailed ? (
              <p className="bd-home-note">{L('Tes cours s’afficheront quand le catalogue sera chargé.', 'Kou ou yo ap parèt lè katalòg la chaje.')}</p>
            ) : myCourses.map((course) => {
              const stats = courseStats(course);
              const ev = summarizeCourse(course, progressByCourseId.get(course.id), mastery);
              const done = new Set<string>(progressByCourseId.get(course.id)?.completedLessons || []);
              const units = Array.isArray(course.modules) ? course.modules : [];
              const nextUnit = units.find((u: any) => (u?.lessons || []).some((l: any) => !done.has(l.id)));
              const nextLesson = (nextUnit?.lessons || []).find((l: any) => !done.has(l.id)) || null;
              const cover = courseCover(course.id);
              const own = lessonFrame(nextLesson?.videoUrl);
              const still = cover || (own && !isWeakStill(own) ? own : null);
              const word = (e: 'completed' | 'mastered', n: number) => {
                const w = evidenceLabel(e, isCreole).toLowerCase();
                return !isCreole && n > 1 ? `${w}s` : w;
              };
              const started = !recordsFailed && (stats.completed > 0 || ev.mastered > 0);
              return (
                <Link
                  key={course.id}
                  to={`/courses/${course.id}${nextLesson?.id ? `?lesson=${encodeURIComponent(nextLesson.id)}` : ''}`}
                  className="bd-row bd-row--link bd-home-course"
                >
                  <span className="bd-board bd-board--sm" aria-hidden="true">
                    {still && <img src={still} alt="" loading="lazy" style={still === cover ? courseCoverStyle(course.id) : undefined} />}
                  </span>
                  <span className="bd-row__main">
                    <span className="bd-row__title bd-small bd-home-block">{subjectName(course.subject)} {levelLabel(courseLevel(course))}</span>
                    {started && <span className="bd-bar bd-home-block"><i style={{ width: `${stats.pct}%` }} /></span>}
                    <span className="bd-tiny bd-home-block">
                      {started
                        ? [
                          L(`${stats.completed} ${word('completed', stats.completed)} sur ${stats.total}`, `${stats.completed} ${word('completed', stats.completed)} sou ${stats.total}`),
                          ev.mastered > 0 ? `${ev.mastered} ${word('mastered', ev.mastered)}` : '',
                        ].filter(Boolean).join(', ')
                        : [
                          L(`${stats.total} leçons`, `${stats.total} leson`),
                          !recordsFailed && nextUnit?.title ? L(`prochaine étape : ${nextUnit.title}`, `pwochen etap : ${nextUnit.title}`) : '',
                        ].filter(Boolean).join(', ')}
                    </span>
                  </span>
                </Link>
              );
            })}
          </div>
        </section>
      </div>
    </div>
  );
}
