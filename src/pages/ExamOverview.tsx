import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate, useParams } from 'react-router-dom';
import { isOtherAccountDraft } from '../../shared/examDraft';
import { useQuery } from '@tanstack/react-query';
import { ArrowRight, ChevronRight, Eye, PlayCircle, RotateCcw } from '../components/icons';
import useStore from '../contexts/store';
import { useExamAttempts } from '../hooks/useExamAttempts';
import { fetchSingleExam, normalizeExamCatalog, resolveExamFromCatalog } from '../utils/examCatalog';
import { QUESTION_TYPE_META, examDisplayTitle } from '../utils/examUtils';
import { durationLabel } from './examHubParts';
import { TRACK_BY_CODE } from '../config/trackConfig';
import { loadExamAttemptDraft } from '../services/examAttempts';
import { LEVEL_SLUG_LABELS, levelToSlug } from '../utils/examLevels';
import { SkeletonText } from '../components/Skeleton';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';
import InstructionRenderer from '../components/InstructionRenderer';
import '../styles/bd-exams.css';

/**
 * ExamOverview — /exams/:level/:examId
 *
 * The Coursera-style landing page for one exam: what it is, how it's
 * structured, how you did last time, and ONE clear next action. Taking the
 * exam lives on the /take subpage; every historical deep link (Sandra
 * recommendations, study-plan tasks, search) lands here and gains context
 * instead of being dropped into the paper.
 */

const DIFFICULTY_META: Record<number, { fr: string; ht: string; tier: string }> = {
  1: { fr: 'Facile', ht: 'Fasil', tier: 'easy' },
  2: { fr: 'Facile', ht: 'Fasil', tier: 'easy' },
  3: { fr: 'Moyen', ht: 'Mwayen', tier: 'medium' },
  4: { fr: 'Difficile', ht: 'Difisil', tier: 'hard' },
  5: { fr: 'Difficile', ht: 'Difisil', tier: 'hard' },
};

const LANG_LABEL: Record<string, string> = { fr: 'Français', ht: 'Kreyòl', en: 'English', es: 'Español' };

function useExamCatalog() {
  return useQuery({
    queryKey: ['exam-catalog-index'],
    queryFn: async () => {
      const res = await fetch('/exam_catalog_index.json');
      if (!res.ok) throw new Error('catalog index unavailable');
      return normalizeExamCatalog(await res.json());
    },
    staleTime: Infinity,
  });
}

/** Local draft sniff (synchronous mirror written by ExamTake). */
function readLocalDraft(examId: string, uid?: string | null): any | null {
  try {
    const raw = localStorage.getItem(`edlight-exam-draft-${examId}`);
    const d = raw ? JSON.parse(raw) : null;
    // Another account's paper on this shared device is not "yours, en cours".
    return isOtherAccountDraft(d, uid) ? null : d;
  } catch {
    return null;
  }
}

const draftHasProgress = (d: any): boolean =>
  !!d && ((d.answers && Object.keys(d.answers).length > 0) || (d.currentQ ?? 0) > 0);

