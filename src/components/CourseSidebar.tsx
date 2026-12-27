/**
 * CourseSidebar — the lesson page's chapter rail (Boards design, 2026-12).
 *
 * A plain list, no box: "Contenu du cours" with the student's count, the open
 * chapter's lessons (a tick for finished, a blue dot and a tint for the one on
 * screen, a grey dot otherwise), and every other chapter as a hairline row.
 * On the wide layout it is a sticky right rail; on a phone it simply follows
 * the lesson, so the next lessons are a scroll away instead of behind a
 * drawer.
 *
 * State is a symbol AND words, never colour alone (screen-reader text names
 * the lesson on screen and the finished ones).
 */
import React, { useState, useEffect, useRef, useCallback } from 'react';
import { useTranslation } from 'react-i18next';
import { Check, ChevronDown } from './icons';

const STORAGE_KEY = (courseId) => `sidebar-expanded:${courseId}`;

function loadExpanded(courseId) {
  try {
    const raw = sessionStorage.getItem(STORAGE_KEY(courseId));
    if (raw) return new Set<number>(JSON.parse(raw));
  } catch { /* private mode */ }
  return new Set<number>([0]);
}

function saveExpanded(courseId, set) {
  try {
    sessionStorage.setItem(STORAGE_KEY(courseId), JSON.stringify([...set]));
  } catch { /* private mode */ }
}

/** A lesson's real minutes, or 0 for the data layer's 15-minute placeholder. */
function minutesOf(d: unknown): number {
  const m = parseInt(String(d ?? ''), 10);
  return Number.isFinite(m) && m > 0 && m !== 15 ? m : 0;
}

