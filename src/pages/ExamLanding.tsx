import React, { useEffect, useMemo, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { isOtherAccountDraft } from '../../shared/examDraft';
import { useTranslation } from 'react-i18next';
import { useQuery } from '@tanstack/react-query';
import { History, Search, ArrowRight } from '../components/icons';
import useStore from '../contexts/store';
import { GRADES, gradeProfile, examLandingLevel, getCoefficient, DEFAULT_SUBJECT_ORDER } from '../config/trackConfig';
import { ErrorState, LoadingState } from '../components/StateViews';
import { useExamAttempts } from '../hooks/useExamAttempts';
import { levelToSlug } from '../utils/examLevels';
import { normalizeExamCatalog } from '../utils/examCatalog';
import { buildExamIndex, displayStoredExamTitle, isListedExam } from '../utils/examUtils';
import { sessionRowName, yearRange } from '../utils/examNaming';
import { HUB_LEVELS, durationLabel, paperKey, paperSeries, scoreTone, seriesText, type PaperStatus } from './examHubParts';
import { listRecentExamAttempts } from '../services/userActivity';
import SubjectArtImg from '../components/SubjectArtImg';
import '../styles/bd-exams.css';

// Offline revision packs: its own chunk, loaded after the landing renders.
const OfflinePacksPanel = React.lazy(() => import(/* webpackChunkName: "offline-packs-panel" */ '../components/OfflinePacksPanel'));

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

interface DraftRow {
  examId: string;
  level: string;
  title: string;
  subject: string;
  answered: number;
  updatedAtMs: number;
}

/** Every local in-progress exam draft (ExamTake's synchronous mirror keys),
 *  newest first. Works signed-out; Firestore drafts are merged in by the
 *  caller for signed-in, cross-device coverage. */
function localDrafts(uid?: string | null): DraftRow[] {
  const rows: DraftRow[] = [];
  try {
    for (let i = 0; i < localStorage.length; i++) {
      const k = localStorage.key(i);
      if (!k || !k.startsWith('edlight-exam-draft-')) continue;
      const raw = localStorage.getItem(k);
      if (!raw) continue;
      const draft = JSON.parse(raw);
      const answered = draft?.answers ? Object.keys(draft.answers).length : 0;
      const hasProgress = answered > 0 || (draft?.currentQ ?? 0) > 0;
      if (!hasProgress || draft?.status === 'submitted' || isOtherAccountDraft(draft, uid)) continue;
      rows.push({
        examId: k.slice('edlight-exam-draft-'.length),
        level: draft?.level || '',
        title: displayStoredExamTitle(draft?.exam_title, draft, draft?.subject || ''),
        subject: draft?.subject || '',
        answered,
        updatedAtMs: draft?.updated_at_ms ?? draft?.started_at_ms ?? 0,
      });
    }
  } catch { /* localStorage unavailable */ }
  return rows;
}

/**
 * /exams — rethought around one question: « what do I practise now? »
 *
 *   header      level switch (Bac · 9ᵉ AF · Université) + one search box
 *   Reprendre   only when a paper is in progress
 *   Matières    one tile per subject: how many real papers, which years, and
 *               the student's own record on them — the way in for most visits
 *   Dernière session  the newest year's papers, start in one tap
 *
 * Gone on purpose: the average calculator (not what a student opens Examens
 * for), the facts sidebar, the five-column table and its three dropdowns, the
 * filière chips and the "other levels" drawer — the level switch covers it.
 */
const ExamLanding = () => {
  const navigate = useNavigate();
  const { t } = useTranslation();
  const userTrack = useStore((s) => s.track);
  const grade = useStore((s) => s.grade);
  const userId = useStore((s) => s.user?.uid);
  const language = useStore((s) => s.language);
  const setShowAuthModal = useStore((s) => s.setShowAuthModal);
  const ht = language === 'ht';
  const L = (fr: string, k: string) => (ht ? k : fr);

  const { data: catalog, isPending: catalogPending, isError: catalogError, refetch: refetchCatalog } = useExamCatalog();
  const attempts = useExamAttempts();

  // 7ᵉ, 8ᵉ and NS1–NS3 sit below the first national paper: say so, and still
  // let them browse. Never steer them at the Bac.
  const myLevelRaw = gradeProfile(grade).examLevel || null;
  const offLevel = !!grade && !myLevelRaw;
  const gradeLabel = useMemo(() => {
    const g = GRADES.find((x: any) => x.code === grade);
    return g ? (ht ? g.labelHt : g.label) : '';
  }, [grade, ht]);

  const enriched = useMemo(() => (catalog ? buildExamIndex(catalog).exams : []), [catalog]);
  const byKey = useMemo(() => {
    const m = new Map<string, any>();
    for (const e of enriched) m.set(String(e.exam_id ?? e._idx), e);
    return m;
  }, [enriched]);

  // ── In progress: local drafts + (signed in) remote ones, newest first ──
  const [drafts, setDrafts] = useState<DraftRow[]>([]);
  useEffect(() => {
    let alive = true;
    const merged = new Map<string, DraftRow>();
    for (const d of localDrafts(userId)) merged.set(d.examId, d);
    const publish = () => { if (alive) setDrafts([...merged.values()].sort((a, b) => b.updatedAtMs - a.updatedAtMs).slice(0, 3)); };
    if (!userId) { publish(); return () => { alive = false; }; }
    listRecentExamAttempts(userId, 10).then((remote: any[]) => {
      for (const r of remote) {
        if (r.status === 'submitted') continue;
        const answered = r.answers ? Object.keys(r.answers).length : 0;
        if (!(answered > 0 || (r.currentQ ?? 0) > 0)) continue;
        const existing = merged.get(r.id);
        const remoteMs = r.updated_at_ms ?? 0;
        if (!existing || remoteMs > existing.updatedAtMs) {
          merged.set(r.id, {
            examId: r.id,
            level: r.level || existing?.level || '',
            title: displayStoredExamTitle(r.exam_title, r, existing?.title || r.subject || ''),
            subject: r.subject || existing?.subject || '',
            answered,
            updatedAtMs: remoteMs,
          });
        }
      }
      publish();
    }).catch(publish);
    return () => { alive = false; };
  }, [userId]);

  // ── Level ──
  // Off-level grades open on the NEXT paper they will sit (7ᵉ–8ᵉ → 9ᵉ AF,
  // NS1–NS3 → Bac), shared with the app's Exams tab.
  const landingLevel = examLandingLevel(grade);
  const [level, setLevel] = useState<string>(landingLevel || 'baccalaureat');
  useEffect(() => { if (landingLevel) setLevel(landingLevel); }, [landingLevel]);
  const slug = levelToSlug(level);
  const [query, setQuery] = useState('');

  const levelPapers = useMemo(
    () => enriched.filter((e) => e.level === level && isListedExam(e)).sort((a, b) => {
      const yd = (parseInt(b.year, 10) || 0) - (parseInt(a.year, 10) || 0);
      if (yd) return yd;
      const oa = DEFAULT_SUBJECT_ORDER.indexOf(a._subject);
      const ob = DEFAULT_SUBJECT_ORDER.indexOf(b._subject);
      return (oa === -1 ? 99 : oa) - (ob === -1 ? 99 : ob);
    }),
    [enriched, level],
  );

  const draftById = useMemo(() => new Map(drafts.map((d) => [d.examId, d])), [drafts]);
  const statusOf = (exam: any): PaperStatus => {
    const k = paperKey(exam);
    const d = draftById.get(k);
    if (d) return { kind: 'draft', answered: d.answered };
    const a = attempts[k];
    if (a && a.attempted) return { kind: 'done', pct: a.percentage };
    return { kind: 'new' };
  };

  // ── One tile per subject, with the student's own record on it ──
  const subjects = useMemo(() => {
    const by = new Map<string, any[]>();
    for (const e of levelPapers) {
      const s = e._subject || 'Autre';
      if (!by.has(s)) by.set(s, []);
      by.get(s)!.push(e);
    }
    const rank = (s: string) => {
      if (userTrack) return -(getCoefficient(userTrack, s) || 0);
      const i = DEFAULT_SUBJECT_ORDER.indexOf(s);
      return i === -1 ? 99 : i;
    };
    return [...by.entries()].map(([subject, list]) => {
      let done = 0;
      let sum = 0;
      let scored = 0;
      for (const e of list) {
        const a = attempts[paperKey(e)];
        if (a?.attempted) {
          done += 1;
          if (typeof a.percentage === 'number') { sum += a.percentage; scored += 1; }
        }
      }
      return { subject, count: list.length, years: yearRange(list), done, avg: scored ? Math.round(sum / scored) : null };
    }).sort((a, b) => rank(a.subject) - rank(b.subject) || b.count - a.count);
  }, [levelPapers, attempts, userTrack]);

  // The level in one line of real numbers, for the header.
  const levelSpan = useMemo(() => yearRange(levelPapers), [levelPapers]);

  // ── The newest session: the latest year's paper in each subject ──
  const latest = useMemo(() => {
    const y = levelPapers.find((e) => /^\d{4}$/.test(String(e.year)))?.year;
    if (!y) return null;
    // One paper per subject — that year's exam as a student sat it, not eight
    // séries of the same Mathématiques paper in a row.
    const seen = new Set<string>();
    const papers = levelPapers.filter((e) => {
      if (String(e.year) !== String(y) || seen.has(e._subject)) return false;
      seen.add(e._subject);
      return true;
    }).slice(0, 8);
    return { year: String(y), papers };
  }, [levelPapers]);

  const fold = (v: string) => v.toLowerCase().normalize('NFD').replace(/[̀-ͯ]/g, '');
  const results = useMemo(() => {
    const q = fold(query.trim());
    if (!q) return null;
    return levelPapers.filter((e) => fold([e._subject, e.exam_title, e.year, ...(Array.isArray(e.topics) ? e.topics : [])].join(' ')).includes(q)).slice(0, 20);
     
  }, [levelPapers, query]);

  const yearOf = (e: any) => (/^\d{4}$/.test(String(e?.year)) ? String(e.year) : '');

  const PaperRow = ({ e, withYear = false }: { e: any; withYear?: boolean }) => {
    const name = sessionRowName(e, ht ? 'ht' : 'fr');
    const st = statusOf(e);
    const key = paperKey(e);
    const year = yearOf(e);
    const nick = String(e.nickname || '').trim();
    const series = seriesText(paperSeries(e), ht);
    const qText = e._questionCount ? `${e._questionCount} ${L('questions', 'kesyon')}` : '';
    const dur = e.duration_minutes ? durationLabel(e.duration_minutes, ht) : '';
    const what = [nick ? `« ${name.title} »` : name.title, withYear ? year : ''].filter(Boolean).join(' · ');
    const to = st.kind === 'done' ? `/exams/${slug}/${key}/results` : `/exams/${slug}/${key}`;
    const tone = st.kind === 'done' ? scoreTone(st.pct) : '';
    return (
      <li>
        <Link to={to} className="bd-row bd-row--link bd-exams-row">
          <SubjectArtImg subject={e._subject} className="bd-exams-row__art" />
          <span className="bd-exams-row__name">
            <b>{e._subject}</b>{' '}
            {what && <span className="bd-mute">{what}</span>}
            <span className="bd-exams-row__meta">
              {[series, qText, dur].filter(Boolean).map((x, i) => (
                <React.Fragment key={x}>{i > 0 && ' · '}<span style={{ whiteSpace: 'nowrap' }}>{x}</span></React.Fragment>
              ))}
            </span>
          </span>
          <span className="bd-exams-row__col bd-exams-row__col--series">{series}</span>
          <span className="bd-exams-row__col bd-exams-row__col--q">{qText}</span>
          <span className="bd-exams-row__col bd-exams-row__col--dur">{dur}</span>
          <span className="bd-exams-row__go">
            {st.kind === 'done' && st.pct != null && (
              <span className={`bd-exams-row__score${tone ? ` bd-exams-row__score--${tone}` : ''}`}>{st.pct} %</span>
            )}
            {st.kind === 'draft' && st.answered > 0 && (
              <span className="bd-exams-row__score">{L(`${st.answered} rép.`, `${st.answered} rep.`)}</span>
            )}
            <span className="bd-link">
              {st.kind === 'done' ? L('Voir la correction', 'Wè koreksyon an') : st.kind === 'draft' ? L('Reprendre', 'Kontinye') : L('Passer le sujet', 'Fè sijè a')}
            </span>
          </span>
        </Link>
      </li>
    );
  };

  // The main card: the newest paper in the student's first subject.
  const featured = latest
    ? latest.papers.find((e) => e._subject === subjects[0]?.subject) ?? latest.papers[0]
    : null;
  const featuredStatus = featured ? statusOf(featured) : null;
  const featuredName = featured ? sessionRowName(featured, ht ? 'ht' : 'fr') : null;

  const resumeRows = drafts.map((d) => {
    const exam = byKey.get(d.examId);
    const name = exam ? sessionRowName(exam, ht ? 'ht' : 'fr') : { title: d.title, subtitle: '' };
    const subject = exam?._subject || d.subject;
    const total = Number(exam?._questionCount) || 0;
    const levelRaw = exam?.level || d.level;
    const levelName = HUB_LEVELS.find((l) => l.raw === levelRaw);
    return {
      d,
      subject,
      title: [subject, name.title].filter(Boolean).join(' · '),
      total,
      levelLabel: levelName ? (ht ? levelName.ht : levelName.fr) : '',
      href: `/exams/${levelToSlug(levelRaw)}/${d.examId}/take`,
    };
  });
  const [lead, ...moreDrafts] = resumeRows;
  const resumeGo = (href: string) => navigate(href, { state: { autostart: true, resume: true } });
  const levelName = HUB_LEVELS.find((l) => l.raw === level);

  return (
    <div className="bd-wrap bd-page">
      {/* One title row; the level switch and the search share one bar. */}
      <header className="bd-exams-head bd-exams-head--landing">
        <div className="bd-exams-head__main">
          <h1 className="bd-h1">{L('Examens', 'Egzamen')}</h1>
        </div>
        <Link to="/exams/resultats" className="bd-link">
          <History size={16} aria-hidden="true" /> {t('examLanding.myResults')}
        </Link>
      </header>

      <div className="bd-exams-bar bd-exams-bar--rule">
        <div className="bd-tabs" role="tablist" aria-label={L('Niveau', 'Nivo')}>
          {HUB_LEVELS.map((l) => (
            <button key={l.raw} type="button" role="tab" className="bd-tab" aria-selected={level === l.raw}
              onClick={() => { setLevel(l.raw); setQuery(''); }}>
              {ht ? l.ht : l.fr}
            </button>
          ))}
        </div>
        <label className="bd-search bd-exams-search">
          <Search size={18} aria-hidden="true" />
          <input type="search" value={query} onChange={(e) => setQuery(e.target.value)}
            placeholder={L('Matière, année, notion…', 'Matyè, ane, nosyon…')}
            aria-label={L('Rechercher un sujet', 'Chèche yon sijè')} />
        </label>
      </div>

      {offLevel && (
        <p className="bd-exams-note" style={{ marginTop: 16 }}>
          <b>{L('Pas encore d’examen national pour ta classe.', 'Poko gen egzamen nasyonal pou klas ou.')}</b>{' '}
          {L(`${gradeLabel ? `En ${gradeLabel}, ` : ''}les quiz et les cours sont plus utiles pour l’instant. Voici les sujets de ton prochain examen, pour voir à quoi ils ressemblent.`,
            `${gradeLabel ? `Nan ${gradeLabel}, ` : ''}kiz ak kou yo pi itil pou kounye a. Men sijè pwochen egzamen ou, pou w wè jan yo ye.`)}{' '}
          <Link to="/quizzes" className="bd-link">{L('Quiz rapides', 'Quiz rapid')}</Link>
        </p>
      )}

      {/* The page's one main card: the paper in progress, else the newest one. */}
      {!results && (lead || featured) && (
        <section className="bd-night bd-exhero" aria-labelledby="bd-exams-hero-title">
          <div className="bd-exhero__main">
            <p className="bd-exhero__over">
              {lead
                ? [L('En cours', 'Ap fèt'), lead.levelLabel].filter(Boolean).join(' · ')
                : L(`Session ${latest!.year}`, `Sesyon ${latest!.year}`)}
            </p>
            <h2 id="bd-exams-hero-title" className="bd-exhero__title">{lead ? lead.title : featured!._subject}</h2>
            <p className="bd-exhero__meta">
              {lead
                ? (lead.total > 0
                  ? L(`${lead.d.answered} question${lead.d.answered > 1 ? 's' : ''} répondue${lead.d.answered > 1 ? 's' : ''} sur ${lead.total}`,
                    `${lead.d.answered} kesyon reponn sou ${lead.total}`)
                  : t('examLanding.resumeAnswered', { count: lead.d.answered }))
                : [
                  // The session year is already above the title.
                  featuredName!.title.replace(/^(Session (de |d')|Sesyon )(.)/, (_m, _a, _b, c) => c.toUpperCase()),
                  featured!._questionCount ? `${featured!._questionCount} ${L('questions', 'kesyon')}` : '',
                  featured!.duration_minutes ? durationLabel(featured!.duration_minutes, ht) : '',
                ].filter(Boolean).join(' · ')}
            </p>
            {lead && lead.total > 0 && (
              <div className="bd-bar" role="progressbar" aria-label={L('Progression', 'Pwogrè')}
                aria-valuemin={0} aria-valuemax={lead.total} aria-valuenow={Math.min(lead.d.answered, lead.total)}>
                <i style={{ width: `${Math.min(100, Math.round((lead.d.answered / lead.total) * 100))}%` }} />
              </div>
            )}
            <div className="bd-exhero__cta">
              {lead ? (
                <button type="button" className="bd-exhero__btn" onClick={() => resumeGo(lead.href)}>
                  {L('Reprendre', 'Kontinye')} <ArrowRight size={18} aria-hidden="true" />
                </button>
              ) : (
                <Link className="bd-exhero__btn"
                  to={featuredStatus!.kind === 'done' ? `/exams/${slug}/${paperKey(featured)}/results` : `/exams/${slug}/${paperKey(featured)}`}>
                  {featuredStatus!.kind === 'done' ? L('Voir la correction', 'Wè koreksyon an') : L('Passer le sujet', 'Fè sijè a')}
                </Link>
              )}
            </div>
          </div>
          <SubjectArtImg subject={lead ? lead.subject : featured!._subject} className="bd-exhero__art" />
          {moreDrafts.length > 0 && (
            <ul className="bd-exhero__more" aria-label={L('Aussi en cours', 'Lòt ki ap fèt')}>
              {moreDrafts.map((r) => (
                <li key={r.d.examId} className="bd-row">
                  <span className="bd-row__main">
                    <span className="bd-row__title">{r.title}</span>
                    <span className="bd-exhero__sub">
                      {r.total ? L(`${r.d.answered} sur ${r.total} répondues`, `${r.d.answered} sou ${r.total} reponn`) : t('examLanding.resumeAnswered', { count: r.d.answered })}
                    </span>
                  </span>
                  <button type="button" className="bd-exhero__all" onClick={() => resumeGo(r.href)}>{L('Reprendre', 'Kontinye')}</button>
                </li>
              ))}
            </ul>
          )}
        </section>
      )}

      {catalogError && (
        <ErrorState
          headingLevel={2}
          className="bd-exams-state"
          title={L('Liste des examens indisponible', 'Lis egzamen yo pa disponib')}
          message={L('Impossible de charger la liste des examens.', 'Nou pa t ka chaje lis egzamen yo.')}
          offlineMessage={L('Tu es hors ligne et la liste des examens n’est pas encore enregistrée sur cet appareil.', 'Ou pa sou entènèt e lis egzamen yo poko anrejistre sou aparèy sa a.')}
          onRetry={() => { void refetchCatalog(); }}
          retryLabel={L('Réessayer', 'Eseye ankò')}
        />
      )}

      {catalogPending && (
        <LoadingState className="bd-exams-skel" label={L('Chargement des examens…', 'N ap chaje egzamen yo…')}>
          <div style={{ marginTop: 40 }}>
            {Array.from({ length: 8 }).map((_, i) => (
              <div key={i} className="bd-exams-skel__line"><span className="bd-skel" /></div>
            ))}
          </div>
        </LoadingState>
      )}

      {results && (
        <section className="bd-sec" aria-labelledby="bd-exams-results" style={{ marginTop: 32 }}>
          <div className="bd-sech">
            <h2 id="bd-exams-results" className="bd-h2">
              {results.length
                ? L(`${results.length} sujet${results.length > 1 ? 's' : ''} trouvé${results.length > 1 ? 's' : ''}`, `${results.length} sijè jwenn`)
                : L('Aucun sujet ne correspond.', 'Okenn sijè pa koresponn.')}
            </h2>
            <button type="button" className="bd-link bd-link--sm" onClick={() => setQuery('')}>{L('Effacer la recherche', 'Efase rechèch la')}</button>
          </div>
          {results.length > 0 && (
            <ul className="bd-sheet" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
              {results.map((e) => <PaperRow key={paperKey(e)} e={e} withYear />)}
            </ul>
          )}
        </section>
      )}

      {!results && !catalogPending && !catalogError && (
        <>
          <section className="bd-sec" aria-labelledby="bd-exams-subjects" style={{ marginTop: 40 }}>
            <div className="bd-sech">
              <h2 id="bd-exams-subjects" className="bd-h2">{L('Choisis une matière', 'Chwazi yon matyè')}</h2>
              {levelName && (
                <Link to={`/exams/${slug}`} className="bd-link bd-link--sm">{L('Toutes les épreuves', 'Tout epwèv yo')}</Link>
              )}
            </div>
            <ul className="bd-subjects">
              {subjects.map((s) => (
                <li key={s.subject}>
                  <Link to={`/exams/${slug}/matiere/${encodeURIComponent(s.subject)}`} className="bd-subject">
                    <SubjectArtImg subject={s.subject} />
                    <span className="bd-subject__text">
                      <span className="bd-subject__name">{s.subject}</span>
                      <span className="bd-subject__meta">{L(`${s.count} sujet${s.count > 1 ? 's' : ''}`, `${s.count} sijè`)}</span>
                      {s.done > 0 && (
                        <span className="bd-subject__mine" title={L('Sujets faits · moyenne', 'Sijè fèt · mwayèn')}>
                          {L(`${s.done} fait${s.done > 1 ? 's' : ''}`, `${s.done} fèt`)}{s.avg != null ? ` · ${s.avg} %` : ''}
                        </span>
                      )}
                    </span>
                  </Link>
                </li>
              ))}
            </ul>
          </section>

          {latest && latest.papers.some((e) => lead || e !== featured) && (
            <section className="bd-sec" aria-labelledby="bd-exams-latest">
              <div className="bd-sech">
                <div>
                  <h2 id="bd-exams-latest" className="bd-h2">{L(`Session ${latest.year}`, `Sesyon ${latest.year}`)}</h2>
                </div>
              </div>
              <ul className="bd-sheet" style={{ listStyle: 'none', margin: 0, padding: 0 }}>
                {latest.papers.filter((e) => lead || e !== featured).map((e) => <PaperRow key={paperKey(e)} e={e} />)}
              </ul>
            </section>
          )}

          <React.Suspense fallback={null}>
            <OfflinePacksPanel level={level} ht={ht} />
          </React.Suspense>
        </>
      )}
    </div>
  );
};

export default ExamLanding;
