import React, { useMemo, useState } from 'react';
import { Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from '../components/icons';
import SchoolBuilding from '../components/arena/SchoolBuilding';
import useStore from '../contexts/store';
import { warmAuth } from '../services/authService';
import { courseCover, courseCoverStyle } from '../utils/courseCovers';
import { normalizeExamCatalog } from '../utils/examCatalog';
import { buildExamIndex, isListedExam } from '../utils/examUtils';
import { resolveExamCountdown } from '../components/ExamCountdown';
import { useT, useCatalogSummary, type TFn } from './home/content';
import '../styles/bd-home.css';

/** Registered students, counted hourly by api/cron-public-stats into
 *  siteStats/public.students_total. Firestore loads only when this runs. */
function useStudentsTotal(): number {
  const { data } = useQuery({
    queryKey: ['home', 'studentsTotal'],
    staleTime: 30 * 60 * 1000,
    queryFn: async () => {
      const [{ doc, getDoc }, { db }] = await Promise.all([import('firebase/firestore'), import('../services/firebase')]);
      const snap = await getDoc(doc(db, 'siteStats', 'public'));
      const n = Number(snap.exists() ? snap.data().students_total : 0);
      return Number.isFinite(n) && n > 0 ? n : 0;
    },
  });
  return data || 0;
}

/**
 * Marketing landing page, "Boards" redesign (Ted, 2026-12-27).
 *
 * The teaching is the picture: one real lesson board, large, with a player
 * bar that plays the lesson in place. Then the facts (all live), the three
 * ways in (Apprendre, S'entraîner, Examens) as one sheet of rows, the subject
 * boards, and the Arène's night band. One solid button on the page.
 *
 * Every figure comes from the catalogue snapshot (/catalog.json), the exam
 * index (/exam_catalog_index.json) or siteStats; a figure that has not loaded
 * is simply not shown. The page never loaded the school ranking, so the
 * Arène band links to it rather than adding a Firestore read here.
 */

// fr-FR groups with U+202F, which the display font lacks: use a no-break space.
const nf = (n: number) => new Intl.NumberFormat('fr-FR').format(n).replace(/\u202f/g, '\u00a0');

/** The lesson the hero board shows: the curated cover of Mathématiques NS I. */
const HERO_COURSE = 'math-ns1';

const ytId = (url?: string | null) => {
  const m = /(?:embed\/|v=|youtu\.be\/|\/vi\/)([\w-]{11})/.exec(String(url || ''));
  return m ? m[1] : null;
};

type RawLesson = { lessonId?: string; title?: string; video_url?: string };
type RawUnit = { title?: string; lessons?: RawLesson[] };
type RawCourse = { id?: string; units?: RawUnit[] };
type HeroLesson = { id: string; title: string; unitNo: number; videoId: string };

function useRawCatalog() {
  // Same key and loader as useCatalogSummary, so the page makes one request.
  return useQuery({
    queryKey: ['homeCatalog'],
    queryFn: async () => {
      const res = await fetch('/catalog.json');
      if (!res.ok) throw new Error(`catalog ${res.status}`);
      return res.json();
    },
    staleTime: 60 * 60 * 1000,
    gcTime: 24 * 60 * 60 * 1000,
    retry: 1,
  });
}

/** The lesson behind the hero cover, found by its video id in the catalogue. */
function useHeroLesson(): { cover: string | null; lesson: HeroLesson | null } {
  const { data } = useRawCatalog();
  return useMemo(() => {
    const cover = courseCover(HERO_COURSE);
    const coverId = ytId(cover);
    const course = ((data as { courses?: RawCourse[] })?.courses || []).find((c) => c?.id === HERO_COURSE);
    if (!course || !coverId) return { cover, lesson: null };
    const units = course.units || [];
    for (let u = 0; u < units.length; u += 1) {
      for (const l of units[u]?.lessons || []) {
        if (ytId(l?.video_url) === coverId && l?.lessonId) {
          return { cover, lesson: { id: l.lessonId, title: String(l.title || ''), unitNo: u + 1, videoId: coverId } };
        }
      }
    }
    return { cover, lesson: null };
  }, [data]);
}

function useNewestPaper() {
  const q = useQuery({
    queryKey: ['exam-catalog-index'],
    queryFn: async () => {
      const res = await fetch('/exam_catalog_index.json');
      if (!res.ok) throw new Error('catalog index unavailable');
      return normalizeExamCatalog(await res.json());
    },
    staleTime: Infinity,
  });
  return useMemo(() => {
    if (!q.data) return { paper: null as any, papers: 0, questions: 0 };
    // The marketing counts: every visible paper of the index, and the sum of
    // their questions — computed at runtime, never written into the page.
    const visible = (q.data as any[]).filter((e) => e && !e.hidden);
    const questions = visible.reduce((n, e) => n + (Number(e._questionCount) || 0), 0);
    const all = buildExamIndex(q.data).exams.filter(isListedExam);
    const bac = all.filter((e: any) => e.level === 'baccalaureat');
    const sorted = [...bac].sort((a: any, b: any) => (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0));
    const paper = sorted.find((e: any) => e._subject === 'Mathématiques') || sorted[0] || null;
    return { paper, papers: visible.length, questions };
  }, [q.data]);
}

/** The one large lesson board. Pressing it (or its player bar) plays the
 *  lesson in place, in the same privacy-enhanced player the lesson page uses. */
function Stage({ t }: { t: TFn }) {
  const { cover, lesson } = useHeroLesson();
  const [playing, setPlaying] = useState(false);
  const label = lesson ? t(`Regarder la leçon : ${lesson.title}`, `Gade leson an : ${lesson.title}`) : t('Regarder la leçon', 'Gade leson an');
  const play = () => { if (lesson) setPlaying(true); };

  return (
    <div className="bd-home-stage">
      {playing && lesson ? (
        <div className="bd-board">
          <iframe
            src={`https://www.youtube-nocookie.com/embed/${lesson.videoId}?autoplay=1&rel=0&modestbranding=1`}
            title={lesson.title}
            allow="autoplay; encrypted-media; picture-in-picture"
            allowFullScreen
          />
        </div>
      ) : (
        <button type="button" className="bd-board" onClick={play} aria-label={label}>
          {cover && <img src={cover} alt="" style={courseCoverStyle(HERO_COURSE)} />}
          <span className="bd-board__play" aria-hidden="true" />
        </button>
      )}
      {!playing && (
        <button type="button" className="bd-player" onClick={play} tabIndex={-1} aria-hidden="true">
          <span className="bd-player__glyph" />
          <span>{t('Regarder l’extrait', 'Gade ekstrè a')}</span>
          <span className="bd-player__track"><i style={{ width: 0 }} /></span>
        </button>
      )}
      <div className="bd-caption">
        {lesson ? (
          <Link to={`/courses/${HERO_COURSE}?lesson=${encodeURIComponent(lesson.id)}`}>
            <b>{lesson.title}</b>{' '}
            <span className="bd-mute">{t(`Mathématiques NS I, chapitre ${lesson.unitNo}`, `Matematik NS I, chapit ${lesson.unitNo}`)}</span>
          </Link>
        ) : <span className="bd-mute">{t('Mathématiques NS I', 'Matematik NS I')}</span>}
        <span className="bd-tiny">{t('Extrait', 'Ekstrè')}</span>
      </div>
    </div>
  );
}

export default function Home() {
  const t = useT();
  const grade = useStore((s) => s.grade);
  const lastActivity = useStore((s) => s.lastActivity);
  const setActiveTab = useStore((s) => s.setActiveTab);
  const setShowAuthModal = useStore((s) => s.setShowAuthModal);
  const { summary } = useCatalogSummary(t);
  const { paper, papers, questions } = useNewestPaper();
  const examCount = papers;
  const lessons = summary?.lessons || 0;
  const students = useStudentsTotal();
  const countdown = resolveExamCountdown(grade);

  const signup = () => { setActiveTab('signup'); setShowAuthModal(true); };

  // Mathématiques leads (the hero's subject), then the catalogue's order.
  const SUBJECT_SHELF = ['MATH', 'ECON', 'PHYS', 'CHEM'];
  const subjects = (summary?.subjects || []).filter((s) => !s.comingSoon)
    .sort((a, b) => SUBJECT_SHELF.indexOf(a.code) - SUBJECT_SHELF.indexOf(b.code)).slice(0, 4).map((s) => {
    const open = s.levels.filter((l) => !l.comingSoon);
    // Économie shows its NS II board: the NS I one already illustrates « Apprendre » above.
    const board = (s.code === 'ECON' && open[1]) ? open[1].id : open[0]?.id;
    const range = open.length > 1
      ? t(`${open[0].label} à ${open[open.length - 1].label}`, `${open[0].label} rive ${open[open.length - 1].label}`)
      : open[0]?.label || '';
    return { ...s, courseId: board, range };
  });

  const learnCover = courseCover('econ-ns1');

  return (
    <div className="bd-home">
      <div className="bd-wrap">
        {/* A visitor who watched a lesson without an account can go back to it. */}
        {lastActivity?.path && lastActivity?.title && (
          <div className="bd-home-resume bd-fill bd-fill--tight">
            <span className="bd-small"><span className="bd-mute">{t('Reprendre :', 'Kontinye :')}</span> <b>{lastActivity.title}</b></span>
            <Link to={lastActivity.path} className="bd-link bd-link--sm">{t('Reprendre', 'Kontinye')}</Link>
          </div>
        )}

        <section className="bd-home-hero" aria-labelledby="bd-home-title">
          <div>
            <h1 id="bd-home-title" className="bd-h1 bd-h1--xl">
              {t('Le programme du Bac, expliqué au tableau.', 'Pwogram Bak la, esplike sou tablo a.')}
            </h1>
            <p className="bd-lead">
              {t(
                'Des professeurs haïtiens filment chaque leçon du NS I au NS IV, en français et en kreyòl. Tu regardes, tu t’exerces, puis tu passes les vrais sujets du Bac.',
                'Pwofesè ayisyen filme chak leson depi NS I rive NS IV, an franse ak an kreyòl. Ou gade, ou pratike, epi ou pase vrè sijè Bak yo.',
              )}
            </p>
            <div className="bd-home-cta">
              <button
                type="button"
                className="bd-btn bd-btn--primary bd-btn--lg"
                onClick={signup}
                onMouseEnter={warmAuth}
                onFocus={warmAuth}
                onTouchStart={warmAuth}
              >
                {t('Commencer gratuitement', 'Kòmanse gratis')}
              </button>
              <Link to="/courses" className="bd-link">{t('Voir les cours', 'Gade kou yo')}</Link>
            </div>
            {countdown && (
              <p className="bd-home-fine">
                <Link to={`/exams/${countdown.level}`} className="bd-link bd-link--sm">
                  {countdown.phase === 'upcoming'
                    ? t(`${countdown.session.label} dans ${countdown.days} jours`, `${countdown.session.labelHt} nan ${countdown.days} jou`)
                    : countdown.phase === 'tomorrow'
                      ? t(`${countdown.session.label}, c’est demain`, `${countdown.session.labelHt}, se demen`)
                      : t(`${countdown.session.label}, c’est aujourd’hui`, `${countdown.session.labelHt}, se jodi a`)}
                </Link>
                {!countdown.session.confirmed && <span> · {t('date indicative', 'dat endikatif')}</span>}
              </p>
            )}

            {/* The content in numbers (Ted, for the January promotion): all
                counted from the catalogue and the exam index at runtime. A
                figure still loading is a quiet skeleton, never a 0. */}
            <div className="bd-stats bd-home-facts">
              {[
                { key: 'lessons', n: lessons, label: t('leçons filmées', 'leson filme') },
                { key: 'papers', n: papers, label: t('sujets d’examen', 'sijè egzamen') },
                { key: 'questions', n: questions, label: t('questions corrigées', 'kesyon korije') },
                { key: 'students', n: students, label: t('élèves inscrits', 'elèv enskri') },
              ].map((f) => (
                <div key={f.key} className="bd-stat">
                  <div className="bd-stat__value">
                    {f.n > 0 ? nf(f.n) : <span className="bd-skel bd-home-factskel" aria-hidden="true" />}
                  </div>
                  <div className="bd-stat__label">{f.label}</div>
                </div>
              ))}
            </div>
          </div>
          <Stage t={t} />
        </section>

        <section className="bd-sec bd-sec--lg" aria-labelledby="bd-home-ways">
          <div className="bd-sech"><h2 id="bd-home-ways" className="bd-h2 bd-h2--lg">{t('Trois façons d’avancer', 'Twa fason pou avanse')}</h2></div>
          <div className="bd-sheet">
            <Link to="/courses" className="bd-home-way">
              <span className="bd-home-way__thumb bd-board" aria-hidden="true">
                {learnCover && <img src={learnCover} alt="" loading="lazy" style={courseCoverStyle('econ-ns1')} />}
              </span>
              <span className="bd-home-way__main">
                <span className="bd-home-way__title">{t('Apprendre', 'Aprann')}</span>
                <span className="bd-home-way__text">{t('Chaque leçon du programme en vidéo, chapitre par chapitre, avec un quiz à la fin.', 'Chak leson nan pwogram nan an videyo, chapit pa chapit, ak yon quiz nan fen.')}</span>
              </span>
              <span className="bd-home-way__count">{lessons > 0 ? t(`${nf(lessons)} leçons`, `${nf(lessons)} leson`) : ''}</span>
              <ChevronRight size={20} aria-hidden="true" />
            </Link>
            <Link to="/practice" className="bd-home-way">
              <span className="bd-home-way__thumb bd-home-quiz" aria-hidden="true">
                <span>{t('Calculer : 3 + 4 × 2', 'Kalkile : 3 + 4 × 2')}</span>
                <span className="bd-home-quiz__opts"><span>A 10</span><span className="is-on">B 11</span><span>C 14</span><span>D 24</span></span>
              </span>
              <span className="bd-home-way__main">
                <span className="bd-home-way__title">{t('S’entraîner', 'Pratike')}</span>
                <span className="bd-home-way__text">{t('Des questions par chapitre, corrigées tout de suite. Tes erreurs reviennent jusqu’à ce que tu les maîtrises.', 'Kesyon pa chapit, korije touswit. Erè ou yo tounen jiskaske ou metrize yo.')}</span>
              </span>
              <span className="bd-home-way__count">{t('chaque chapitre', 'chak chapit')}</span>
              <ChevronRight size={20} aria-hidden="true" />
            </Link>
            <Link to="/exams" className="bd-home-way">
              <span className="bd-home-way__thumb bd-paper" aria-hidden="true">
                {t('République d’Haïti, MENFP', 'Repiblik d Ayiti, MENFP')}
                <b>{paper?._subject || t('Mathématiques', 'Matematik')}</b>
                {paper?.year
                  ? t(`Examens de fin d’études secondaires, ${paper.year}.`, `Egzamen fen etid segondè, ${paper.year}.`)
                  : t('Examens de fin d’études secondaires.', 'Egzamen fen etid segondè.')}
              </span>
              <span className="bd-home-way__main">
                <span className="bd-home-way__title">{t('Examens', 'Egzamen')}</span>
                <span className="bd-home-way__text">{t('Les vrais sujets du Bac, de la 9e AF et des concours, en conditions réelles et corrigés question par question.', 'Vrè sijè Bak yo, 9yèm AF ak konkou yo, nan vrè kondisyon epi korije kesyon pa kesyon.')}</span>
              </span>
              <span className="bd-home-way__count">{examCount > 0 ? t(`${nf(examCount)} sujets, ${nf(questions)} questions`, `${nf(examCount)} sijè, ${nf(questions)} kesyon`) : ''}</span>
              <ChevronRight size={20} aria-hidden="true" />
            </Link>
          </div>
        </section>

        {subjects.length > 0 && (
          <section className="bd-sec bd-sec--lg" aria-labelledby="bd-home-subjects">
            <div className="bd-sech">
              <h2 id="bd-home-subjects" className="bd-h2 bd-h2--lg">{t('Les matières', 'Matyè yo')}</h2>
              <Link to="/courses" className="bd-link bd-link--sm">{t('Tous les cours', 'Tout kou yo')}</Link>
            </div>
            <div className="bd-home-grid">
              {subjects.map((s) => {
                const src = courseCover(s.courseId);
                return (
                  <Link key={s.code} to={`/courses?matiere=${s.code}`} className="bd-tile">
                    <span className="bd-board" aria-hidden="true">
                      {src && <img src={src} alt="" loading="lazy" style={courseCoverStyle(s.courseId)} />}
                    </span>
                    <span className="bd-tile__meta bd-home-block">
                      <span className="bd-tile__title bd-home-block">{s.name}</span>
                      <span className="bd-tiny">{t(`${nf(s.lessons)} leçons, ${s.range}`, `${nf(s.lessons)} leson, ${s.range}`)}</span>
                    </span>
                  </Link>
                );
              })}
            </div>
          </section>
        )}
      </div>

      <section className="bd-night bd-home-night" aria-labelledby="bd-home-arena">
        <div className="bd-wrap bd-home-night__in">
          <div>
            <div className="bd-home-night__over">{t('L’Arène', 'Arèn nan')}</div>
            <h2 id="bd-home-arena" className="bd-h2">{t('Chaque bonne réponse fait monter ton école.', 'Chak bon repons fè lekòl ou monte.')}</h2>
            <p>{t('Des parties de 10 questions, seul ou contre un ami. Tes points s’ajoutent à ceux de ton école dans le classement.', 'Pati 10 kesyon, pou kont ou oswa kont yon zanmi. Pwen ou yo ajoute sou pa lekòl ou nan klasman an.')}</p>
            <div className="bd-home-actions">
              <Link to="/arena" className="bd-btn bd-home-night__btn">{t('Jouer une partie', 'Jwe yon pati')}</Link>
              <Link to="/classement#ecoles" className="bd-link bd-home-night__link">{t('Voir le classement des écoles', 'Gade klasman lekòl yo')}</Link>
            </div>
          </div>
          <div className="bd-home-night__city" aria-hidden="true">
            {['Lycée', 'Collège', 'Institution', 'École', 'Lycée National', 'Collège Saint'].map((n, i) => (
              <SchoolBuilding key={n} name={n} floors={[3, 5, 7, 4, 6, 3][i]} night cell={5} />
            ))}
          </div>
        </div>
      </section>
    </div>
  );
}