export default function ExamOverview() {
  const { level: levelParam, examId: examIdParam } = useParams();
  const navigate = useNavigate();
  const language = useStore((s) => s.language);
  const userId = useStore((s) => s.user?.uid);
  const ht = language === 'ht';
  const L = (fr: string, kr: string) => (ht ? kr : fr);

  const { data: catalog, isPending: catalogLoading, isError: catalogError, refetch: refetchCatalog } = useExamCatalog();

  const resolved = useMemo(
    () => (catalog ? resolveExamFromCatalog(catalog, examIdParam) : null),
    [catalog, examIdParam],
  );
  const exam = resolved?.exam || null;
  const examKey = resolved?.examId != null ? String(resolved.examId) : String(examIdParam || '');
  const slug = levelToSlug(levelParam || exam?.level);
  const levelLabel = LEVEL_SLUG_LABELS[slug]?.[ht ? 'ht' : 'fr'] || slug;

  // Full exam file (sections + sample question). Same query key ExamTake
  // uses, so pressing "Commencer" opens instantly.
  const { data: full, isPending: fullLoading } = useQuery({
    queryKey: ['exam', examKey],
    queryFn: () => fetchSingleExam(examKey),
    enabled: !!examKey && !!exam,
    staleTime: 60 * 60 * 1000,
  });

  // Best score (Firestore + sessionStorage, best-of).
  const attempts = useExamAttempts();
  const attempt = attempts[examKey];

  // Resume state: synchronous local mirror first, then the Firestore draft.
  const [draft, setDraft] = useState<any | null>(() => readLocalDraft(examKey, userId));
  useEffect(() => {
    setDraft(readLocalDraft(examKey, userId));
    if (!userId || !examKey) return;
    let alive = true;
    loadExamAttemptDraft(userId, examKey).then((remote: any) => {
      if (!alive || !remote || remote.status === 'submitted') return;
      setDraft((local: any) => {
        const localMs = local?.updated_at_ms ?? 0;
        const remoteMs = remote?.updated_at_ms ?? 0;
        return remoteMs > localMs ? remote : local;
      });
    }).catch(() => {});
    return () => { alive = false; };
  }, [userId, examKey]);

  const resumable = draftHasProgress(draft);
  const answeredCount = draft?.answers ? Object.keys(draft.answers).length : 0;

  // NOT exam._title: the single-exam fetch path ships the raw document, so
  // _title is absent here and the fallback was the ministry letterhead.
  const title = examDisplayTitle(exam, L('Examen', 'Egzamen'));

  const sections = full?.sections || [];
  const sectionRows = sections.map((s: any, i: number) => ({
    title: s.section_title || `Section ${i + 1}`,
    count: (s.questions || []).length,
  }));

  const sample = useMemo(() => {
    for (const s of sections) {
      for (const q of s.questions || []) {
        if (q && q.question) return q;
      }
    }
    return null;
  }, [sections]);

  const goTake = (autostart: boolean) =>
    navigate(`/exams/${slug}/${examKey}/take`, autostart ? { state: { autostart: true } } : undefined);

  const frame = (children: React.ReactNode, docked = false) => (
    <div className={`bd-wrap bd-page bd-exams-ov${docked ? ' bd-exams-ov--docked' : ''}`}>{children}</div>
  );

  // ── Loading / not found ────────────────────────────────────────────────────
  if (catalogLoading) {
    return frame(
      <LoadingState className="bd-exams-skel" label={L('Chargement de l’examen…', 'N ap chaje egzamen an…')}>
        <div className="bd-skel" style={{ width: 200, height: 13 }} />
        <div className="bd-skel" style={{ width: '55%', height: 34, marginTop: 12 }} />
        <div className="bd-skel" style={{ width: 320, height: 44, marginTop: 24 }} />
        <div style={{ marginTop: 40 }}>
          {Array.from({ length: 4 }).map((_, i) => (
            <div key={i} className="bd-exams-skel__line"><span className="bd-skel" /></div>
          ))}
        </div>
      </LoadingState>,
    );
  }

  // A failed catalog fetch is NOT "introuvable" — say which one it is, and
  // offer the matching recovery (§8: plain-language error + safe action).
  if (catalogError) {
    return frame(
      <ErrorState
        page
        headingLevel={1}
        className="bd-exams-state"
        title={L('Catalogue indisponible', 'Katalòg la pa disponib')}
        message={L('Nous n’avons pas pu charger cet examen. Vérifie ta connexion, puis réessaie.', 'Nou pa t ka chaje egzamen an. Tcheke koneksyon ou, epi eseye ankò.')}
        offlineTitle={L('Hors ligne', 'Pa sou entènèt')}
        offlineMessage={L('Cet examen n’est pas encore enregistré sur cet appareil. Reconnecte-toi pour l’ouvrir.', 'Egzamen sa a poko anrejistre sou aparèy sa a. Rekonekte pou louvri l.')}
        onRetry={() => { void refetchCatalog(); }}
        retryLabel={L('Réessayer', 'Eseye ankò')}
        action={{ label: L('Voir les examens', 'Gade egzamen yo'), onClick: () => navigate(`/exams/${slug}`) }}
      />,
    );
  }

  if (!exam) {
    return frame(
      <EmptyState
        page
        headingLevel={1}
        className="bd-exams-state"
        title={L('Examen introuvable', 'Nou pa jwenn egzamen an')}
        message={L('Cet examen n’existe pas ou n’est plus disponible.', 'Egzamen sa a pa egziste oswa li pa disponib ankò.')}
        action={{ label: L('Voir les examens', 'Gade egzamen yo'), onClick: () => navigate(`/exams/${slug}`) }}
      />,
    );
  }

  const subjectName: string = exam._subject || exam.subject || '';
  const diff = DIFFICULTY_META[exam.difficulty as number] || null;
  const duration = exam.duration_minutes || 0;
  const points = exam.total_points || 0;
  const qCount = exam._questionCount || 0;
  const autoGradable = exam._autoGradable || 0;
  const typeEntries = Object.entries(exam._typeCounts || {}).sort((a: any, b: any) => Number(b[1]) - Number(a[1]));
  const tracks = (exam.tracks || []).filter((tr: string) => tr && tr !== 'ALL');
  const topics = (Array.isArray(exam.topics) ? exam.topics : [])
    .filter((tp: unknown): tp is string => typeof tp === 'string' && tp.length > 2 && tp.length < 80)
    // Section headers ("A.- Recopier…") are instructions, not themes.
    .filter((tp: string) => !/^[A-Z0-9]{1,2}\s*[.\-–)]/.test(tp))
    .slice(0, 8);

  const pct = attempt?.percentage ?? null;
  const attemptDate = attempt?.submittedAtMs
    ? new Date(attempt.submittedAtMs).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric' })
    : null;

  const primaryLabel = resumable
    ? L('Reprendre l’examen', 'Kontinye egzamen an')
    : attempt
      ? L('Refaire l’examen', 'Refè egzamen an')
      : L('Commencer l’examen', 'Kòmanse egzamen an');
  const PrimaryIcon = resumable ? PlayCircle : attempt ? RotateCcw : ArrowRight;

  const durationText = duration > 0 ? durationLabel(duration, ht) : '';
  const metaLine = [exam.nickname ? String(title).replace(`${subjectName} · `, '') : '', levelLabel, exam.school || '', exam.nickname ? '' : subjectName, exam.nickname ? '' : exam.year, diff ? (ht ? diff.ht : diff.fr) : '', exam.language && exam.language !== 'fr' ? (LANG_LABEL[exam.language] || String(exam.language).toUpperCase()) : '']
    .filter(Boolean).join(' · ');

  /** "PARTIE A.- Recopier…" → letter A + "Recopier…". */
  const splitSection = (title: string, i: number) => {
    const m = /^\s*(?:partie|part|pati)\s+([A-Z0-9]{1,2})\s*[.\-–:)]*\s*[-–]?\s*(.*)$/i.exec(title || '');
    if (m) return { letter: m[1].toUpperCase(), name: m[2] || title };
    return { letter: String.fromCharCode(65 + (i % 26)), name: title };
  };

  return frame(
    <>
      <div className="bd-cols">
        <div>
          {/* The trail mirrors how the student got here (niveau → matière). */}
          <nav className="bd-crumb" aria-label={L('Fil d’Ariane', 'Chemen')}>
            <Link to="/exams">{L('Examens', 'Egzamen')}</Link>
            {' · '}
            <Link to={`/exams/${slug}`}>{levelLabel}</Link>
            {subjectName && (
              <>
                {' · '}
                <Link to={`/exams/${slug}/matiere/${encodeURIComponent(subjectName)}`}>{subjectName}</Link>
              </>
            )}
          </nav>
          <h1 className="bd-h1" style={{ marginTop: 6 }}>
            {exam.nickname ? `${subjectName ? `${subjectName} ` : ''}« ${String(exam.nickname).trim()} »` : title}
          </h1>
          <p className="bd-lead" style={{ marginTop: 6, fontSize: 16 }}>{metaLine}</p>

          {/* Three facts, numerals first. Only the ones the data has. */}
          <div className="bd-stats">
            <div className="bd-stat">
              <div className="bd-stat__label">{duration > 0 ? L('Durée', 'Dire') : L('Chronomètre', 'Kwonomèt')}</div>
              <div className="bd-stat__value">{durationText || L('Aucun', 'Okenn')}</div>
            </div>
            <div className="bd-stat">
              <div className="bd-stat__label">{L('Questions', 'Kesyon')}</div>
              <div className="bd-stat__value">{qCount || '—'}</div>
            </div>
            <div className="bd-stat">
              <div className="bd-stat__label">{points > 0 ? L('Points', 'Pwen') : L('Parties', 'Pati')}</div>
              <div className="bd-stat__value">{points > 0 ? points : (sectionRows.length || (fullLoading ? '…' : '—'))}</div>
            </div>
          </div>

          <section className="bd-sec" aria-labelledby="bd-ov-struct">
            <div className="bd-sech"><h2 id="bd-ov-struct" className="bd-h2">{L('Structure de l’épreuve', 'Estrikti egzamen an')}</h2></div>
            {fullLoading ? (
              <SkeletonText lines={3} lastWidth="55%" />
            ) : sectionRows.length > 0 ? (
              <ol className="bd-sheet bd-exams-struct" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {sectionRows.map((sec, i) => {
                  const { letter, name } = splitSection(sec.title, i);
                  return (
                    <li key={i} className="bd-row">
                      <span className="bd-exams-struct__letter" aria-hidden>{letter}</span>
                      <span className="bd-row__main bd-row__title">{name}</span>
                      <span className="bd-exams-struct__count">{sec.count} {L(sec.count > 1 ? 'questions' : 'question', 'kesyon')}</span>
                    </li>
                  );
                })}
              </ol>
            ) : (
              <p className="bd-small bd-mute">{L('Structure indisponible.', 'Estrikti pa disponib.')}</p>
            )}
          </section>

          {(topics.length > 0 || typeEntries.length > 0 || tracks.length > 0) && (
            <section className="bd-sec bd-split" style={{ gap: 40 }}>
              {topics.length > 0 && (
                <div>
                  <h2 className="bd-h3">{L('Thèmes abordés', 'Tèm yo abòde')}</h2>
                  <p className="bd-exams-words" style={{ marginTop: 8 }}>{topics.join(' · ')}</p>
                </div>
              )}
              {(typeEntries.length > 0 || tracks.length > 0) && (
                <div>
                  <h2 className="bd-h3">{L('Types de questions', 'Kalite kesyon')}</h2>
                  <p className="bd-exams-words" style={{ marginTop: 8 }}>
                    {typeEntries.map(([type, count]) => {
                      const meta = (QUESTION_TYPE_META as Record<string, any>)[type] || (QUESTION_TYPE_META as any).unknown;
                      return `${meta.label} ${String(count)}`;
                    }).concat(tracks.map((tr: string) => `${L('Filière', 'Filyè')} ${TRACK_BY_CODE[tr]?.shortLabel || tr}`)).join(' · ')}
                  </p>
                </div>
              )}
            </section>
          )}

          {sample && (
            <section className="bd-sec" aria-labelledby="bd-ov-sample">
              <div className="bd-sech"><h2 id="bd-ov-sample" className="bd-h2">{L('Aperçu d’une question', 'Apèsi yon kesyon')}</h2></div>
              <div className="bd-exams-sample">
                <InstructionRenderer text={sample.question} inline={false} />
              </div>
              <p className="bd-small bd-mute" style={{ marginTop: 12 }}>
                {ht ? `Kòmanse egzamen an pou wè tout ${qCount} kesyon yo.` : `Commence l’examen pour voir les ${qCount} questions.`}
              </p>
            </section>
          )}
        </div>

        {/* Action rail: one fill block, the page's one solid button. */}
        <aside className="bd-fill bd-exams-rail">
          {attempt ? (
            <>
              <p className="bd-tiny">{L('Ta dernière correction', 'Dènye koreksyon ou')}{attemptDate ? ` · ${attemptDate}` : ''}</p>
              {pct != null ? (
                <p className="bd-exams-rail__score">{pct}<small>%</small></p>
              ) : (
                <p className="bd-h3" style={{ marginTop: 6 }}>{L('Déjà tenté', 'Deja eseye')}</p>
              )}
              <Link className="bd-link bd-link--sm" to={`/exams/${slug}/${examKey}/results`}>{L('Voir la correction', 'Wè koreksyon an')} <ChevronRight size={16} aria-hidden /></Link>
            </>
          ) : resumable ? (
            <>
              <p className="bd-h3">{L('En cours', 'Ap fèt')}</p>
              <p className="bd-small bd-mute">
                {L(
                  `${answeredCount} réponse${answeredCount > 1 ? 's' : ''} enregistrée${answeredCount > 1 ? 's' : ''}${qCount ? ` sur ${qCount}` : ''}.`,
                  `${answeredCount} repons anrejistre${qCount ? ` sou ${qCount}` : ''}.`,
                )}
              </p>
              {qCount > 0 && (
                <div className="bd-bar" style={{ marginTop: 10 }} aria-hidden="true"><i style={{ width: `${Math.min(100, Math.round((answeredCount / qCount) * 100))}%` }} /></div>
              )}
            </>
          ) : (
            <p className="bd-h3">{L('Prêt à composer ?', 'Pare pou konpoze ?')}</p>
          )}

          <button type="button" className="bd-btn bd-btn--primary bd-btn--block bd-exams-rail__solid" onClick={() => goTake(true)}>
            <PrimaryIcon size={18} aria-hidden />
            {primaryLabel}
          </button>
          {/* Say what the primary button will actually do. */}
          <p className="bd-exams-rail__hint">
            {resumable
              ? L('Tu pourras reprendre où tu en étais ou recommencer.', 'Ou ka kontinye kote ou te ye a oswa rekòmanse.')
              : duration > 0
                ? L(`Chronométré : ${durationText}, remis automatiquement à la fin.`, `Ak kwonomèt : ${durationText}, li voye otomatikman nan fen an.`)
                : L('Sans chronomètre : prends le temps qu’il te faut.', 'San kwonomèt : pran tan ou bezwen an.')}
          </p>
          <div className="bd-exams-rail__alt">
            <button type="button" className="bd-link bd-link--sm" onClick={() => goTake(false)}>
              <Eye size={16} aria-hidden /> {L('Lire l’épreuve d’abord', 'Li egzamen an anvan')}
            </button>
          </div>

          {/* What taking this exam involves — every line read from real data:
              answers are only persisted for a signed-in student. */}
          <div className="bd-exams-rail__facts">
            <div>
              <b>{userId ? L('Réponses enregistrées', 'Repons yo anrejistre') : L('Résultat non enregistré', 'Rezilta a pa anrejistre')}</b>
              {userId
                ? L('Tes réponses sont sauvegardées pendant que tu travailles.', 'Repons ou yo anrejistre pandan w ap travay.')
                : L('Connecte-toi pour garder tes réponses et retrouver ce résultat.', 'Konekte pou kenbe repons ou yo epi jwenn rezilta a.')}
            </div>
            {autoGradable > 0 && (
              <div>
                <b>{L('Correction automatique', 'Koreksyon otomatik')}</b>
                {ht
                  ? `${autoGradable} kesyon korije otomatikman apre ou remèt egzamen an.`
                  : `${autoGradable} question${autoGradable !== 1 ? 's' : ''} corrigée${autoGradable !== 1 ? 's' : ''} automatiquement après la remise.`}
              </div>
            )}
          </div>
        </aside>
      </div>
      <div className="bd-exams-dock">
        <button type="button" className="bd-btn bd-btn--primary bd-btn--block" onClick={() => goTake(true)}>
          <PrimaryIcon size={18} aria-hidden />
          {primaryLabel}
        </button>
      </div>
    </>,
    true,
  );
}
