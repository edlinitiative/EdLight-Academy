import React, { useMemo, useState } from 'react';
import { Link, useNavigate, useParams, useSearchParams } from 'react-router-dom';
import { isOtherAccountDraft } from '../../shared/examDraft';
import { useQuery } from '@tanstack/react-query';
import useStore from '../contexts/store';
import { useExamAttempts } from '../hooks/useExamAttempts';
import { normalizeExamCatalog } from '../utils/examCatalog';
import { buildExamIndex } from '../utils/examUtils';
import { isListedExam } from '../../shared/examUtils';
import { sessionRowName, yearRange } from '../utils/examNaming';
import { URL_LEVEL_TO_RAW, LEVEL_SLUG_LABELS } from '../utils/examLevels';
import { EmptyState, ErrorState, LoadingState } from '../components/StateViews';
import { durationLabel, on20, paperSeries, scoreTone, seriesText, yearHeading, SERIES_ORDER } from './examHubParts';
import '../styles/bd-exams.css';

/**
 * ExamSubject — /exams/:level/matiere/:subject
 *
 * One subject's exam bank as one sheet of rows grouped by year (Bac 2025,
 * Bac 2022…), narrowed by year tabs and a série control. Each row gives the
 * paper's nickname and session, its séries, question count and duration,
 * and one text action. Rows open the exam overview page, which owns the
 * start and resume actions.
 */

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

/** examId → answers saved so far, from ExamTake's local draft mirror.
 *  Read-only: the rows still open the overview, which owns the resume action.
 *  Submitted / empty drafts are ignored so "en cours" is never a lie. */
function localDraftProgress(uid?: string | null): Record<string, number> {
  const out: Record<string, number> = {};
  const PREFIX = 'edlight-exam-draft-';
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith(PREFIX)) continue;
      const raw = localStorage.getItem(k);
      if (!raw) continue;
      const d = JSON.parse(raw);
      if (d?.status === 'submitted' || isOtherAccountDraft(d, uid)) continue;
      const answered = d?.answers ? Object.keys(d.answers).length : 0;
      if (answered === 0 && !(d?.currentQ > 0)) continue;
      out[k.slice(PREFIX.length)] = answered;
    }
  } catch { /* localStorage unavailable (private mode / blocked) */ }
  return out;
}

/** The muted words after a paper's name. Nicknamed Bac papers get their
 *  month ("juillet"); other rows keep the subtitle minus the year (it is the
 *  group heading) and minus série codes (the série column has them). */
function rowWhen(exam: any, subtitle: string, nick: string): string {
  const year = String(exam?.year || '');
  if (nick) {
    const sess = String(exam?._session || '').replace(year, '').trim();
    return sess.toLowerCase();
  }
  return String(subtitle || '')
    .split(' · ')
    .map((part) => part.replace(year, '').trim())
    .filter((part) => part && !(part.length <= 14 && paperSeries({ _series: part }).length > 0))
    .join(' · ');
}

