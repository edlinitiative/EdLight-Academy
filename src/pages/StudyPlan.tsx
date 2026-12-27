/**
 * StudyPlan Page
 * ──────────────
 * Full-screen study plan UI with:
 *   • Generation ON REQUEST only — never to populate the screen (see the
 *     "NO AUTO-GENERATION" note below)
 *   • Today's tasks list with SRS due dates
 *   • Subject mastery radar / bar chart
 *   • Upcoming week preview
 *   • Plan tips from AI
 *   • Progress overview (mastered / total)
 */

import React, { useMemo, useState, useEffect, useCallback } from 'react';
import { useNavigate, Link } from 'react-router-dom';
import { useQuery } from '@tanstack/react-query';
import { ChevronRight } from '../components/icons';
import useStore from '../contexts/store';
import { useStudyPlan, useExamResultsForPlan } from '../hooks/useStudyPlan';
import { useAppData } from '../hooks/useData';
import { useStreak } from '../hooks/useStreak';
import { TRACK_COEFFICIENTS, TRACK_BY_CODE, TRACK_LEVEL } from '../config/trackConfig';
import { currentPlanSeason } from '../config/examSchedule';
import { normalizeExamCatalog } from '../utils/examCatalog';
import { buildPlanIcs, taskTitle } from '../utils/planIcs';
import { normalizeSubject, displayStoredExamTitle } from '../utils/examUtils';
import {
  selectExamsForPlan,
  planTaskRoute,
  planTaskWebPath,
  planTaskLabels,
  planTaskKey,
  isTaskOverdue,
  cleanPlanTitle,
} from '../../shared/studyPlanTasks';
import { findCourse } from '../components/journey/practice/practiceScope';
import { auth, authedFetch } from '../services/firebase';
import '../styles/bd-practice.css';

// ─── Local exam catalog hook (same pattern as ExamBrowser) ──────────────────

function useExamCatalog() {
  // Study-plan generation only needs per-exam metadata (subject, difficulty,
  // exam_id, points). That all lives in the slim 277 KB index, so we load it
  // instead of the full 27 MB catalog. Same queryKey as ExamBrowser -> shared cache.
  return useQuery({
    queryKey: ['exam-catalog-index'],
    queryFn: async () => {
      const res = await fetch('/exam_catalog_index.json');
      if (!res.ok) throw new Error('Failed to load exam catalog');
      const data = await res.json();
      return normalizeExamCatalog(data);
    },
    staleTime: Infinity,
  });
}

// ─── Helpers ────────────────────────────────────────────────────────────────

function formatDate(ms, isCreole) {
  if (!ms) return '';
  const d = new Date(ms);
  if (isCreole) {
    const months = ['jan','fev','mas','avr','me','jen','jiy','out','sep','okt','nov','des'];
    return `${d.getDate()} ${months[d.getMonth()]}`;
  }
  return d.toLocaleDateString('fr-FR', { day: 'numeric', month: 'short' });
}

function difficultyLabel(d, isCreole) {
  if (isCreole) {
    const labels = { 1: 'Trè fasil', 2: 'Fasil', 3: 'Mwayen', 4: 'Difisil', 5: 'Trè difisil' };
    return labels[d] || 'Mwayen';
  }
  const labels = { 1: 'Très facile', 2: 'Facile', 3: 'Moyen', 4: 'Difficile', 5: 'Très difficile' };
  return labels[d] || 'Moyen';
}


// ═══════════════════════════════════════════════════════════════════════════════

