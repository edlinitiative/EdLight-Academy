import React, { useMemo, useState, useCallback, useEffect } from 'react';
import { Navigate, useNavigate, useSearchParams } from 'react-router-dom';
import { signInRedirect } from '../utils/returnPath';
import { Search, X } from '../components/icons';
import { useQueryClient } from '@tanstack/react-query';
import { useCourses } from '../hooks/useData';
import { loadAppData } from '../services/dataService';
import { useAllProgress, calculateCompletionPercentage } from '../hooks/useProgress';
import { EmptyState, ErrorState } from '../components/StateViews';
import useStore from '../contexts/store';
import { useTranslation } from 'react-i18next';
import { SUBJECT_COVERS } from '../utils/subjectCovers';
import SubjectArtImg from '../components/SubjectArtImg';
import { firstThumb } from '../utils/videoThumb';
import { courseCover, courseCoverStyle } from '../utils/courseCovers';
import '../styles/bd-home.css';
import LearnWorkspace from './courses/LearnWorkspace';
import { buildHomePreview } from '../components/journey/home/homePreview';
import HomeSpotlightCard from '../components/HomeSpotlightCard';

const SUBJECT_ORDER = ['MATH', 'PHYS', 'CHEM', 'ECON', 'HIST'];
/** Shelf order on the catalogue (Ted's approved mockup): the fullest first. */
const SHELF_ORDER = ['MATH', 'ECON', 'PHYS', 'CHEM', 'HIST'];
const LEVEL_ORDER = ['NSI', 'NSII', 'NSIII', 'NSIV'];

/**
 * The store's grade codes ('7e'…'NS4'|'POSTBAC') vs the catalog's level codes
 * ('NSI'…'NSIV'). Only the four Nouveau Secondaire years have courses; the
 * other grades resolve to `undefined` on purpose so the page says so honestly
 * instead of pretending a section exists for them.
 */
const GRADE_TO_LEVEL: Record<string, string> = {
  NS1: 'NSI', NS2: 'NSII', NS3: 'NSIII', NS4: 'NSIV',
};

const ID_TO_LEVEL: Record<string, string> = {
  ns1: 'NSI', ns2: 'NSII', ns3: 'NSIII', ns4: 'NSIV',
};

/**
 * The course ID is the trustworthy source of a course's level.
 *
 * The live Firestore document for `math-ns4` carries `level_id: 'ns3'` — a
 * data bug. dataService already sidesteps it (it parses `course.id` to build
 * `course.level`), and this page grouping by level depends on that being
 * true: read `level_id` anywhere and Mathématiques renders two identical
 * "NS III" entries and loses NS IV entirely. So we re-derive from the ID here
 * too and only fall back to `course.level` for an ID we don't recognise.
 */
function courseLevel(course): string {
  const fromId = ID_TO_LEVEL[String(course?.id || '').split('-')[1]?.toLowerCase()];
  return fromId || String(course?.level || '');
}

function countCourseLessons(course) {
  const units = Array.isArray(course?.modules) ? course.modules : [];
  const lessonsCount = units.reduce((sum, u) => sum + (u?.lessons?.length || 0), 0);
  return lessonsCount || units.length || course?.videoCount || 0;
}

function levelLabel(level) {
  return String(level || '').replace(/^NS(.*)$/i, 'NS $1');
}

/** Accent-insensitive, case-insensitive haystack — "interet" finds "Intérêt". */
function norm(s) {
  return String(s || '')
    .toLowerCase()
    .normalize('NFD')
    .replace(/[̀-ͯ]/g, '');
}

/** Course cards open on a real frame of the course's own lessons (the curated
 *  cover, else YouTube's still a third of the way in); the subject cover is
 *  the last fallback. */
function coverFor(course): string | null {
  const chosen = courseCover(course.id);
  if (chosen) return chosen;
  const lessons = (course.modules || []).flatMap((m) => m?.lessons || []);
  const from = Math.floor(lessons.length / 3);
  return firstThumb([...lessons.slice(from), ...lessons.slice(0, from)], 'hq')?.src
    || SUBJECT_COVERS[course.subject] || null;
}