export default function CourseSidebar({
  courseId,
  modules = [],
  activeModule,
  activeLesson,
  progress,
  isEnrolled,
  onSelectLesson,
}: {
  courseId?: string;
  modules?: any[];
  activeModule: number;
  activeLesson: number;
  progress?: any;
  isEnrolled?: boolean;
  onSelectLesson: (moduleIdx: number, lessonIdx: number) => void;
  /** Accepted for callers that still pass it; mastery shows on the lesson itself. */
  mastery?: any;
}) {
  const { t, i18n } = useTranslation();
  const isCreole = i18n.language === 'ht';
  const [expanded, setExpanded] = useState<Set<number>>(() => loadExpanded(courseId));
  const activeLessonRef = useRef<HTMLButtonElement>(null);
  const listRef = useRef<HTMLDivElement>(null);

  useEffect(() => { setExpanded(loadExpanded(courseId)); }, [courseId]);

  // The chapter on screen is always open.
  useEffect(() => {
    setExpanded((prev) => (prev.has(activeModule) ? prev : new Set(prev).add(activeModule)));
  }, [activeModule]);

  useEffect(() => { if (courseId) saveExpanded(courseId, expanded); }, [courseId, expanded]);

  // Keep the lesson on screen visible inside the (scrolling) rail.
  useEffect(() => {
    const el = activeLessonRef.current;
    const list = listRef.current;
    if (!el || !list || list.scrollHeight <= list.clientHeight) return;
    el.scrollIntoView?.({ block: 'nearest' });
  }, [activeModule, activeLesson]);

  const totalLessons = modules.reduce((sum, m) => sum + (m.lessons?.length || 0), 0);
  const completed: string[] = progress?.completedLessons || [];
  const completedCount = completed.length;

  const toggle = (idx: number) => setExpanded((prev) => {
    const next = new Set(prev);
    if (next.has(idx)) next.delete(idx); else next.add(idx);
    return next;
  });

  // Arrow keys move between the rail's buttons.
  const handleKeyDown = useCallback((e: React.KeyboardEvent) => {
    if (e.key !== 'ArrowDown' && e.key !== 'ArrowUp') return;
    e.preventDefault();
    const buttons = Array.from(listRef.current?.querySelectorAll('button[data-nav]') ?? []) as HTMLElement[];
    const current = buttons.indexOf(document.activeElement as HTMLElement);
    const next = e.key === 'ArrowDown' ? buttons[current + 1] : buttons[current - 1];
    next?.focus();
  }, []);

  const chapterWord = isCreole ? 'Chapit' : 'Chapitre';

  return (
    <aside id="lesson-outline" className="bd-rail" aria-labelledby="lesson-outline-title">
      <div className="bd-rail__head">
        <h2 id="lesson-outline-title" className="bd-rail__title">{t('courses.courseContent', 'Contenu du cours')}</h2>
        {isEnrolled && totalLessons > 0 && (
          <span className="bd-tiny bd-num">
            {isCreole ? `${completedCount}/${totalLessons} fini` : `${completedCount}/${totalLessons} terminées`}
          </span>
        )}
      </div>

      <div className="bd-rail__list" ref={listRef} onKeyDown={handleKeyDown}>
        {modules.length === 0 && (
          <p className="bd-tiny">{t('courses.sidebarEmpty', 'Les modules de ce cours apparaîtront ici bientôt.')}</p>
        )}
        {modules.map((module, idx) => {
          const lessons = Array.isArray(module.lessons) ? module.lessons : [];
          const isOpen = expanded.has(idx) && lessons.length > 0;
          const isActiveModule = idx === activeModule;
          const childrenId = `module-lessons-${module.id ?? idx}`;
          return (
            <div key={module.id ?? idx} className={`bd-rail__ch${isOpen ? ' is-open' : ''}${isActiveModule ? ' is-active' : ''}`}>
              <button
                type="button"
                data-nav
                className="bd-rail__chhead"
                aria-expanded={lessons.length > 0 ? isOpen : undefined}
                aria-controls={lessons.length > 0 ? childrenId : undefined}
                onClick={() => {
                  if (lessons.length > 0) toggle(idx);
                  else onSelectLesson(idx, 0);
                }}
              >
                <span className="bd-rail__chname">
                  <span className="bd-rail__chno">{chapterWord} {idx + 1}</span>
                  {isOpen ? ' · ' : ' '}
                  {module.title}
                </span>
                {lessons.length > 0 && <ChevronDown size={16} className="bd-rail__chev" aria-hidden="true" />}
              </button>

              {isOpen && (
                <div className="bd-rail__lessons" id={childrenId}>
                  {lessons.map((lsn, lidx) => {
                    const isActiveLesson = isActiveModule && lidx === activeLesson;
                    const isCompleted = !!lsn?.id && completed.includes(lsn.id);
                    const mins = minutesOf(lsn.duration);
                    return (
                      <button
                        key={lsn.id ?? `${idx}-${lidx}`}
                        type="button"
                        data-nav
                        ref={isActiveLesson ? activeLessonRef : null}
                        className={`bd-rail__lsn${isActiveLesson ? ' is-on' : ''}${isCompleted ? ' is-done' : ''}`}
                        aria-current={isActiveLesson ? 'step' : undefined}
                        onClick={() => onSelectLesson(idx, lidx)}
                      >
                        <span className="bd-rail__mark" aria-hidden="true">
                          {isCompleted ? <Check size={15} weight="bold" /> : <span className="bd-dot" />}
                        </span>
                        {(isCompleted || isActiveLesson) && (
                          <span className="qz__sr-only">
                            {[
                              isActiveLesson ? (isCreole ? 'Leson ki ouvè kounye a' : 'Leçon en cours') : '',
                              isCompleted ? (isCreole ? 'Fini' : 'Terminée') : '',
                            ].filter(Boolean).join(', ')}{' : '}
                          </span>
                        )}
                        <span className="bd-rail__lsntitle">
                          <span className="bd-rail__num">{idx + 1}.{lidx + 1}</span> {lsn.title}
                        </span>
                        {mins > 0 && <span className="bd-tiny bd-num">{mins} min</span>}
                      </button>
                    );
                  })}
                </div>
              )}
            </div>
          );
        })}
      </div>
    </aside>
  );
}
