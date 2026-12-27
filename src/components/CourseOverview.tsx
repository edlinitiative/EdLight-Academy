/**
 * CourseOverview — the landing screen for a course (Boards design, 2026-12)
 * ─────────────────────────────────────────────────────────────────────────
 * A compact header — title, what the course covers, the student's progress,
 * ONE action that enters the right lesson ("Continuer : <leçon>") and a quiet
 * "S'entraîner sur ce cours" link — with the course's board on the right.
 * Then the chapters, numbered, as one sheet of rows; a row opens to its
 * lessons. A deep link to a lesson skips this screen (CourseDetail opens
 * `?lesson=` directly).
 *
 * Honesty rules:
 *  - the summary only says what the course covers: the generated "Cours de …
 *    enseigné en vidéo par EdLight" opening sentence is dropped;
 *  - duration only when the lessons carry real lengths. `course.length` and
 *    lesson `duration` default to 15 min per lesson in the data layer, so a
 *    total that is just "lessons × 15" is a placeholder and is not shown;
 *  - outcomes ("Ce que tu sauras faire") only when authored;
 *  - instructors only when a verified one is bound (CourseInstructors);
 *  - evidence words stay separate statements (terminées · pratiquées ·
 *    maîtrisées), never summed; a chapter with none says nothing;
 *  - a failed progress read is said, never drawn as 0/N.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import { ChevronDown, Check, Info } from './icons';
import CourseInstructors from './CourseInstructors';
import { authoredDescription } from '../utils/lessonCopy';
import { displayCourseName } from '../utils/courseName';
import { courseCover, courseCoverStyle } from '../utils/courseCovers';
import { EVIDENCE, practiceHref } from '../utils/learningJourney';
import '../styles/bd-course.css';

function getLessons(module) {
  return Array.isArray(module?.lessons) ? module.lessons : [];
}

/** The data layer's per-lesson fallback length, in minutes. */
const PLACEHOLDER_LESSON_MINUTES = 15;

/** Real minutes for a set of lessons, or 0 when they only carry the placeholder. */
export function realLessonMinutes(lessons: Array<{ duration?: unknown }>): number {
  if (!lessons.length) return 0;
  const mins = lessons.map((l) => parseInt(String(l?.duration ?? ''), 10));
  // Any lesson still on the fallback makes the total partly invented: say nothing.
  if (mins.some((m) => !Number.isFinite(m) || m <= 0 || m === PLACEHOLDER_LESSON_MINUTES)) return 0;
  return mins.reduce((a, b) => a + b, 0);
}

/** One lesson's real minutes, or 0. */
function lessonMinutes(l: { duration?: unknown }): number {
  const m = parseInt(String(l?.duration ?? ''), 10);
  return Number.isFinite(m) && m > 0 && m !== PLACEHOLDER_LESSON_MINUTES ? m : 0;
}

/** Authored learning outcomes, if the course document carries any. */
function authoredOutcomes(course): string[] {
  const raw = course?.outcomes ?? course?.learningOutcomes ?? course?.learning_outcomes;
  const list = Array.isArray(raw) ? raw : typeof raw === 'string' ? raw.split(/\n+/) : [];
  return list.map((s) => String(s || '').replace(/^\s*[-•*]\s*/, '').trim()).filter(Boolean).slice(0, 6);
}

/** Independent evidence counts over a set of lessons (same rules as Home). */
function evidenceOf(lessons: any[], completed: Set<string>, mastery: any) {
  let done = 0; let practised = 0; let mastered = 0;
  for (const l of lessons) {
    if (!l?.id) continue;
    const rec = mastery?.[l.id];
    if (completed.has(l.id) || rec?.completed) done += 1;
    if (typeof rec?.bestPct === 'number') practised += 1;
    if (rec?.masteredAt) mastered += 1;
  }
  return { done, practised, mastered };
}

const SUBJECTS: Record<string, [string, string]> = {
  math: ['Mathématiques', 'Matematik'],
  phys: ['Physique', 'Fizik'],
  chem: ['Chimie', 'Chimi'],
  econ: ['Économie', 'Ekonomi'],
  hist: ['Histoire', 'Istwa'],
};
const ROMAN = ['', 'I', 'II', 'III', 'IV'];

/** "math-ns1" → "NS I", for the board's corner tag. */
export function levelTag(courseId?: string | null): string | null {
  const m = String(courseId || '').match(/-ns([1-4])$/i);
  return m ? `NS ${ROMAN[Number(m[1])]}` : null;
}

