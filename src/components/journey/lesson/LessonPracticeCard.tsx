/**
 * LessonPracticeCard — "Vérifie que tu as compris", the one fill block under
 * the lesson (Boards design, 2026-12).
 *
 *  - Question 1 is live: a real bank question of this chapter, answerable in
 *    place. The pick shows right/wrong and the right answer immediately — the
 *    check is the activity, not a picture of it. No qualifying question, no
 *    block (never invented).
 *  - The scope is said truthfully: the session behind it is the CHAPTER's
 *    (the practice page scopes by unit), so the count reads "sur N" of that
 *    session and the line names the chapter.
 *  - The page's one solid action ("Faire les exercices") sits in the title
 *    row above; after an answer, the way on here is a text link to the same
 *    handoff (practiceHref).
 */
import React, { useEffect, useState } from 'react';
import { Link } from 'react-router-dom';
import { Check, X } from '../../icons';
import type { ChapterPractice } from './chapterPractice';
import type { PreviewQuestion } from './previewQuestion';

const LETTERS = ['A', 'B', 'C', 'D'];

export default function LessonPracticeCard({
  isCreole,
  practice,
  sessionCount,
  unitTitle,
  question,
  otherPracticeHref,
  onOpenPractice,
  onAnswered,
  children,
}: {
  isCreole: boolean;
  practice: ChapterPractice;
  /** Questions the quiz session will hold (≤10); 0 = unknown. */
  sessionCount: number;
  unitTitle?: string;
  question: PreviewQuestion | null;
  otherPracticeHref?: string | null;
  /** The handoff was opened from here (analytics lives with the caller). */
  onOpenPractice?: () => void;
  /** The student answered the live question. */
  onAnswered?: () => void;
  /** Unit-level content under the block (the chapter test row). */
  children?: React.ReactNode;
}) {
  const L = (fr: string, ht: string) => (isCreole ? ht : fr);
  const [picked, setPicked] = useState<number | null>(null);
  useEffect(() => { setPicked(null); }, [question?.id, question?.stem]);

  const n = sessionCount;
  const answered = picked != null && question;
  const right = answered && picked === question!.correctIndex;

  let block: React.ReactNode = null;
  if (practice.status === 'loading') {
    block = (
      <div className="bd-fill bd-lsn-check bd-lsn-check--loading" aria-busy="true">
        <div className="bd-skel" style={{ height: 18, width: 200 }} />
        <div className="bd-skel" style={{ height: 22, width: '60%', marginTop: 16 }} />
        <span className="qz__sr-only" role="status">{L('Recherche des exercices du chapitre…', 'N ap chèche egzèsis chapit la…')}</span>
      </div>
    );
  } else if (practice.status === 'none') {
    block = (
      <p className="bd-lsn-check__none bd-small bd-mute">
        {L('Ce chapitre n’a pas encore de questions d’entraînement.', 'Chapit sa a poko gen kesyon pou pratike.')}
        {otherPracticeHref && (
          <>
            {' '}
            <Link className="bd-link bd-link--sm" to={otherPracticeHref}>{L('Choisir d’autres exercices', 'Chwazi lòt egzèsis')}</Link>
          </>
        )}
      </p>
    );
  } else if (practice.status === 'ready' && question) {
    block = (
      <section className="bd-fill bd-lsn-check" aria-labelledby="lesson-check-title">
        <div className="bd-lsn-check__head">
          <h2 id="lesson-check-title" className="bd-h3">{L('Vérifie que tu as compris', 'Verifye ou konprann')}</h2>
          <span className="bd-tiny bd-num">
            {n > 0 ? L(`1 question sur ${n}`, `1 kesyon sou ${n}`) : L('1 question', '1 kesyon')}
          </span>
        </div>
        {unitTitle && <p className="bd-tiny bd-lsn-check__scope">{L(`Sur le chapitre ${unitTitle}`, `Sou chapit ${unitTitle}`)}</p>}
        <p className="bd-lsn-check__stem" id="lx-preview-stem">{question.stem}</p>
        <div
          className={`bd-lsn-check__answers${question.options.length > 2 ? '' : ' bd-lsn-check__answers--two'}`}
          role="group"
          aria-labelledby="lx-preview-stem"
        >
          {question.options.map((opt, i) => {
            const state = !answered ? '' : i === question.correctIndex ? ' is-right' : i === picked ? ' is-wrong' : ' is-dim';
            return (
              <button
                key={`${i}-${opt}`}
                type="button"
                className={`bd-lsn-answer${state}`}
                aria-pressed={picked === i}
                disabled={!!answered}
                onClick={() => { setPicked(i); onAnswered?.(); }}
              >
                <span className="bd-lsn-answer__letter" aria-hidden="true">
                  {answered && i === question.correctIndex ? <Check size={14} weight="bold" /> : answered && i === picked ? <X size={14} weight="bold" /> : LETTERS[i]}
                </span>
                <span className="bd-lsn-answer__text">{opt}</span>
              </button>
            );
          })}
        </div>
        <p className="bd-lsn-check__verdict" role="status" aria-live="polite">
          {answered && (
            <>
              {right
                ? L('Juste. ', 'Se sa. ')
                : L(`Pas tout à fait : c’était « ${question.options[question.correctIndex]} ». `, `Pa tout bon : se te « ${question.options[question.correctIndex]} ». `)}
              <Link className="bd-link bd-link--sm" to={practice.href} onClick={onOpenPractice}>
                {L('Continuer l’exercice', 'Kontinye egzèsis la')}
              </Link>
            </>
          )}
        </p>
      </section>
    );
  }

  if (!block && !children) return null;
  return (
    <div className="bd-lsn-checkwrap">
      {block}
      {children}
    </div>
  );
}