export default function ExamSubject() {
  const { level, subject: subjectParam } = useParams();
  const navigate = useNavigate();
  const language = useStore((s) => s.language);
  const ht = language === 'ht';
  const L = (fr: string, kr: string) => (ht ? kr : fr);

  const userId = useStore((s) => s.user?.uid);
  const setShowAuthModal = useStore((s) => s.setShowAuthModal);

  const subject = decodeURIComponent(subjectParam || '');
  const { data: allExams, isPending, isError, refetch } = useExamCatalog();
  const attempts = useExamAttempts();
  const [yearFilter, setYearFilter] = useState<string>(''); // '' | '2025' | 'older'
  const [seriesFilter, setSeriesFilter] = useState<string>('');
  // ?ecole= lets a link (or a shared URL) open the page on one school.
  const [searchParams, setSearchParams] = useSearchParams();
  const schoolFilter = searchParams.get('ecole') || '';
  const setSchoolFilter = (v: string) => {
    const next = new URLSearchParams(searchParams);
    if (v) next.set('ecole', v); else next.delete('ecole');
    setSearchParams(next, { replace: true });
  };
  // In-progress drafts, read once from the synchronous localStorage mirror
  // ExamTake writes. Signed-out students have no draft at all (ExamTake's save
  // effect needs a uid), so an absent key honestly means "not started here".
  const drafts = useMemo(() => localDraftProgress(userId), [userId]);

  const rawLevel = URL_LEVEL_TO_RAW[level || ''] || level || '';
  const exams = useMemo(() => {
    if (!allExams) return [];
    return buildExamIndex(allExams).exams
      .filter(isListedExam)
      .filter((e: any) => e._level === rawLevel || e.level === rawLevel)
      .filter((e: any) => (e._subject || e.subject) === subject)
      .sort((a: any, b: any) => (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0));
  }, [allExams, rawLevel, subject]);

  const keyOf = (e: any) => String(e.exam_id ?? e._idx);
  const doneCount = exams.filter((e) => attempts[keyOf(e)]).length;
  // The plain mean of the scores this student actually has in the subject.
  const scored = exams
    .map((e) => attempts[keyOf(e)]?.percentage)
    .filter((p): p is number => typeof p === 'number');
  const avg = scored.length ? scored.reduce((n, p) => n + p, 0) / scored.length : null;

  // Schools on this subject page (only université papers carry one).
  const schools = [...new Set(exams.map((e: any) => e.school).filter(Boolean))].sort((a: any, b: any) => a.localeCompare(b, 'fr'));

  // Year tabs: the five newest years, then everything older in one tab.
  const years = [...new Set(exams.map((e: any) => String(e.year)).filter((y) => /^\d{4}$/.test(y)))];
  const recentYears = years.slice(0, 5);
  const yearTabs = [
    { value: '', label: L('Toutes les années', 'Tout ane yo') },
    ...recentYears.map((y) => ({ value: y, label: y })),
    ...(years.length > recentYears.length ? [{ value: 'older', label: L('Plus ancien', 'Pi ansyen') }] : []),
  ];
  const inYear = (e: any) => {
    if (!yearFilter) return true;
    if (yearFilter === 'older') return !recentYears.includes(String(e.year));
    return String(e.year) === yearFilter;
  };

  // Série control, only when the papers really name more than one série.
  // A paper with no série on it was set for every série, so it stays listed.
  const seriesOptions = SERIES_ORDER.filter((code) => exams.some((e: any) => paperSeries(e).includes(code)));
  const inSeries = (e: any) => {
    if (!seriesFilter) return true;
    const s = paperSeries(e);
    return s.length === 0 || s.includes(seriesFilter);
  };

  const levelLabel = LEVEL_SLUG_LABELS[level || '']?.[ht ? 'ht' : 'fr'] || level;
  const shown = exams.filter((e: any) => (!schoolFilter || e.school === schoolFilter) && inYear(e) && inSeries(e));

  // Rows grouped under their year, newest first — the year is what a student
  // scans for ("le sujet de 2023").
  const byYear = useMemo(() => {
    const out: Array<{ year: string; list: any[] }> = [];
    for (const e of shown) {
      const y = /^\d{4}$/.test(String(e.year)) ? String(e.year) : L('Sans année', 'San ane');
      const last = out[out.length - 1];
      if (last && last.year === y) last.list.push(e);
      else out.push({ year: y, list: [e] });
    }
    return out;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [shown.map((e: any) => keyOf(e)).join('|'), ht]);

  const frame = (children: React.ReactNode) => (
    <div className="bd-wrap bd-page">{children}</div>
  );

  if (isPending) {
    return frame(
      <LoadingState className="bd-exams-skel" label={L('Chargement des épreuves…', 'N ap chaje egzamen yo…')}>
        <div className="bd-skel" style={{ width: 160, height: 13 }} />
        <div className="bd-skel" style={{ width: 280, height: 34, marginTop: 12 }} />
        <div style={{ marginTop: 40 }}>
          {Array.from({ length: 6 }).map((_, i) => (
            <div key={i} className="bd-exams-skel__line"><span className="bd-skel" /></div>
          ))}
        </div>
      </LoadingState>,
    );
  }

  // A failed fetch is not an empty catalog — say so, and offer a retry rather
  // than the misleading "aucune épreuve" below (§8: truthful states). Offline
  // is a third state: the service worker keeps this index in DATA_CACHE, so
  // after one online load the list really is available offline.
  if (isError) {
    return frame(
      <ErrorState
        page
        headingLevel={1}
        className="bd-exams-state"
        title={L('Catalogue indisponible', 'Katalòg la pa disponib')}
        message={L('Nous n’avons pas pu charger les épreuves. Vérifie ta connexion, puis réessaie.',
          'Nou pa t ka chaje egzamen yo. Tcheke koneksyon ou, epi eseye ankò.')}
        offlineTitle={L('Hors ligne', 'Pa sou entènèt')}
        offlineMessage={L('La liste des épreuves n’est pas encore enregistrée sur cet appareil. Connecte-toi une fois pour la charger : ensuite elle reste consultable hors ligne.',
          'Lis egzamen yo poko anrejistre sou aparèy sa a. Konekte yon fwa pou chaje l : apre sa ou ka gade l san entènèt.')}
        onRetry={() => { void refetch(); }}
        retryLabel={L('Réessayer', 'Eseye ankò')}
        action={{ label: L('Toutes les matières', 'Tout matyè yo'), onClick: () => navigate(`/exams/${level}`) }}
      />,
    );
  }

  if (exams.length === 0) {
    return frame(
      <EmptyState
        page
        headingLevel={1}
        className="bd-exams-state"
        title={L('Aucune épreuve pour cette matière', 'Pa gen egzamen pou matyè sa a')}
        message={L('Le catalogue évolue régulièrement, reviens bientôt.', 'Katalòg la ap grandi souvan, tounen talè.')}
        action={{ label: L('Toutes les matières', 'Tout matyè yo'), onClick: () => navigate(`/exams/${level}`) }}
      />,
    );
  }

  const span = yearRange(exams);
  const spanText = span
    ? span.includes('–')
      ? L(`, de ${span.replace(' – ', ' à ')}`, `, soti ${span.replace(' – ', ' rive ')}`)
      : L(` en ${span}`, ` an ${span}`)
    : '';
  const official = rawLevel === 'baccalaureat' || rawLevel === '9eme_af';

  return frame(
    <>
      <nav className="bd-crumb" aria-label={L('Fil d’Ariane', 'Chemen')}>
        <Link to="/exams">{L('Examens', 'Egzamen')}</Link>
        {' · '}
        <Link to={`/exams/${level}`}>{levelLabel}</Link>
      </nav>

      <header className="bd-exams-head">
        <div className="bd-exams-head__main">
          <h1 className="bd-h1">{subject}</h1>
          <p className="bd-lead">
            {L(
              `${exams.length} sujet${exams.length > 1 ? 's' : ''}${official ? ` officiel${exams.length > 1 ? 's' : ''}` : ''}${spanText}.`,
              `${exams.length} sijè${official ? ' ofisyèl' : ''}${spanText}.`,
            )}
          </p>
          {/* Whether a result is kept, said once for the list. ExamTake's save
              effect returns early without a uid, so signed out it is not. */}
          {!userId && (
            <p className="bd-exams-note">
              {L('Tes résultats ne sont pas enregistrés sans compte.', 'Rezilta ou pa anrejistre san kont.')}{' '}
              <button type="button" className="bd-link" onClick={() => setShowAuthModal(true)}>{L('Se connecter', 'Konekte')}</button>
            </p>
          )}
        </div>
        {/* Real attempt records only; nothing shows before the first one. */}
        {doneCount > 0 && (
          <div className="bd-stats" aria-label={L('Ton bilan dans cette matière', 'Bilan ou nan matyè sa a')}>
            <div className="bd-stat">
              <div className="bd-stat__label">{L('Sujets passés', 'Sijè ou fè')}</div>
              <div className="bd-stat__value">{doneCount}</div>
            </div>
            <div className="bd-stat">
              <div className="bd-stat__label">{L('Ta moyenne', 'Mwayèn ou')}</div>
              <div className="bd-stat__value">{avg != null ? `${on20(avg)} / 20` : '—'}</div>
            </div>
          </div>
        )}
      </header>

      <div className="bd-exams-bar">
        {yearTabs.length > 2 ? (
          <div className="bd-tabs" role="tablist" aria-label={L('Année', 'Ane')}>
            {yearTabs.map((tab) => (
              <button
                key={tab.value || 'all'}
                type="button"
                role="tab"
                className="bd-tab"
                aria-selected={yearFilter === tab.value}
                onClick={() => setYearFilter(tab.value)}
              >
                {tab.label}
              </button>
            ))}
          </div>
        ) : <span />}
        <div style={{ display: 'flex', gap: 10, alignItems: 'center', flexWrap: 'wrap' }}>
          {schools.length > 1 && (
            <select className="bd-exams-select" value={schoolFilter} onChange={(ev) => setSchoolFilter(ev.target.value)}
              aria-label={L('Filtrer par école', 'Filtre dapre lekòl')}>
              <option value="">{L('Toutes les écoles', 'Tout lekòl')}</option>
              {schools.map((sc: any) => <option key={sc} value={sc}>{sc}</option>)}
            </select>
          )}
          {seriesOptions.length > 1 && (
            <div className="bd-seg" role="group" aria-label={L('Série', 'Seri')}>
              <button type="button" className="bd-seg__opt" aria-pressed={!seriesFilter} onClick={() => setSeriesFilter('')}>
                {L('Toutes séries', 'Tout seri')}
              </button>
              {seriesOptions.map((code) => (
                <button key={code} type="button" className="bd-seg__opt" aria-pressed={seriesFilter === code}
                  onClick={() => setSeriesFilter(seriesFilter === code ? '' : code)}>
                  {code}
                </button>
              ))}
            </div>
          )}
        </div>
      </div>

      <div className="bd-exams-list">
        {byYear.map((g) => (
          <section key={g.year} aria-labelledby={`bd-y-${g.year}`}>
            <h2 id={`bd-y-${g.year}`} className="bd-yr">{yearHeading(rawLevel, g.year, ht)}</h2>
            <ul className="bd-sheet" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {g.list.map((e: any) => {
                const key = keyOf(e);
                const name = sessionRowName(e, ht ? 'ht' : 'fr');
                const attempt = attempts[key];
                const pct = typeof attempt?.percentage === 'number' ? attempt.percentage : null;
                const answered = drafts[key];
                const inProgress = !attempt && answered !== undefined;
                const nick = String(e.nickname || '').trim();
                // The year is the group heading; the row keeps what else
                // tells papers apart (the month, the session type). Série
                // words are dropped here because the série column says them.
                const when = rowWhen(e, name.subtitle, nick);
                const series = seriesText(paperSeries(e), ht);
                const qText = e._questionCount ? `${e._questionCount} ${L('questions', 'kesyon')}` : '';
                const dur = e.duration_minutes ? durationLabel(e.duration_minutes, ht) : '';
                const tone = scoreTone(pct);
                return (
                  <li key={key}>
                    <Link className="bd-row bd-row--link bd-exams-row" to={`/exams/${level}/${key}`}>
                      <span className="bd-exams-row__name">
                        <b>{nick ? `« ${name.title} »` : name.title}</b>
                        {when && <span className="bd-mute">{when}</span>}
                        <span className="bd-exams-row__meta">{[series, qText, dur].filter(Boolean).join(' · ')}</span>
                      </span>
                      <span className="bd-exams-row__col bd-exams-row__col--series">{series}</span>
                      <span className="bd-exams-row__col bd-exams-row__col--q">{qText}</span>
                      <span className="bd-exams-row__col bd-exams-row__col--dur">{dur}</span>
                      <span className="bd-exams-row__go">
                        {/* An unfinished draft is never labelled "à faire". */}
                        {attempt ? (
                          <>
                            {pct != null && <span className={`bd-exams-row__score${tone ? ` bd-exams-row__score--${tone}` : ''}`}>{pct} %</span>}
                            <span className="bd-link">{L('Revoir', 'Revize')}</span>
                          </>
                        ) : inProgress ? (
                          <>
                            {answered > 0 && <span className="bd-exams-row__score">{L(`${answered} rép.`, `${answered} rep.`)}</span>}
                            <span className="bd-link">{L('Reprendre', 'Kontinye')}</span>
                          </>
                        ) : (
                          <span className="bd-link">{L('Passer le sujet', 'Fè sijè a')}</span>
                        )}
                      </span>
                    </Link>
                  </li>
                );
              })}
            </ul>
          </section>
        ))}

        {shown.length === 0 && (
          <p className="bd-exams-empty">
            {L('Aucun sujet pour ce choix.', 'Pa gen sijè pou chwa sa a.')}{' '}
            <button type="button" className="bd-link" onClick={() => { setYearFilter(''); setSeriesFilter(''); setSchoolFilter(''); }}>
              {L('Tout afficher', 'Montre tout')}
            </button>
          </p>
        )}
      </div>
    </>,
  );
}