export default function CourseOverview({
  course,
  modules = [],
  progress = null,
  isEnrolled = false,
  resumeTarget = { module: 0, lesson: 0 },
  hasProgress = false,
  onStart,
  onSelectModule,
  onSelectLesson,
  mastery = null,
  staleLesson = false,
  backTo = '/courses',
  progressFailed = false,
  onRetryProgress,
}: {
  course: any;
  modules?: any[];
  progress?: any;
  isEnrolled?: boolean;
  resumeTarget?: { module: number; lesson: number };
  hasProgress?: boolean;
  onStart: () => void;
  /** Open a chapter at its first unfinished lesson (chapters with no lesson list). */
  onSelectModule?: (idx: number) => void;
  /** Open one lesson from an expanded chapter. */
  onSelectLesson?: (moduleIdx: number, lessonIdx: number) => void;
  mastery?: any;
  /** The `?lesson=` this page was opened with doesn't exist in the course. */
  staleLesson?: boolean;
  /** The catalogue URL to return to (with its filters when known). */
  backTo?: string;
  /** The student's progress / mastery read failed — never drawn as 0/N. */
  progressFailed?: boolean;
  onRetryProgress?: () => void;
}) {
  const navigate = useNavigate();
  const { i18n } = useTranslation();
  const isCreole = i18n.language === 'ht';
  const L = (fr: string, ht: string) => (isCreole ? ht : fr);

  const totalModules = modules.length;
  const allLessons = useMemo(() => modules.flatMap((m) => getLessons(m)), [modules]);
  const totalLessons = allLessons.length || course.videoCount || 0;

  const completedSet = useMemo(() => new Set<string>(progress?.completedLessons || []), [progress?.completedLessons]);
  const masteryMap = mastery || {};
  const courseEvidence = useMemo(() => evidenceOf(allLessons, completedSet, masteryMap), [allLessons, completedSet, masteryMap]);
  const percent = totalLessons > 0 ? Math.min(100, Math.round((courseEvidence.done / totalLessons) * 100)) : 0;
  const allDone = totalLessons > 0 && allLessons.every((l) => l?.id && completedSet.has(l.id));

  const totalMinutes = realLessonMinutes(allLessons);
  const formatDuration = (minutes: number) => {
    const hours = Math.floor(minutes / 60);
    const mins = minutes % 60;
    const hourLabel = isCreole ? 'èdtan' : 'h';
    const minLabel = isCreole ? 'minit' : 'min';
    if (hours && mins) return `${hours} ${hourLabel} ${mins} ${minLabel}`;
    if (hours) return `${hours} ${hourLabel}`;
    return `${mins} ${minLabel}`;
  };

  // What the course covers. An authored description as is; the catalogue's
  // generated one without its boilerplate opening sentence ("Cours de X …,
  // enseigné en vidéo par EdLight."), which names nothing the title doesn't.
  const description = authoredDescription(course.description) || '';
  const rawDesc = typeof course.description === 'string' ? course.description.trim() : '';
  const summary = displayCourseName(description || rawDesc.replace(/^[^.]*\b(?:edlight)\b[^.]*\.\s*/i, '').trim());
  const cover = courseCover(course.id);
  const coverStyle = courseCoverStyle(course.id);
  const level = levelTag(course.id);
  const outcomes = authoredOutcomes(course);
  const subjectKey = String(course.id || '').split('-')[0];
  const subjectLabel = SUBJECTS[subjectKey]?.[isCreole ? 1 : 0] || '';

  const resumeLesson = getLessons(modules[resumeTarget.module])[resumeTarget.lesson];
  const resumeLessonTitle = resumeLesson?.title || '';

  // ONE action, named after what it opens.
  const ctaLabel = allDone
    ? L('Revoir le cours', 'Revize kou a')
    : resumeLessonTitle
      ? (hasProgress
          ? L(`Continuer : ${resumeLessonTitle}`, `Kontinye : ${resumeLessonTitle}`)
          : L(`Commencer : ${resumeLessonTitle}`, `Kòmanse : ${resumeLessonTitle}`))
      : (hasProgress ? L('Continuer', 'Kontinye') : L('Commencer', 'Kòmanse'));

  // The course's practice, as a quiet alternative — not a second primary.
  const coursePracticeHref = course.code ? practiceHref({ course: course.code }) : '/quizzes';

  const [descOpen, setDescOpen] = useState(false);
  const longDesc = summary.length > 240;

  // Chapters start closed (the header's one action already resumes the
  // right lesson); any chapter toggles.
  const [open, setOpen] = useState<Set<number>>(() => new Set());
  useEffect(() => { setOpen(new Set()); }, [course.id]);
  const toggle = (idx: number) => setOpen((prev) => {
    const next = new Set(prev);
    if (next.has(idx)) next.delete(idx); else next.add(idx);
    return next;
  });

  const showProgress = isEnrolled && totalLessons > 0;

  const evidenceLine = (e: { done: number; practised: number; mastered: number }) => {
    const parts: string[] = [];
    if (e.done > 0) parts.push(L(`${e.done} terminée${e.done > 1 ? 's' : ''}`, `${e.done} fini`));
    if (e.practised > 0) parts.push(L(`${e.practised} pratiquée${e.practised > 1 ? 's' : ''}`, `${e.practised} pratike`));
    if (e.mastered > 0) parts.push(L(`${e.mastered} maîtrisée${e.mastered > 1 ? 's' : ''}`, `${e.mastered} metrize`));
    return parts.join(' · ');
  };
  const courseEvText = evidenceLine({ done: 0, practised: courseEvidence.practised, mastered: courseEvidence.mastered });

  return (
    <div className="bd-wrap bd-page bd-co">
      {staleLesson && (
        <p className="bd-co__notice" role="status">
          <Info size={16} aria-hidden="true" />
          {L(
            'Cette leçon n’est plus disponible dans ce cours. Voici le cours ; reprends où tu en es.',
            'Leson sa a pa disponib ankò nan kou sa a. Men kou a ; kontinye kote ou te rive a.',
          )}
        </p>
      )}

      <header className="bd-co__head">
        <div className="bd-co__intro">
          <p className="bd-crumb">
            <button type="button" className="bd-co__crumb" onClick={() => navigate(backTo)}>
              {L('Cours', 'Kou')}<span className="qz__sr-only"> : {L('retour au catalogue', 'retounen nan katalòg la')}</span>
            </button>
            {subjectLabel && <> · {subjectLabel}</>}
          </p>
          <h1 className="bd-h1 bd-co__title">{displayCourseName(course.name || course.title)}</h1>
          {summary && (
            <>
              <p className={`bd-co__sum${longDesc && !descOpen ? ' is-clamped' : ''}`}>{summary}</p>
              {longDesc && (
                <button type="button" className="bd-link bd-link--sm bd-co__more" aria-expanded={descOpen} onClick={() => setDescOpen((o) => !o)}>
                  {descOpen ? L('Voir moins', 'Wè mwens') : L('Lire la suite', 'Li rès la')}
                </button>
              )}
            </>
          )}

          {progressFailed && totalLessons > 0 ? (
            <p className="bd-co__fail bd-small" role="alert">
              {L('Ta progression n’a pas pu se charger. Rien n’est perdu : elle est enregistrée sur ton compte.',
                'Pwogrè ou pa t ka chaje. Anyen pa pèdi : li anrejistre sou kont ou.')}
              {' '}
              <button type="button" className="bd-link bd-link--sm" onClick={onRetryProgress}>{L('Réessayer', 'Eseye ankò')}</button>
            </p>
          ) : showProgress ? (
            <div className="bd-co__progress">
              <div
                className="bd-bar"
                role="progressbar"
                aria-valuemin={0}
                aria-valuemax={100}
                aria-valuenow={percent}
                aria-label={L('Ta progression', 'Pwogrè ou')}
              >
                <i style={{ width: `${percent}%` }} />
              </div>
              <p className="bd-tiny bd-num">
                {L(`${courseEvidence.done} leçon${courseEvidence.done > 1 ? 's' : ''} sur ${totalLessons}`, `${courseEvidence.done} leson sou ${totalLessons}`)}
                {courseEvText ? ` · ${courseEvText}` : ''}
              </p>
            </div>
          ) : (
            <p className="bd-tiny bd-co__facts bd-num">
              {L(`${totalModules} chapitre${totalModules === 1 ? '' : 's'}, ${totalLessons} leçon${totalLessons === 1 ? '' : 's'}`, `${totalModules} chapit, ${totalLessons} leson`)}
            </p>
          )}

          <div className="bd-co__acts">
            <button type="button" className="bd-btn bd-btn--primary bd-co__cta" onClick={onStart}>
              <span className="bd-co__cta-label">{ctaLabel}</span>
            </button>
            <button type="button" className="bd-link" onClick={() => navigate(coursePracticeHref)}>
              {L('S’entraîner sur ce cours', 'Pratike sou kou sa a')}
            </button>
          </div>
        </div>

        {cover && (
          <div className="bd-board bd-co__board">
            <img src={cover} alt="" decoding="async" style={coverStyle} />
            {level && <span className="bd-board__lvl">{level}</span>}
          </div>
        )}
      </header>

      {totalModules > 0 && (
        <section className="bd-sec" aria-labelledby="course-outline-title">
          <div className="bd-sech">
            <h2 id="course-outline-title" className="bd-h2">
              {L(`${totalModules} chapitre${totalModules === 1 ? '' : 's'}`, `${totalModules} chapit`)}
            </h2>
            {totalMinutes > 0 && <span className="bd-tiny">{L(`${formatDuration(totalMinutes)} de vidéo`, `${formatDuration(totalMinutes)} videyo`)}</span>}
          </div>
          <ol className="bd-sheet bd-co__chapters">
            {modules.map((module, idx) => {
              const lessons = getLessons(module);
              const ev = evidenceOf(lessons, completedSet, masteryMap);
              const moduleDone = lessons.length > 0 && ev.done >= lessons.length;
              const started = ev.done > 0 || (hasProgress && idx === resumeTarget.module);
              const modulePct = lessons.length > 0 ? Math.round((ev.done / lessons.length) * 100) : 0;
              const moduleMinutes = realLessonMinutes(lessons);
              const isOpen = open.has(idx) && lessons.length > 0;
              const listId = `co-ch-${module.id ?? idx}`;
              const evText = isEnrolled ? evidenceLine(ev) : '';
              return (
                <li key={module.id || idx} className={`bd-co__ch${isOpen ? ' is-open' : ''}`}>
                  <button
                    type="button"
                    className="bd-co__chhead"
                    aria-expanded={lessons.length > 0 ? isOpen : undefined}
                    aria-controls={lessons.length > 0 ? listId : undefined}
                    onClick={() => (lessons.length > 0 ? toggle(idx) : onSelectModule?.(idx))}
                  >
                    <span className={`bd-co__num${started ? ' is-on' : ''}`} aria-hidden="true">
                      {moduleDone ? <Check size={18} weight="bold" /> : idx + 1}
                    </span>
                    <span className="bd-co__chbody">
                      <span className="bd-co__chtitle">
                        <span className="qz__sr-only">{L(`Chapitre ${idx + 1} : `, `Chapit ${idx + 1} : `)}</span>
                        {module.title}
                      </span>
                      <span className="bd-tiny">
                        {L(`${lessons.length} leçon${lessons.length === 1 ? '' : 's'}`, `${lessons.length} leson`)}
                        {moduleMinutes > 0 ? `, ${formatDuration(moduleMinutes)}` : ''}
                        {evText ? `, ${evText}` : ''}
                      </span>
                    </span>
                    {isEnrolled && lessons.length > 0 && (
                      <span className="bd-bar bd-co__chbar" aria-hidden="true"><i style={{ width: `${modulePct}%` }} /></span>
                    )}
                    <ChevronDown size={18} className="bd-co__chev" aria-hidden="true" />
                  </button>
                  {isOpen && (
                    <ul className="bd-co__lessons" id={listId}>
                      {lessons.map((lsn, lidx) => {
                        const done = !!lsn?.id && completedSet.has(lsn.id);
                        const current = hasProgress && !allDone && idx === resumeTarget.module && lidx === resumeTarget.lesson;
                        const mins = lessonMinutes(lsn);
                        return (
                          <li key={lsn.id ?? lidx}>
                            <button
                              type="button"
                              className={`bd-co__lsn${current ? ' is-on' : ''}${done ? ' is-done' : ''}`}
                              aria-current={current ? 'step' : undefined}
                              onClick={() => (onSelectLesson ? onSelectLesson(idx, lidx) : onSelectModule?.(idx))}
                            >
                              <span className="bd-co__mark" aria-hidden="true">
                                {done ? <Check size={15} weight="bold" /> : <span className="bd-dot" />}
                              </span>
                              {(done || current) && (
                                <span className="qz__sr-only">
                                  {[current ? L('En cours', 'An kou') : '', done ? (isCreole ? EVIDENCE.completed.ht : EVIDENCE.completed.fr) : ''].filter(Boolean).join(', ')} :{' '}
                                </span>
                              )}
                              <span className="bd-co__lsntitle"><span className="bd-co__lsnno">{idx + 1}.{lidx + 1}</span> {lsn.title}</span>
                              {current
                                ? <span className="bd-co__lsntail is-on" aria-hidden="true">{L('En cours', 'An kou')}</span>
                                : mins > 0 ? <span className="bd-tiny bd-num">{mins} min</span> : null}
                            </button>
                          </li>
                        );
                      })}
                    </ul>
                  )}
                </li>
              );
            })}
          </ol>
        </section>
      )}

      {outcomes.length > 0 && (
        <section className="bd-sec" aria-labelledby="course-outcomes-title">
          <h2 id="course-outcomes-title" className="bd-h2">{L('Ce que tu sauras faire', 'Sa w ap konn fè')}</h2>
          <ul className="bd-co__outcomes">
            {outcomes.map((o) => <li key={o}>{o}</li>)}
          </ul>
        </section>
      )}

      <CourseInstructors courseId={course.id} />
    </div>
  );
}
