import React, { useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { evidenceLabel, trackJourney } from '../../../utils/learningJourney';
import { lessonFrame, isWeakStill } from '../../../utils/lessonFrames';
import { courseCover, courseCoverStyle } from '../../../utils/courseCovers';
import { GRADES } from '../../../../shared/trackConfig';
import useStore from '../../../contexts/store';
import { formatClock, lessonHref, flatLessons, type Continuation } from './homeJourney';

/**
 * HomeContinuation — LJ-01's one dominant next action on the signed-in Home,
 * drawn as the Boards "Reprendre" block (Ted, 2026-12-27): the lesson's own
 * board on the left, sharp and full height, on one fill block with the
 * lesson, where it sits in its chapter (lesson by lesson) and the page's ONE
 * solid button. The student can read where the button goes before pressing it.
 *
 * Every state the PRD's matrix asks of Home is drawn here: loading (a
 * skeleton the shape of the block), load failure (retry, while the rest of
 * the page stays usable), new account, class not chosen, class not covered,
 * covered-but-unpublished class, caught up, stale link.
 */

type Props = {
  state: Continuation | null;
  loading: boolean;
  failed: boolean;
  /** What failed: the catalogue (default) or the student's own records. */
  failedKind?: 'catalog' | 'records';
  onRetry: () => void;
  retrying?: boolean;
  /** Due review questions; null while unknown (never shown as 0). */
  dueCount: number | null;
  /** Answers saved on the unfinished exam, when its attempt is known. */
  examAnswered?: number | null;
  /** The student's class code ('NS1', '9e'…), or null when not chosen. */
  grade: string | null;
  onSkipClass: () => void;
  subjectName: (code: string) => string;
  levelLabel: (lv: string) => string;
  courseLevel: (c: any) => string;
  L: (fr: string, ht: string) => string;
  /** Lesson ids of the continuation's course that are recorded as done
   *  (drives the lesson-by-lesson chapter bar). */
  doneIds?: Set<string>;
};

const gradeLabel = (code: string, isCreole: boolean) => {
  const g = GRADES.find((x: any) => x.code === code) as any;
  return g ? (isCreole ? g.labelHt : g.label) : code;
};

export default function HomeContinuation({
  state, loading, failed, failedKind = 'catalog', onRetry, retrying, dueCount, examAnswered, grade, onSkipClass,
  subjectName, levelLabel, courseLevel, L, doneIds,
}: Props) {
  const navigate = useNavigate();
  const language = useStore((s) => s.language);
  const setGrade = useStore((s) => s.setGrade);
  const setGradeChosen = useStore((s) => s.setGradeChosen);
  const isCreole = language === 'ht';
  const [changingClass, setChangingClass] = useState(false);

  const select = (action: string, extra?: Record<string, string | number | boolean | null | undefined>) =>
    trackJourney('learning_next_action_selected', { source: 'home', action, ...extra });

  // ── Secondary action: the review count, as a text link ──────────────────
  const secondary = typeof dueCount === 'number' && dueCount > 0 ? (
    <Link to="/revision" className="bd-link" onClick={() => select('review', { due: dueCount })}>
      {L(`${dueCount} question${dueCount > 1 ? 's' : ''} à revoir`, `${dueCount} kesyon pou revize`)}
    </Link>
  ) : null;

  const classChooser = (
    <div className="bd-home-classes" role="group" aria-label={L('Choisis ta classe', 'Chwazi klas ou')}>
      {GRADES.map((g: any) => (
        <button
          key={g.code}
          type="button"
          className="bd-seg__opt"
          aria-pressed={grade === g.code}
          onClick={() => {
            setGrade(g.code);
            setGradeChosen(true);
            setChangingClass(false);
            select('choose_class', { grade: g.code });
          }}
        >
          {isCreole ? g.labelHt : g.label}
        </button>
      ))}
    </div>
  );

  const plain = (body: React.ReactNode) => (
    <section className="bd-home-resume-block bd-home-resume-block--plain" aria-labelledby="jh-next-title">
      <div className="bd-home-resume-block__body">{body}</div>
    </section>
  );

  if (loading) {
    return (
      <section className="bd-home-resume-block" aria-busy="true" aria-label={L('Ta prochaine leçon', 'Pwochen leson ou')}>
        <div className="bd-home-resume-block__media"><div className="bd-skel" style={{ aspectRatio: '16 / 9' }} /></div>
        <div className="bd-home-resume-block__body">
          <div className="bd-skel" style={{ width: '38%', height: 14 }} />
          <div className="bd-skel" style={{ width: '72%', height: 28, marginTop: 12 }} />
          <div className="bd-skel" style={{ width: '46%', height: 14, marginTop: 10 }} />
          <div className="bd-skel" style={{ width: 190, height: 44, marginTop: 24 }} />
        </div>
        <span className="bd-home-sr" role="status">{L('Chargement de ta prochaine leçon…', 'N ap chaje pwochen leson ou…')}</span>
      </section>
    );
  }

  if (failed) {
    return plain(
      <>
        {failedKind === 'records' ? (
          <>
            <h2 id="jh-next-title" className="bd-home-resume-block__title">{L('Ta progression n’a pas pu se charger', 'Pwogrè ou pa t ka chaje')}</h2>
            <p className="bd-home-resume-block__sub">
              {L('Rien n’est perdu : elle est enregistrée sur ton compte. Vérifie ta connexion, puis réessaie.',
                'Anyen pa pèdi : li anrejistre sou kont ou. Tcheke koneksyon ou, epi eseye ankò.')}
            </p>
          </>
        ) : (
          <>
            <h2 id="jh-next-title" className="bd-home-resume-block__title">{L('Tes cours n’ont pas pu se charger', 'Kou ou yo pa t ka chaje')}</h2>
            <p className="bd-home-resume-block__sub">
              {L('Vérifie ta connexion, puis réessaie. Tes examens et tes révisions ci-dessous restent disponibles.',
                'Tcheke koneksyon ou, epi eseye ankò. Egzamen ak revizyon ou yo anba a toujou disponib.')}
            </p>
          </>
        )}
        <div className="bd-home-actions">
          <button type="button" className="bd-btn bd-btn--primary" onClick={onRetry} disabled={retrying} aria-busy={retrying || undefined}>
            {retrying ? L('Nouvel essai…', 'N ap eseye…') : L('Réessayer', 'Eseye ankò')}
          </button>
          {secondary}
        </div>
      </>,
    );
  }

  if (!state) return null;

  const staleNote = 'staleLink' in state && state.staleLink ? (
    <p className="bd-home-resume-block__note">
      {L('La dernière leçon que tu as ouverte n’est plus dans le catalogue. Voici la suite la plus proche.',
        'Dènye leson ou te louvri a pa nan katalòg la ankò. Men pi pwòch etap la.')}
    </p>
  ) : null;

  // ── An unfinished exam stays first (existing rule) ───────────────────────
  if (state.kind === 'exam') {
    return plain(
      <>
        <p className="bd-small bd-mute">{L('Examen blanc en cours', 'Egzamen blan an kou')}</p>
        <h2 id="jh-next-title" className="bd-home-resume-block__title">{state.title}</h2>
        <p className="bd-home-resume-block__sub">
          {typeof examAnswered === 'number'
            ? L(`${examAnswered} réponse${examAnswered > 1 ? 's' : ''} enregistrée${examAnswered > 1 ? 's' : ''}. Tu reprends là où tu t’es arrêté.`,
              `${examAnswered} repons anrejistre. W ap kontinye kote ou te kanpe a.`)
            : L('Tu ne l’as pas encore rendu. Tu reprends là où tu t’es arrêté.', 'Ou poko remèt li. W ap kontinye kote ou te kanpe a.')}
        </p>
        <div className="bd-home-actions">
          <button
            type="button"
            className="bd-btn bd-btn--primary"
            onClick={() => {
              select('resume_exam');
              navigate(state.path, { state: { autostart: true, resume: true } });
            }}
          >
            {L('Reprendre l’examen', 'Kontinye egzamen an')}
          </button>
          {secondary}
        </div>
      </>,
    );
  }

  // ── A real lesson: resume, next, recent course or a first lesson ─────────
  if (state.kind === 'lesson') {
    const { course, unit, unitIndex, lesson, lessonIndex, reason, evidence, positionSec, otherLevel } = state;
    const lvl = courseLevel(course);
    const href = lessonHref(course.id, lesson.id);
    // The lesson's OWN best still, else the course's curated cover.
    const own = lessonFrame(lesson.videoUrl);
    const frame = own && !isWeakStill(own) ? own : courseCover(course.id);
    const frameStyle = frame === own ? undefined : courseCoverStyle(course.id);
    const unitNo = Number(unit?.unit_no) || unitIndex + 1;
    const total = flatLessons(course).length;
    const unitLessons: any[] = Array.isArray(unit?.lessons) ? unit.lessons : [];
    const inUnit = unitLessons.length;
    const done = doneIds || new Set<string>();
    const doneInUnit = unitLessons.filter((l) => done.has(l?.id)).length;
    const isFirst = reason === 'start' && lessonIndex === 0 && unitIndex === 0;
    const cta = reason === 'resume' ? L('Reprendre la leçon', 'Kontinye leson an')
      : reason === 'start' ? L('Commencer la leçon', 'Kòmanse leson an')
        : L('Ouvrir la leçon', 'Louvri leson an');
    const over = isFirst ? L('Ta première leçon', 'Premye leson ou')
      : reason === 'resume' ? L('Reprendre là où tu t’es arrêté', 'Kontinye kote ou te kanpe a')
        : reason === 'next' ? L('La suite de ton cours', 'Swit kou ou a')
          : reason === 'recent' ? L('Dans le dernier cours ouvert', 'Nan dènye kou ou te louvri a')
            : L('Ta prochaine leçon', 'Pwochen leson ou');
    const status: string[] = [];
    if (reason === 'resume' && positionSec > 0) {
      status.push(L(`Reprend à ${formatClock(positionSec)} sur cet appareil`, `Ap repran nan ${formatClock(positionSec)} sou aparèy sa a`));
    }
    if (reason === 'next') status.push(L('Tu as terminé la leçon précédente', 'Ou fini leson anvan an'));
    if (reason === 'start') {
      status.push(state.lesson === flatLessons(course)[0]?.lesson
        ? L(`Première leçon du cours, ${total} leçons`, `Premye leson kou a, ${total} leson`)
        : L(`${total} leçons dans le cours`, `${total} leson nan kou a`));
    }
    const go = () => {
      select(reason === 'start' ? 'start_lesson' : 'resume_lesson', { reason, course_id: course.id, lesson_id: lesson.id });
      if (reason === 'resume' || reason === 'next' || reason === 'recent') {
        trackJourney('lesson_resume_requested', { source: 'home', course_id: course.id, lesson_id: lesson.id, reason, has_position: positionSec > 0 });
      }
    };
    return (
      <section className="bd-home-resume-block" aria-labelledby="jh-next-title">
        <div className="bd-home-resume-block__media">
          <Link to={href} className="bd-board" onClick={go} tabIndex={-1} aria-hidden="true">
            {frame && <img src={frame} alt="" style={frameStyle} />}
            <span className="bd-board__lvl">{levelLabel(lvl)}</span>
            <span className="bd-board__play" />
          </Link>
          {inUnit > 0 && <div className="bd-board__bar"><i style={{ width: `${Math.round((doneInUnit / inUnit) * 100)}%` }} /></div>}
        </div>
        <div className="bd-home-resume-block__body">
          <p className="bd-small bd-mute">{over}</p>
          <h2 id="jh-next-title" className="bd-home-resume-block__title">{lesson.title}</h2>
          <p className="bd-home-resume-block__sub">
            <span>{subjectName(course.subject)} {levelLabel(lvl)}</span>
            <span aria-hidden="true">, </span>
            <span>{unit?.title || L(`Chapitre ${unitNo}`, `Chapit ${unitNo}`)}</span>
            {inUnit > 0 && (
              <>
                <span aria-hidden="true">, </span>
                <span>{L(`Leçon ${lessonIndex + 1} sur ${inUnit}`, `Leson ${lessonIndex + 1} sou ${inUnit}`)}</span>
              </>
            )}
          </p>
          <p className="bd-home-resume-block__facts">
            <span>{evidence ? evidenceLabel(evidence, isCreole) : L('Pas encore commencée', 'Poko kòmanse')}</span>
            {status.map((s) => <span key={s}>{s}</span>)}
            {otherLevel && grade && (
              <span>{L(`Pas ta classe (${gradeLabel(grade, false)})`, `Se pa klas ou (${gradeLabel(grade, true)})`)}</span>
            )}
          </p>
          {inUnit > 1 && (
            <ol className="bd-home-chapter" aria-label={L(`Chapitre ${unitNo}, leçon par leçon`, `Chapit ${unitNo}, leson pa leson`)}>
              {unitLessons.map((l, i) => {
                const isNow = l?.id === lesson.id;
                const isDone = done.has(l?.id);
                return (
                  <li key={l?.id || i} className={isNow ? 'is-now' : isDone ? 'is-done' : ''} title={l?.title}>
                    <i />
                    <span>
                      {unitNo}.{i + 1}
                      <span className="bd-home-sr">
                        {' '}{l?.title}{isDone ? L(', terminée', ', fini') : isNow ? L(', leçon en cours', ', leson an kou') : ''}
                      </span>
                    </span>
                  </li>
                );
              })}
            </ol>
          )}
          {staleNote}
          <div className="bd-home-actions">
            <Link to={href} className="bd-btn bd-btn--primary" onClick={go}>{cta}</Link>
            {secondary}
          </div>
        </div>
      </section>
    );
  }

  // ── No class yet: a skippable choice, with a real first lesson ───────────
  if (state.kind === 'choose-class') {
    const s = state.suggestion;
    return plain(
      <>
        <h2 id="jh-next-title" className="bd-home-resume-block__title">{L('En quelle classe es-tu ?', 'Nan ki klas ou ye ?')}</h2>
        <p className="bd-home-resume-block__sub">
          {L('On te propose alors une première leçon de ta classe. Tu peux la changer à tout moment.',
            'N ap pwopoze w yon premye leson nan klas ou. Ou ka chanje l nenpòt ki lè.')}
        </p>
        {classChooser}
        <div className="bd-home-actions">
          {s && (
            <Link
              to={lessonHref(s.course.id, s.lesson.id)}
              className="bd-link"
              onClick={() => select('start_lesson', { reason: 'no_class', course_id: s.course.id, lesson_id: s.lesson.id })}
            >
              {L('Commencer sans choisir :', 'Kòmanse san chwazi :')} {s.lesson.title}, {subjectName(s.course.subject)} {levelLabel(courseLevel(s.course))}
            </Link>
          )}
          <button type="button" className="bd-home-quiet" onClick={() => { select('skip_class'); onSkipClass(); }}>
            {L('Passer', 'Sote')}
          </button>
        </div>
      </>,
    );
  }

  // ── Class not covered / class not published / caught up ─────────────────
  const changeClass = changingClass ? classChooser : (
    <button type="button" className="bd-home-quiet" onClick={() => setChangingClass(true)}>
      {L('Changer de classe', 'Chanje klas')}
    </button>
  );

  if (state.kind === 'uncovered') {
    const g = state.grade;
    const exam = g === '9e' ? { to: '/exams/9e', fr: 'Voir les épreuves de 9ᵉ AF', ht: 'Gade eprèv 9yèm AF yo' }
      : g === 'POSTBAC' ? { to: '/exams/university', fr: 'Voir les concours d’université', ht: 'Gade konkou inivèsite yo' }
        : null;
    return plain(
      <>
        <p className="bd-small bd-mute">{L('Ta classe', 'Klas ou')} : {gradeLabel(g, isCreole)}</p>
        <h2 id="jh-next-title" className="bd-home-resume-block__title">
          {L('Les cours vidéo ne couvrent pas encore ta classe', 'Kou videyo yo poko kouvri klas ou')}
        </h2>
        <p className="bd-home-resume-block__sub">
          {L('Ils existent pour le Nouveau Secondaire, de NS I à NS IV. Ce n’est pas ta recherche : ce contenu n’a pas encore été publié.',
            'Yo egziste pou Nouvo Segondè a, soti NS I rive NS IV. Se pa rechèch ou : kontni sa a poko pibliye.')}
        </p>
        {staleNote}
        <div className="bd-home-actions">
          {exam ? (
            <Link to={exam.to} className="bd-btn bd-btn--primary" onClick={() => select('uncovered_exams', { grade: g })}>
              {L(exam.fr, exam.ht)}
            </Link>
          ) : (
            <Link to="/courses?niveau=NSI" className="bd-btn bd-btn--primary" onClick={() => select('uncovered_browse', { grade: g })}>
              {L('Voir les cours de NS I', 'Gade kou NS I yo')}
            </Link>
          )}
          {exam && (
            <Link to="/courses?niveau=NSI" className="bd-link" onClick={() => select('uncovered_browse', { grade: g })}>
              {L('Cours de NS I (autre classe)', 'Kou NS I (lòt klas)')}
            </Link>
          )}
          {changeClass}
        </div>
      </>,
    );
  }

  if (state.kind === 'level-empty') {
    return plain(
      <>
        <p className="bd-small bd-mute">{L('Ta classe', 'Klas ou')} : {levelLabel(state.level)}</p>
        <h2 id="jh-next-title" className="bd-home-resume-block__title">
          {L(`Les cours de ${levelLabel(state.level)} ne sont pas encore publiés`, `Kou ${levelLabel(state.level)} yo poko pibliye`)}
        </h2>
        <p className="bd-home-resume-block__sub">
          {L('Les autres classes du Nouveau Secondaire sont disponibles. Choisis toi-même si l’une d’elles te sert.',
            'Lòt klas Nouvo Segondè yo disponib. Chwazi tèt ou si youn ladan yo ka ede w.')}
        </p>
        {staleNote}
        <div className="bd-home-actions">
          <Link to="/courses" className="bd-btn bd-btn--primary" onClick={() => select('browse', { reason: 'level_empty' })}>
            {L('Parcourir les cours', 'Gade tout kou yo')}
          </Link>
          {changeClass}
        </div>
      </>,
    );
  }

  // caught-up
  const due = typeof dueCount === 'number' ? dueCount : 0;
  return plain(
    <>
      {state.level && <p className="bd-small bd-mute">{L('Ta classe', 'Klas ou')} : {levelLabel(state.level)}</p>}
      <h2 id="jh-next-title" className="bd-home-resume-block__title">
        {L('Toutes les leçons de ta classe sont terminées', 'Tout leson klas ou yo fini')}
      </h2>
      <p className="bd-home-resume-block__sub">
        {L('Terminer une vidéo n’est pas encore la maîtriser : les tests de chapitre le confirment.',
          'Fini yon videyo poko vle di ou metrize l : tès chapit yo konfime sa.')}
      </p>
      {staleNote}
      <div className="bd-home-actions">
        {due > 0 ? (
          <Link to="/revision" className="bd-btn bd-btn--primary" onClick={() => select('review', { due, reason: 'caught_up' })}>
            {L(`Revoir ${due} question${due > 1 ? 's' : ''}`, `Revize ${due} kesyon`)}
          </Link>
        ) : (
          <Link to="/quizzes" className="bd-btn bd-btn--primary" onClick={() => select('practice', { reason: 'caught_up' })}>
            {L('S’entraîner', 'Pratike')}
          </Link>
        )}
        <Link to="/courses" className="bd-link" onClick={() => select('browse')}>
          {L('Parcourir les cours', 'Gade tout kou yo')}
        </Link>
      </div>
    </>,
  );
}