export default function Courses({ mode = 'catalog' }: { mode?: 'catalog' | 'workspace' } = {}) {
  const navigate = useNavigate();
  const { data: courses = [], isLoading, isError, isFetching, refetch } = useCourses();
  const queryClient = useQueryClient();

  // Warm what a course click needs — the heavy appData query (video URLs,
  // quizzes) and the CourseDetail chunk — while the learner is still
  // browsing, so the detail page opens instantly even on slow networks.
  useEffect(() => {
    const warm = () => {
      queryClient.prefetchQuery({
        queryKey: ['appData'],
        queryFn: loadAppData,
        staleTime: 5 * 60 * 1000,
      });
      import('./CourseDetail').catch(() => {});
    };
    const idle = (window as any).requestIdleCallback || ((fn) => setTimeout(fn, 300));
    const handle = idle(warm);
    return () => {
      const cancel = (window as any).cancelIdleCallback || clearTimeout;
      cancel(handle);
    };
  }, [queryClient]);

  // ── Facet + search state lives in the query string ──────────────────────
  // "Visible and persistent" has to mean it survives a reload and a shared
  // link, not just a re-render.
  const [searchParams, setSearchParams] = useSearchParams();
  const subject = searchParams.get('matiere') || 'all';
  const level = searchParams.get('niveau') || 'all';
  const mine = searchParams.get('mes') === '1';
  const axis = searchParams.get('vue') === 'niveau' ? 'level' : 'subject';
  const query = searchParams.get('q') || '';

  const setParam = useCallback((key: string, value: string | null) => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      if (value === null || value === '' || value === 'all') next.delete(key);
      else next.set(key, value);
      return next;
    }, { replace: true });
  }, [setSearchParams]);

  const resetFacets = useCallback(() => {
    setSearchParams((prev) => {
      const next = new URLSearchParams(prev);
      ['matiere', 'niveau', 'mes', 'q'].forEach((k) => next.delete(k));
      return next;
    }, { replace: true });
  }, [setSearchParams]);

  /**
   * Offline is its own state, not an error: react-query pauses rather than
   * fails when the browser is offline, so a student with a cached catalog sees
   * a page that looks perfectly fresh. We say what is actually usable instead.
   */
  const [online, setOnline] = useState(
    () => typeof navigator === 'undefined' || navigator.onLine !== false,
  );
  useEffect(() => {
    const up = () => setOnline(true);
    const down = () => setOnline(false);
    window.addEventListener('online', up);
    window.addEventListener('offline', down);
    return () => {
      window.removeEventListener('online', up);
      window.removeEventListener('offline', down);
    };
  }, []);

  const enrolledCourses = useStore((s) => s.enrolledCourses);
  const signedIn = useStore((s) => !!s.user?.uid);
  const grade = useStore((s) => s.grade);
  const setSearchOpen = useStore((s) => s.setSearchOpen);
  const language = useStore((s) => s.language);
  const isCreole = language === 'ht';
  /** Local FR/Kreyòl pairs for strings this page owns. */
  const L = useCallback((fr: string, ht: string) => (isCreole ? ht : fr), [isCreole]);
  const { t } = useTranslation();

  const { progress: allProgress, loading: progressLoading, failed: progressFailed, retry: retryProgress } = useAllProgress();
  const progressByCourseId = useMemo(() => {
    const m = new Map();
    for (const p of allProgress || []) if (p?.courseId) m.set(p.courseId, p);
    return m;
  }, [allProgress]);

  // Progress comes from one place: Firestore progress via useAllProgress().
  const courseStats = useCallback((course) => {
    const total = countCourseLessons(course);
    const fp = progressByCourseId.get(course.id);
    if (fp) {
      const completed = Math.min(fp.completedLessons?.length || 0, total || 0);
      return {
        pct: calculateCompletionPercentage(fp, total || 0),
        completed,
        total,
        remaining: Math.max(0, (total || 0) - completed),
      };
    }
    return { pct: 0, completed: 0, total, remaining: total };
  }, [progressByCourseId]);

  const isEnrolled = useCallback(
    (course) => enrolledCourses.some((c) => c.id === course.id),
    [enrolledCourses],
  );

  const subjectName = useCallback(
    (code) => t(`subjects.${code}`, { defaultValue: code }),
    [t],
  );

  const openCourse = useCallback((course) => {
    navigate(`/courses/${course.id}`, { state: { from: window.location.pathname + window.location.search } });
  }, [navigate]);

  /** Open a chapter at its first lesson — CourseDetail restores `?lesson=`. */
  const openLesson = useCallback((course, lesson) => {
    navigate(lesson?.id
      ? `/courses/${course.id}?lesson=${encodeURIComponent(lesson.id)}`
      : `/courses/${course.id}`);
  }, [navigate]);

  // ── Search over course names, chapter titles and lesson titles ──────────
  // Accent-insensitive, so "interet simple" finds "L'Intérêt Simple". A
  // matching course carries its matching chapters and lessons with it.
  const searched = useMemo(() => {
    const q = norm(query.trim());
    return courses.map((c) => {
      if (!q) return { course: c, units: null as any[] | null, lessons: [] as any[], hit: true };
      const units = (c.modules || []).filter((u) =>
        norm(u.title).includes(q)
        || (u.lessons || []).some((l) => norm(l?.title).includes(q)));
      const lessons = (c.modules || []).flatMap((u) => (u.lessons || []).filter((l) => norm(l?.title).includes(q)));
      const headline = norm(`${c.name || ''} ${subjectName(c.subject)} ${levelLabel(courseLevel(c))}`);
      const hit = headline.includes(q) || units.length > 0;
      return { course: c, units: units.length > 0 ? units : null, lessons, hit };
    }).filter((r) => r.hit);
  }, [courses, query, subjectName]);

  const matchesMine = useCallback((c) => !mine || isEnrolled(c), [mine, isEnrolled]);

  /** The search results after both facets — what the page renders. */
  const visibleRows = useMemo(() => searched.filter(({ course: c }) =>
    matchesMine(c)
    && (subject === 'all' || c.subject === subject)
    && (level === 'all' || courseLevel(c) === level)), [searched, subject, level, matchesMine]);
  const visible = useMemo(() => visibleRows.map((r) => r.course), [visibleRows]);

  // Facet options come from the catalogue, never from a hardcoded list.
  const subjectOptions = useMemo(() => {
    const codes: string[] = [
      ...new Set<string>(courses.filter((c) => !c.comingSoon).map((c) => String(c?.subject || '')).filter(Boolean)),
    ];
    codes.sort((a, b) => {
      const ia = SHELF_ORDER.indexOf(a); const ib = SHELF_ORDER.indexOf(b);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    });
    return codes.map((code) => ({ code, label: subjectName(code) }));
  }, [courses, subjectName]);

  const levelOptions = useMemo(() => {
    const lv: string[] = [...new Set<string>(courses.map(courseLevel).filter(Boolean))];
    return lv.sort((a, b) => LEVEL_ORDER.indexOf(a) - LEVEL_ORDER.indexOf(b));
  }, [courses]);

  // /dashboard (and the signed-in "/") render this page in workspace mode: the
  // student's workspace alone, no catalogue under it. It is decided BEFORE the
  // catalogue's own loading/error screens: the workspace draws its own
  // skeleton and per-section failures, so a catalogue error never hides the
  // student's exams and review list behind a whole-page error.
  if (mode === 'workspace') {
    // Dev-only: /dashboard?preview=returning|new|noclass|uncovered|exam|failed|
    // loading|stale|caughtup renders the workspace from fixtures, signed out.
    const previewKey = process.env.NODE_ENV !== 'production' ? searchParams.get('preview') : null;
    const preview = previewKey && courses.length > 0 ? buildHomePreview(previewKey, courses, courseLevel) : null;
    if (!signedIn && !preview) {
      if (previewKey && isLoading) return null;
      // Remember where the student was going (A-2): "/" sends them back
      // here once they have signed in.
      return <Navigate to={signInRedirect(window.location.pathname + window.location.search)} replace />;
    }
    return (
      <div className="bd-wrap bd-page">
        <LearnWorkspace
          courses={courses}
          courseStats={courseStats}
          courseLevel={courseLevel}
          subjectName={subjectName}
          levelLabel={levelLabel}
          myLevel={grade ? GRADE_TO_LEVEL[grade] : undefined}
          progressByCourseId={progressByCourseId}
          L={L}
          coursesLoading={isLoading}
          coursesFailed={isError}
          onRetryCourses={() => refetch()}
          retryingCourses={isFetching}
          progressLoading={progressLoading}
          progressFailed={progressFailed}
          onRetryProgress={retryProgress}
          preview={preview}
          spotlight={preview ? null : <HomeSpotlightCard />}
        />
      </div>
    );
  }

  const myLevel = grade ? GRADE_TO_LEVEL[grade] : undefined;
  const activeFacets = (subject !== 'all' ? 1 : 0) + (level !== 'all' ? 1 : 0) + (mine ? 1 : 0);
  const searching = query.trim().length > 0;
  const filtering = activeFacets > 0 || searching;

  // ── Header: title, search, subject tabs and the level segment ───────────
  const header = (
    <>
      <div className="bd-home-cathead">
        <h1 className="bd-h1">{L('Cours', 'Kou')}</h1>
        <label className="bd-search">
          <Search size={18} aria-hidden="true" />
          <input
            type="search"
            value={query}
            onChange={(e) => setParam('q', e.target.value)}
            placeholder={L('Chercher une leçon, un chapitre', 'Chèche yon leson, yon chapit')}
            aria-label={t('courses.searchLabel')}
          />
          {query && (
            <button type="button" onClick={() => setParam('q', null)} aria-label={L('Effacer la recherche', 'Efase rechèch la')}>
              <X size={16} aria-hidden="true" />
            </button>
          )}
        </label>
      </div>
      <div className="bd-filters bd-home-catfilters">
        <div className="bd-tabs" role="group" aria-label={L('Matière', 'Matyè')}>
          <button type="button" className={`bd-tab${subject === 'all' ? ' is-on' : ''}`} aria-pressed={subject === 'all'}
            onClick={() => setParam('matiere', null)}>{L('Toutes', 'Tout')}</button>
          {subjectOptions.map(({ code, label }) => (
            <button key={code} type="button" className={`bd-tab${subject === code ? ' is-on' : ''}`} aria-pressed={subject === code}
              onClick={() => setParam('matiere', subject === code ? null : code)}>{label}</button>
          ))}
        </div>
        {levelOptions.length > 0 && (
          <div className="bd-seg" role="group" aria-label={L('Classe', 'Klas')}>
            <button type="button" className="bd-seg__opt" aria-pressed={level === 'all'} onClick={() => setParam('niveau', null)}>
              {L('Tous', 'Tout')}
            </button>
            {levelOptions.map((lv) => (
              <button key={lv} type="button" className="bd-seg__opt" aria-pressed={level === lv}
                onClick={() => setParam('niveau', level === lv ? null : lv)}>{levelLabel(lv)}</button>
            ))}
          </div>
        )}
      </div>
    </>
  );

  if (isLoading) {
    return (
      <div className="bd-wrap bd-page">
        {header}
        <p className="bd-home-sr" role="status">{L('Chargement du catalogue…', 'N ap chaje katalòg la…')}</p>
        {[0, 1, 2].map((i) => (
          <div key={i} className="bd-home-shelf" aria-hidden="true">
            <div><div className="bd-skel" style={{ width: 140, height: 20 }} /><div className="bd-skel" style={{ width: 70, height: 12, marginTop: 8 }} /></div>
            <div className="bd-home-shelf__grid">
              {[0, 1, 2, 3].map((j) => <div key={j}><div className="bd-skel" style={{ aspectRatio: '16 / 9' }} /><div className="bd-skel" style={{ width: '70%', height: 12, marginTop: 10 }} /></div>)}
            </div>
          </div>
        ))}
      </div>
    );
  }

  if (isError && courses.length === 0) {
    return (
      <div className="bd-wrap bd-page">
        <h1 className="bd-h1">{L('Cours', 'Kou')}</h1>
        <ErrorState
          onRetry={() => refetch()}
          retrying={isFetching}
          action={{ label: t('nav.home'), onClick: () => navigate('/') }}
        />
      </div>
    );
  }

  // ── Grouping: by subject (default) or by level (?vue=niveau) ────────────
  type Shelf = { key: string; title: string; items: any[]; lessons: number };
  const groupMap = new Map<string, any[]>();
  for (const c of visible) {
    if (c.comingSoon) continue;
    const key = axis === 'level' ? courseLevel(c) : c.subject;
    if (!key) continue;
    if (!groupMap.has(key)) groupMap.set(key, []);
    groupMap.get(key)!.push(c);
  }
  const order = axis === 'level' ? LEVEL_ORDER : SHELF_ORDER;
  let shelves: Shelf[] = [...groupMap.entries()]
    .sort((a, b) => {
      const ia = order.indexOf(a[0]); const ib = order.indexOf(b[0]);
      return (ia === -1 ? 99 : ia) - (ib === -1 ? 99 : ib);
    })
    .map(([key, items]) => {
      const sorted = [...items].sort((a, b) => (axis === 'level'
        ? SUBJECT_ORDER.indexOf(a.subject) - SUBJECT_ORDER.indexOf(b.subject)
        : LEVEL_ORDER.indexOf(courseLevel(a)) - LEVEL_ORDER.indexOf(courseLevel(b))));
      return {
        key,
        title: axis === 'level' ? levelLabel(key) : subjectName(key),
        items: sorted,
        lessons: sorted.reduce((n, c) => n + countCourseLessons(c), 0),
      };
    });
  // Subjects with a single course share one shelf (« Chimie et Histoire »),
  // so a one-course subject does not leave three empty columns.
  if (axis === 'subject' && subject === 'all') {
    const singles = shelves.filter((s) => s.items.length === 1);
    if (singles.length > 1) {
      const merged: Shelf = {
        key: singles.map((s) => s.key).join('-'),
        title: (() => {
          const names = singles.map((s) => s.title);
          return `${names.slice(0, -1).join(', ')}${L(' et ', ' ak ')}${names[names.length - 1]}`;
        })(),
        items: singles.flatMap((s) => s.items),
        lessons: singles.reduce((n, s) => n + s.lessons, 0),
      };
      shelves = [...shelves.filter((s) => s.items.length !== 1), merged];
    }
  }
  const soon = (subject === 'all' && axis === 'subject' && !searching)
    ? [...new Set<string>(courses.filter((c) => c.comingSoon && !courses.some((x) => x.subject === c.subject && !x.comingSoon)).map((c) => c.subject))]
    : [];

  const cell = (course, showSubject: boolean) => {
    const st = courseStats(course);
    const lvl = courseLevel(course);
    const cover = coverFor(course);
    const name = axis === 'level' && !showSubject
      ? subjectName(course.subject)
      : `${subjectName(course.subject)} ${levelLabel(lvl)}`;
    return (
      <button key={course.id} type="button" className="bd-home-cell" onClick={() => openCourse(course)}
        aria-label={`${subjectName(course.subject)} ${levelLabel(lvl)}, ${t('courses.lessonsCount', { count: st.total })}${st.pct > 0 ? `, ${st.pct} %` : ''}`}>
        <span className="bd-board">
          {cover && <img src={cover} alt="" loading="lazy" style={courseCoverStyle(course.id)} />}
          <span className="bd-board__lvl">{levelLabel(lvl)}</span>
          {myLevel && lvl === myLevel && <span className="bd-home-cell__mine">{L('Ta classe', 'Klas ou')}</span>}
        </span>
        {st.pct > 0 && <span className="bd-board__bar" style={{ display: 'block' }}><i style={{ width: `${Math.min(100, st.pct)}%` }} /></span>}
        <span className="bd-home-cell__meta bd-home-block">
          <b>{name}</b>{' '}
          <span>
            {st.pct >= 100
              ? L('terminé', 'fini')
              : st.completed > 0
                ? L(`${st.completed} leçons sur ${st.total}`, `${st.completed} leson sou ${st.total}`)
                : t('courses.lessonsCount', { count: st.total })}
          </span>
        </span>
      </button>
    );
  };

  return (
    <div className="bd-wrap bd-page">
      {header}

      {!online && courses.length > 0 && (
        <p className="bd-home-banner" role="status">
          {L(
            'Catalogue enregistré : tu peux parcourir les cours. Les vidéos des leçons demandent une connexion.',
            'Katalòg ki sere a : ou ka gade kou yo. Videyo leson yo mande koneksyon.',
          )}
        </p>
      )}
      {online && isError && courses.length > 0 && (
        <p className="bd-home-banner" role="status">
          <span>{L('Catalogue affiché depuis la copie enregistrée : la mise à jour a échoué.', 'Katalòg la soti nan kopi ki sere a : mizajou a pa mache.')}</span>
          <button type="button" className="bd-link bd-link--sm" onClick={() => refetch()} disabled={isFetching}>
            {isFetching ? L('Mise à jour…', 'N ap mete ajou…') : L('Réessayer', 'Eseye ankò')}
          </button>
        </p>
      )}

      {visible.length === 0 ? (
        filtering ? (
          <EmptyState
            title={searching
              ? L(`Aucun résultat pour « ${query.trim()} »`, `Pa gen rezilta pou « ${query.trim()} »`)
              : t('courses.noCoursesTitle')}
            message={L(
              'La recherche couvre les noms de cours, les chapitres et les titres de leçons.',
              'Rechèch la gade non kou yo, chapit yo ak tit leson yo.',
            )}
            action={{ label: t('courses.resetFilters'), onClick: resetFacets }}
            secondaryAction={{ label: L('Chercher dans toute l’app', 'Chèche nan tout app la'), onClick: () => setSearchOpen(true) }}
          />
        ) : (
          <EmptyState
            title={L('Le catalogue est vide pour l’instant', 'Katalòg la vid pou kounye a')}
            message={L('Aucune matière n’est encore publiée.', 'Pa gen matyè ki pibliye ankò.')}
            action={{ label: t('courses.practiceCta'), onClick: () => navigate('/quizzes') }}
          />
        )
      ) : searching ? (
        /* Searching: one sheet of courses, each listing the chapters and
           lessons that matched, so the student can open the exact one. */
        <div className="bd-sheet bd-home-results" style={{ borderTop: 0 }}>
          {visibleRows.map(({ course, units, lessons }) => {
            const cover = coverFor(course);
            const st = courseStats(course);
            const hits = lessons.length > 0
              ? lessons.slice(0, 4).map((l) => ({ id: l.id, title: l.title, open: () => openLesson(course, l) }))
              : (units || []).slice(0, 4).map((u) => ({ id: u.id || u.title, title: u.title, open: () => openLesson(course, (u.lessons || [])[0]) }));
            return (
              <div key={course.id} className="bd-row">
                <button type="button" className="bd-home-cell" onClick={() => openCourse(course)} tabIndex={-1} aria-hidden="true">
                  <span className="bd-board bd-board--sm">
                    {cover && <img src={cover} alt="" loading="lazy" style={courseCoverStyle(course.id)} />}
                    <span className="bd-board__lvl">{levelLabel(courseLevel(course))}</span>
                  </span>
                </button>
                <div className="bd-row__main">
                  <button type="button" className="bd-link" onClick={() => openCourse(course)}>
                    {subjectName(course.subject)} {levelLabel(courseLevel(course))}
                  </button>
                  <div className="bd-tiny">{t('courses.lessonsCount', { count: st.total })}{st.pct > 0 ? ` · ${st.pct} %` : ''}</div>
                  {hits.length > 0 && (
                    <ul className="bd-home-hits">
                      {hits.map((h) => (
                        <li key={h.id}><button type="button" onClick={h.open}>{h.title}</button></li>
                      ))}
                    </ul>
                  )}
                </div>
              </div>
            );
          })}
        </div>
      ) : (
        <>
          {shelves.map((s) => (
            <section key={s.key} className="bd-home-shelf" aria-labelledby={`shelf-${s.key}`}>
              <div className="bd-home-shelf__head">
                <div className="bd-home-shelf__arts">
                  {[...new Set<string>(s.items.map((c) => c.subject))].slice(0, axis === 'subject' ? 3 : 0).map((code) => (
                    <SubjectArtImg key={code} subject={subjectName(code)} className="bd-home-shelf__art" />
                  ))}
                </div>
                <div>
                  <h2 className="bd-h3" id={`shelf-${s.key}`}>{s.title}</h2>
                  <div className="bd-tiny" style={{ marginTop: 4 }}>{t('courses.lessonsCount', { count: s.lessons })}</div>
                </div>
              </div>
              <div className="bd-home-shelf__grid">
                {s.items.map((c) => cell(c, s.key.includes('-')))}
              </div>
            </section>
          ))}
          {soon.length > 0 && (
            <p className="bd-tiny" style={{ marginTop: 16 }}>
              {L('Bientôt :', 'Byento :')} {soon.map((code) => subjectName(code)).join(', ')}
            </p>
          )}
        </>
      )}
    </div>
  );
}