export default function StudyPlan() {
  const navigate = useNavigate();
  const { track, isAuthenticated, language } = useStore();
  const setTrack = useStore((s) => s.setTrack);
  const isCreole = language === 'ht';
  const prefacSeason = currentPlanSeason() === 'prefac';

  const {
    plan,
    isLoading: planLoading,
    hasPlan,
    todayTasks,
    upcomingTasks,
    mastery,
    totalTasks,
    masteredCount,
    progressPct,
    generatePlan,
    isGenerating,
    deletePlan,
  } = useStudyPlan();

  const { data: allExams, isPending: examsLoading } = useExamCatalog();
  const { data: existingResults = {}, isPending: resultsLoading } = useExamResultsForPlan();
  const { data: appData, isLoading: appDataLoading } = useAppData();
  const { recordActivity: recordStreakActivity, streak } = useStreak();

  const quizBankIndex = appData?.quizBank || null;
  const courses = useMemo(() => appData?.courses || [], [appData]);

  // Course pages are keyed by course.id; older video tasks stored the code.
  const resolveCourseId = useCallback(
    (codeOrId: string) => findCourse(courses, codeOrId)?.id as string | undefined,
    [courses],
  );
  // Each task opens ITSELF (the exam's overview, the chapter, the lesson);
  // a task without the id it needs is not a link at all.
  const openTask = useCallback(
    (task) => {
      const path = planTaskWebPath(planTaskRoute(task, { resolveCourseId }));
      if (path) navigate(path);
      else if (task?.type === 'video' && task.videoUrl) window.open(task.videoUrl, '_blank', 'noopener');
    },
    [navigate, resolveCourseId],
  );
  // Same-titled papers ("SVT · 2021" three times) get a topic or "Sujet n".
  const taskLabels = useMemo(
    () => planTaskLabels(plan?.tasks || [], (tk) => taskBaseTitle(tk, isCreole), {
      subjectWord: isCreole ? 'Sijè' : 'Sujet',
    }),
    [plan, isCreole],
  );
  const labelOf = (task) => taskLabels.get(planTaskKey(task)) || taskBaseTitle(task, isCreole);

  const [generating, setGenerating] = useState(false);
  const [genError, setGenError] = useState('');
  const [showConfirmDelete, setShowConfirmDelete] = useState(false);
  const [activeTab, setActiveTab] = useState('today');
  const [showAllTasks, setShowAllTasks] = useState(false);
  const [showAllMastery, setShowAllMastery] = useState(false);

  const trackInfo = TRACK_BY_CODE[track] || null;
  const coefficients = useMemo(() => TRACK_COEFFICIENTS[track] || {}, [track]);

  // ── Filter exams for the user's track ─────────────────────────────
  // Bac séries draw from Terminale papers; Préfac from université concours.
  const trackExams = useMemo(() => {
    if (!allExams || !track) return [];
    const wantLevel = TRACK_LEVEL[track] || 'baccalaureat';
    const matchesLevel = (lvl) => {
      const l = String(lvl || '').toLowerCase();
      return wantLevel === 'universite'
        ? l.includes('univers')
        : l.includes('bac') || l.includes('terminale');
    };
    return allExams.filter((e) => {
      const subj = normalizeSubject(e.subject);
      return matchesLevel(e.level) && coefficients[subj] !== undefined;
    });
  }, [allExams, track, coefficients]);

  /*
   * NO AUTO-GENERATION.
   *
   * This page used to build a plan the moment a student with a track first
   * opened it — an AI call and a written Firestore document, unasked, so the
   * screen would not look empty. §6.1/§6.4 draw a line there: a plan the
   * student made and a recommendation the product made are different things,
   * and a plan is only the first if the student asked for it. §3 says the
   * same from the other side — do not manufacture content to populate a
   * screen.
   *
   * The empty state below already explains what a plan is and offers the
   * button, which is the §8 contract for Empty. Nothing else changes: the
   * same `handleGenerate` runs, with the same inputs and the same writes.
   */

  // Record streak when viewing the study plan (user is actively studying)
  useEffect(() => {
    if (isAuthenticated && hasPlan) {
      recordStreakActivity();
    }
  }, [isAuthenticated, hasPlan, recordStreakActivity]);

  // ── Generate plan handler ─────────────────────────────────────────
  const handleGenerate = useCallback(async () => {
    if (!track || !trackExams.length) return;
    setGenerating(true);
    setGenError('');

    try {
      // Try AI-assisted plan generation
      let aiPlan = null;
      try {
        if (auth.currentUser) {
          const resp = await authedFetch('/api/generate-plan', {
              track,
              subjects: Object.keys(coefficients),
              performance: buildPerformanceSummary(existingResults, allExams),
              examCount: Math.min(trackExams.length, 40),
              preferences: { dailyMinutes: 90, weeks: 8 },
            });
          if (resp.ok) {
            const data = await resp.json();
            aiPlan = data.plan;
          }
        }
      } catch {
        // AI generation failed — proceed with local-only plan
        console.warn('AI plan generation unavailable, using local algorithm');
      }

      // Select a manageable subset of exams (up to 40), prioritising
      // high-coefficient subjects and varying difficulties
      const selected = selectExamsForPlan(trackExams, coefficients, 40, track);

      await generatePlan({
        exams: selected,
        coefficients,
        existingResults,
        aiPlan,
        quizBankIndex,
        courses,
      });
    } catch (err) {
      console.error('Plan generation failed:', err);
      // Plain language, both languages, and a safe recovery (§8): nothing was
      // written, so pressing the button again is the whole fix.
      setGenError(
        isCreole
          ? 'Nou pa rive kreye plan an. Pa gen anyen ki anrejistre. Eseye ankò.'
          : 'Nous n’avons pas pu créer le plan. Rien n’a été enregistré. Réessayez.',
      );
    } finally {
      setGenerating(false);
    }
  }, [track, trackExams, coefficients, existingResults, allExams, generatePlan, quizBankIndex, courses, isCreole]);

  // ── ICS calendar download ─────────────────────────────────────────
  // Tasks are dated via the SRS field `nextReviewMs` (studyPlanService).
  const hasDatedTasks = !!plan?.tasks?.some((t) => t.nextReviewMs);

  const handleDownloadIcs = useCallback(() => {
    if (!plan) return;
    const ics = buildPlanIcs(plan as Parameters<typeof buildPlanIcs>[0]);
    const blob = new Blob([ics], { type: 'text/calendar;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = 'plan-etude-edlight.ics';
    document.body.appendChild(a);
    a.click();
    document.body.removeChild(a);
    URL.revokeObjectURL(url);
  }, [plan]);

  // ── Not authenticated ─────────────────────────────────────────────
  // §8: explain WHY, and preserve the destination. Sign-in happens in a modal
  // on this route, so a student who signs in is already on their plan.
  const pageTitle = isCreole ? 'Plan etid' : 'Plan d’étude';
  const emptyShell = (title: string, body: React.ReactNode) => (
    <div className="bd-wrap bd-page">
      <p className="bd-crumb">{pageTitle}</p>
      <div className="bd-practice-empty" style={{ marginTop: 8 }}>
        <h1 className="bd-h1" style={{ marginBottom: 12 }}>{title}</h1>
        {body}
      </div>
    </div>
  );

  if (!isAuthenticated) {
    return emptyShell(
      isCreole ? 'Konekte pou wè plan ou' : 'Connecte-toi pour voir ton plan',
      <>
        <p>
          {isCreole
            ? 'Yon plan etid se yon lis travay ki anrejistre nan kont ou, pou li rete menm sou telefòn ou ak sou òdinatè a. Se poutèt sa ou bezwen yon kont.'
            : 'Un plan d’étude est une liste de tâches enregistrée sur ton compte, pour qu’elle soit la même sur ton téléphone et sur l’ordinateur. C’est pourquoi il faut un compte.'}
        </p>
        <div className="bd-practice-acts">
          <button type="button" className="bd-btn bd-btn--primary" onClick={() => useStore.getState().toggleAuthModal()}>
            {isCreole ? 'Konekte' : 'Se connecter'}
          </button>
          <Link className="bd-link" to="/practice">
            {isCreole ? 'Pratike san kont' : 'S’entraîner sans compte'}
          </Link>
        </div>
      </>,
    );
  }

  // ── No track selected ────────────────────────────────────────────
  // Offer both paths; in préfac season the concours plan leads.
  if (!track) {
    const prefacLabel = isCreole ? 'Preparasyon konkou (Prefak)' : 'Préparer les concours (Préfac)';
    const bacLabel = isCreole ? 'Chwazi filyè Bak' : 'Choisir ma filière du Bac';
    return emptyShell(
      isCreole ? 'Kreye plan etid ou' : 'Crée ton plan d’étude',
      <>
        <p>
          {prefacSeason
            ? (isCreole
                ? 'Bak la fini. Konsantre sou konkou admisyon inivèsite yo. Ou ka toujou chwazi yon filyè Bak.'
                : 'Le Bac est passé : prépare les concours d’admission à l’université. Tu peux aussi choisir une filière du Bac.')
            : (isCreole
                ? 'Chwazi filyè Bak ou, oswa prepare konkou admisyon yo.'
                : 'Choisis ta filière du Bac, ou prépare les concours d’admission.')}
        </p>
        <div className="bd-practice-acts">
          {prefacSeason ? (
            <>
              <button type="button" className="bd-btn bd-btn--primary" onClick={() => setTrack('PREFAC')}>{prefacLabel}</button>
              <button type="button" className="bd-link" onClick={() => navigate('/exams/terminale')}>{bacLabel}</button>
            </>
          ) : (
            <>
              <button type="button" className="bd-btn bd-btn--primary" onClick={() => navigate('/exams/terminale')}>{bacLabel}</button>
              <button type="button" className="bd-link" onClick={() => setTrack('PREFAC')}>{prefacLabel}</button>
            </>
          )}
        </div>
      </>,
    );
  }

  // ── Loading states ────────────────────────────────────────────────
  if (planLoading || examsLoading || resultsLoading || appDataLoading) {
    return (
      <div className="bd-wrap bd-page" aria-busy="true">
        <div className="bd-skel" style={{ width: 260, height: 32 }} />
        <div className="bd-skel" style={{ width: '50%', height: 14, marginTop: 12 }} />
        <div className="bd-cols bd-sec">
          <div>
            <div className="bd-skel" style={{ height: 112 }} />
            <div className="bd-sheet" style={{ marginTop: 32 }}>
              {Array.from({ length: 4 }).map((_, i) => (
                <div key={i} className="bd-row"><div className="bd-skel" style={{ width: '70%', height: 16 }} /></div>
              ))}
            </div>
          </div>
          <div className="bd-skel" style={{ height: 160 }} />
        </div>
      </div>
    );
  }

  // ── Generating state ──────────────────────────────────────────────
  if (generating || isGenerating) {
    return emptyShell(
      isCreole ? 'N ap kreye plan etid ou…' : 'Création de ton plan d’étude…',
      <div className="bd-plan-gen" role="status">
        <span className="bd-plan-gen__dot" aria-hidden="true" />
        <p>{isCreole ? 'Sa ap pran kèk segonn.' : 'Cela prend quelques secondes.'}</p>
      </div>,
    );
  }

  // ── No plan yet ───────────────────────────────────────────────────
  if (!hasPlan) {
    const noExams = trackExams.length === 0;
    return emptyShell(
      isCreole ? 'Pa gen plan etid ankò' : 'Pas encore de plan d’étude',
      <>
        <p>
          {isCreole
            ? 'Yon plan se yon lis travay (egzamen, egzèsis ak videyo) ki soti nan filyè ou ak rezilta egzamen ou yo. Ou menm ki mande l, epi ou ka chanje l oswa efase l nenpòt lè.'
            : 'Un plan est une liste de tâches (examens, exercices et vidéos) construite à partir de ta filière et de tes résultats d’examens. C’est toi qui le demandes, et tu peux le régénérer ou le supprimer à tout moment.'}
        </p>
        {/* Purpose · expected time · timed? · saved? — §6.4. The 90 min is
            `dailyTargetMinutes`, the default the generator writes. */}
        <p className="bd-tiny">
          {isCreole
            ? 'Objektif : anviwon 90 minit pa jou · pa gen kwonomèt · plan an anrejistre nan kont ou'
            : 'Objectif : environ 90 minutes par jour · aucun chronomètre · le plan est enregistré sur ton compte'}
        </p>
        {genError && <p className="bd-practice-err" role="alert">{genError}</p>}
        {noExams && (
          <p className="bd-practice-err" role="status">
            {isCreole
              ? 'Nou pa jwenn egzamen pou filyè sa a pou kounye a, kidonk nou pa ka bati yon plan.'
              : 'Aucun examen n’est disponible pour cette filière pour le moment, donc le plan ne peut pas être construit.'}
          </p>
        )}
        <div className="bd-practice-acts">
          <button type="button" className="bd-btn bd-btn--primary" onClick={handleGenerate} disabled={noExams}>
            {isCreole ? 'Kreye plan mwen' : 'Créer mon plan'}
          </button>
          <Link className="bd-link" to="/practice">
            {isCreole ? 'Pratike san plan' : 'S’entraîner sans plan'}
          </Link>
        </div>
      </>,
    );
  }

  // ═════════════════════════════════════════════════════════════════════
  // Main plan view
  // ═════════════════════════════════════════════════════════════════════

  const heroTask = todayTasks[0] || null;
  const remainingToday = todayTasks.slice(1);

  const TASK_CAP = 6;
  const MASTERY_CAP = 4;

  const tabTasks = activeTab === 'today' ? remainingToday : upcomingTasks;
  const visibleTasks = showAllTasks ? tabTasks : tabTasks.slice(0, TASK_CAP);
  const hasMoreTasks = tabTasks.length > TASK_CAP;

  const masteryEntries = Object.entries(mastery as Record<string, { masteredPct?: number }>)
    .sort((a, b) => (a[1].masteredPct || 0) - (b[1].masteredPct || 0));
  const visibleMastery = showAllMastery ? masteryEntries : masteryEntries.slice(0, MASTERY_CAP);
  const streakDays = streak?.currentStreak || 0;

  return (
    <div className="bd-wrap bd-page">
      <header className="bd-plan-head">
        <div>
          <h1 className="bd-h1">
            {cleanPlanTitle(plan.title) || pageTitle}
            {trackInfo && <span className="bd-plan-head__track">{trackInfo.shortLabel}</span>}
          </h1>
          {/* §6.1/§6.4: a plan the student asked for is not a recommendation,
              and the page says which it is: who made it, from what, and that
              the plan itself is never timed. */}
          <p className="bd-plan-prov">
            {isCreole
              ? `Plan ou mande${plan.created_at_ms ? `, kreye ${formatDate(plan.created_at_ms, true)}` : ''} ak filyè ou${trackInfo ? ` (${trackInfo.shortLabel})` : ''} ak rezilta egzamen ou yo · pa gen kwonomèt sou plan an · anrejistre nan kont ou`
              : `Plan que tu as demandé${plan.created_at_ms ? `, créé le ${formatDate(plan.created_at_ms, false)}` : ''} à partir de ta filière${trackInfo ? ` (${trackInfo.shortLabel})` : ''} et de tes résultats d’examens · le plan n’est pas chronométré · enregistré sur ton compte`}
          </p>
        </div>
        <div className="bd-plan-head__acts">
          {hasDatedTasks && (
            <button type="button" className="bd-link" onClick={handleDownloadIcs}>
              {isCreole ? 'Ajoute nan kalandriye (.ics)' : 'Ajouter au calendrier (.ics)'}
            </button>
          )}
          <button type="button" className="bd-link" onClick={handleGenerate}>
            {isCreole ? 'Rejenere' : 'Régénérer'}
          </button>
          <button type="button" className="bd-link bd-link--danger" onClick={() => setShowConfirmDelete(true)}>
            {isCreole ? 'Efase' : 'Supprimer'}
          </button>
        </div>
      </header>

      <div className="bd-cols bd-sec">
        <div>
          {/* Next task: the one solid action on the page. */}
          {heroTask ? (
            <section className="bd-fill bd-plan-next" aria-labelledby="sp-next">
              <div>
                <p className="bd-plan-next__eyebrow">{isCreole ? 'Pwochen travay' : 'Prochaine tâche'}</p>
                <h2 id="sp-next" className="bd-h2">{labelOf(heroTask)}</h2>
                <p className="bd-plan-next__meta">
                  {[typeLabel(heroTask, isCreole), heroTask.subject, heroTask.aiFocusArea].filter(Boolean).join(' · ')}
                </p>
              </div>
              <button type="button" className="bd-btn bd-btn--primary bd-btn--lg" onClick={() => openTask(heroTask)}>
                {isCreole ? 'Kòmanse' : 'Commencer'}
                <ChevronRight size={17} aria-hidden="true" />
              </button>
            </section>
          ) : (
            <section className="bd-fill bd-plan-next">
              <div>
                <h2 className="bd-h2">{isCreole ? 'Ou ajou' : 'Tu es à jour'}</h2>
                <p className="bd-plan-next__meta">{isCreole ? 'Pa gen anyen pou jodi a.' : 'Rien de prévu aujourd’hui.'}</p>
              </div>
            </section>
          )}

          <div className="bd-tabs bd-plan-tabs" role="group" aria-label={isCreole ? 'Ki travay pou montre' : 'Tâches à afficher'}>
            <button
              type="button"
              aria-pressed={activeTab === 'today'}
              className={`bd-tab${activeTab === 'today' ? ' is-on' : ''}`}
              onClick={() => { setActiveTab('today'); setShowAllTasks(false); }}
            >
              {isCreole ? 'Jodi a' : 'Aujourd’hui'}<span>{todayTasks.length}</span>
            </button>
            <button
              type="button"
              aria-pressed={activeTab === 'week'}
              className={`bd-tab${activeTab === 'week' ? ' is-on' : ''}`}
              onClick={() => { setActiveTab('week'); setShowAllTasks(false); }}
            >
              {isCreole ? 'Semèn nan' : 'Cette semaine'}<span>{upcomingTasks.length}</span>
            </button>
          </div>

          {visibleTasks.length > 0 ? (
            <ul className="bd-practice-chaps">
              {visibleTasks.map((task) => (
                <TaskRow
                  key={task.examId || task.taskId}
                  task={task}
                  isCreole={isCreole}
                  title={labelOf(task)}
                  onNavigate={() => openTask(task)}
                />
              ))}
            </ul>
          ) : (
            <p className="bd-practice-msg">
              {activeTab === 'today'
                ? (isCreole ? 'Pa gen lòt travay jodi a.' : 'Aucune autre tâche aujourd’hui.')
                : (isCreole ? 'Pa gen travay pou semèn kap vini an.' : 'Aucune tâche cette semaine.')}
            </p>
          )}

          {hasMoreTasks && !showAllTasks && (
            <div className="bd-plan-more">
              <button type="button" className="bd-link bd-link--sm" onClick={() => setShowAllTasks(true)}>
                {isCreole ? `Wè ${tabTasks.length - TASK_CAP} anplis` : `Voir ${tabTasks.length - TASK_CAP} de plus`}
              </button>
            </div>
          )}
        </div>

        <aside className="bd-plan-side">
          <div className="bd-stats">
            <div className="bd-stat">
              <div className="bd-stat__label">{isCreole ? 'Metrize' : 'Maîtrisé'}</div>
              <div className="bd-stat__value">{progressPct} %</div>
            </div>
            <div className="bd-stat">
              <div className="bd-stat__label">{isCreole ? 'Travay' : 'Tâches'}</div>
              <div className="bd-stat__value">{masteredCount}/{totalTasks}</div>
            </div>
            <div className="bd-stat">
              <div className="bd-stat__label">{isCreole ? 'Seri' : 'Série'}</div>
              <div className="bd-stat__value">{streakDays} {isCreole ? 'j' : 'j'}</div>
            </div>
          </div>
          <div className="bd-stats">
            <div className="bd-stat">
              <div className="bd-stat__label">{isCreole ? 'Jodi a' : 'Aujourd’hui'}</div>
              <div className="bd-stat__value">{todayTasks.length}</div>
            </div>
            <div className="bd-stat">
              <div className="bd-stat__label">{isCreole ? '7 jou' : '7 jours'}</div>
              <div className="bd-stat__value">{upcomingTasks.length}</div>
            </div>
            <div className="bd-stat">
              <div className="bd-stat__label">{isCreole ? 'Pa jou' : 'Par jour'}</div>
              <div className="bd-stat__value">{plan.dailyTargetMinutes || 90} min</div>
            </div>
          </div>

          {masteryEntries.length > 0 && (
            <section>
              <h2 className="bd-plan-side__h">{isCreole ? 'Metrize pa matyè' : 'Maîtrise par matière'}</h2>
              <div className="bd-plan-mastery">
                {visibleMastery.map(([subject, data]) => (
                  <div key={subject} className="bd-plan-mastery__row">
                    <div className="bd-plan-mastery__head">
                      <span>{subject}{coefficients[subject] ? <span className="bd-tiny"> · coef. {coefficients[subject]}</span> : null}</span>
                      <span>{data.masteredPct || 0} %</span>
                    </div>
                    <div className="bd-bar" aria-hidden="true"><i style={{ width: `${data.masteredPct || 0}%` }} /></div>
                  </div>
                ))}
              </div>
              {masteryEntries.length > MASTERY_CAP && !showAllMastery && (
                <div className="bd-plan-more">
                  <button type="button" className="bd-link bd-link--sm" onClick={() => setShowAllMastery(true)}>
                    {isCreole ? `${masteryEntries.length - MASTERY_CAP} anplis` : `${masteryEntries.length - MASTERY_CAP} de plus`}
                  </button>
                </div>
              )}
            </section>
          )}

          {plan.tips?.length > 0 && (
            <section>
              <h2 className="bd-plan-side__h">{isCreole ? 'Konsèy' : 'Conseils'}</h2>
              <ul className="bd-plan-tips">
                {plan.tips.slice(0, 3).map((tip, i) => (
                  <li key={i}>{tip}</li>
                ))}
              </ul>
            </section>
          )}
        </aside>
      </div>

      {/* Delete confirmation — floating UI, the one place with a shadow. */}
      {showConfirmDelete && (
        <div className="bd-plan-overlay" onClick={() => setShowConfirmDelete(false)}>
          <div className="bd-plan-dialog" role="dialog" aria-modal="true" aria-labelledby="sp-del" onClick={(e) => e.stopPropagation()}>
            <h2 id="sp-del" className="bd-h3">{isCreole ? 'Efase plan sa a ?' : 'Supprimer ce plan ?'}</h2>
            <p>{isCreole ? 'Aksyon sa a pa ka defèt.' : 'Cette action est irréversible.'}</p>
            <div className="bd-plan-dialog__acts">
              <button type="button" className="bd-link" onClick={() => setShowConfirmDelete(false)} autoFocus>
                {isCreole ? 'Anile' : 'Annuler'}
              </button>
              <button type="button" className="bd-btn bd-btn--danger" onClick={async () => { await deletePlan(); setShowConfirmDelete(false); }}>
                {isCreole ? 'Efase' : 'Supprimer'}
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
}

// ─── Sub-components ─────────────────────────────────────────────────────────

/** A task's own name, before same-named tasks are told apart (planTaskLabels). */
function taskBaseTitle(task, isCreole) {
  const type = task?.type || 'exam';
  if (type === 'practice') return task.unitTitle || `${task.subjectCode || task.subject}`;
  if (type === 'video') return task.videoTitle || task.courseTitle || (isCreole ? 'Videyo' : 'Vidéo');
  const fallback = [task.subject, task.year].filter(Boolean).join(' · ') || taskTitle(task);
  // Older plans stored the ministry letterhead; re-derive those.
  return displayStoredExamTitle(task.examTitle, undefined, fallback);
}

const TASK_TYPE_META = {
  exam:     { label: 'Examen',   labelHt: 'Egzamen' },
  practice: { label: 'Exercice', labelHt: 'Egzèsis' },
  video:    { label: 'Vidéo',    labelHt: 'Videyo' },
};

function typeLabel(task, isCreole) {
  const meta = TASK_TYPE_META[task?.type || 'exam'] || TASK_TYPE_META.exam;
  return isCreole ? meta.labelHt : meta.label;
}

function TaskRow({ task, title, isCreole, onNavigate }) {
  /*
   * Late means BEFORE TODAY, not before this instant: several task creators
   * set `nextReviewMs: now`, and a fresh plan must not open with every item
   * already marked late. « À rattraper » names the action, not the failure.
   */
  const overdue = isTaskOverdue(task);
  const lastScore =
    task.history?.length > 0 ? task.history[task.history.length - 1].scorePct : null;
  const taskType = task.type || 'exam';
  const displayTitle = title || taskBaseTitle(task, isCreole);

  const meta: string[] = [task.subject];
  if (taskType === 'practice' && task.questionCount) meta.push(`${task.questionCount} ${isCreole ? 'kesyon' : 'questions'}`);
  if (taskType === 'video' && task.duration) meta.push(`${task.duration} min`);
  if (taskType === 'exam' && task.difficulty) meta.push(difficultyLabel(task.difficulty, isCreole));
  if (task.aiFocusArea) meta.push(task.aiFocusArea);

  return (
    <li
      className="bd-row bd-plan-task"
      onClick={onNavigate}
      onKeyDown={(e) => {
        if (e.key === 'Enter' || e.key === ' ') { e.preventDefault(); onNavigate(); }
      }}
      role="button"
      tabIndex={0}
      aria-label={`${typeLabel(task, isCreole)} · ${displayTitle}`}
    >
      <span className="bd-plan-task__type">{typeLabel(task, isCreole)}</span>
      <div className="bd-row__main">
        <div className="bd-row__title">{displayTitle}</div>
        <div className="bd-plan-task__meta">
          {meta.filter(Boolean).join(' · ')}
          {overdue && <> · <span className="bd-plan-task__late">{isCreole ? 'Pou ratrape' : 'À rattraper'}</span></>}
        </div>
      </div>
      <div className="bd-plan-task__end">
        {lastScore !== null && <span className="bd-plan-task__score">{lastScore} %</span>}
        <span>{formatDate(task.nextReviewMs, isCreole)}</span>
        <ChevronRight size={16} aria-hidden="true" />
      </div>
    </li>
  );
}

/**
 * Build a performance summary from exam results for AI prompt.
 */
function buildPerformanceSummary(results, exams) {
  if (!results || !exams) return {};

  const bySubject: Record<string, { scores: number[]; attempts: number }> = {};
  for (const [examId, result] of Object.entries(results as Record<string, { scorePct?: number }>)) {
    const exam = exams.find((e) => (e.exam_id || e.id) === examId);
    if (!exam) continue;
    const subj = normalizeSubject(exam.subject);
    if (!bySubject[subj]) bySubject[subj] = { scores: [], attempts: 0 };
    bySubject[subj].scores.push(result.scorePct || 0);
    bySubject[subj].attempts += 1;
  }

  const summary = {};
  for (const [subj, data] of Object.entries(bySubject)) {
    const avg = data.scores.reduce((s, v) => s + v, 0) / data.scores.length;
    summary[subj] = { avgScore: Math.round(avg), attempts: data.attempts };
  }
  return summary;
}
