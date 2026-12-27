/* ══ Exams hub pieces ═════════════════════════════════════════════════════════
   Level list, a paper's status pill and its one action. Real data only — the
   catalogue index, the student's drafts and results. (The average calculator
   and the featured-paper card were removed with the 2026-10 rethink.) */
import React from 'react';
import { Link } from 'react-router-dom';
import { PlayCircle } from '../components/icons';
import { levelToSlug } from '../utils/examLevels';

export const HUB_LEVELS = [
  { raw: 'baccalaureat', fr: 'Baccalauréat', ht: 'Bakaloreya' },
  { raw: '9eme_af', fr: '9ᵉ AF', ht: '9yèm AF' },
  { raw: 'universite', fr: 'Université', ht: 'Inivèsite' },
];

/** Section headers like "A.- Recopier…" are instructions, not topics. */
export function paperTopics(exam: any, max = 4): string[] {
  const list: string[] = Array.isArray(exam?.topics) ? exam.topics : [];
  return list
    .filter((s) => typeof s === 'string' && s.length <= 34
      && !/^[A-Z0-9]{1,2}\s*[.\-–)]/.test(s)
      && !/points|exercice|traiter|recopier|partie|question/i.test(s))
    .slice(0, max);
}

export function durationLabel(min: number | null | undefined, ht: boolean): string {
  if (!min) return ht ? 'San kwonomèt' : 'Sans chronomètre';
  const h = Math.floor(min / 60);
  const m = min % 60;
  return h ? `${h} h${m ? ` ${String(m).padStart(2, '0')}` : ''}` : `${m} min`;
}

export type PaperStatus = { kind: 'draft'; answered: number } | { kind: 'done'; pct: number | null } | { kind: 'new' };

export function paperKey(exam: any): string {
  return String(exam?.exam_id ?? exam?._idx);
}

export function PaperAction({ exam, status, ht, navigate, big = false }: {
  exam: any; status: PaperStatus; ht: boolean; navigate: (to: string, opts?: any) => void; big?: boolean;
}) {
  const key = paperKey(exam);
  const slug = levelToSlug(exam.level);
  const cls = `exam-hub__btn${big ? ' exam-hub__btn--big' : ''}`;
  if (status.kind === 'draft') {
    return (
      <button type="button" className={`${cls} exam-hub__btn--primary`}
        onClick={() => navigate(`/exams/${slug}/${key}/take`, { state: { autostart: true, resume: true } })}>
        <PlayCircle size={big ? 18 : 15} aria-hidden="true" /> {ht ? 'Kontinye' : 'Reprendre'}
      </button>
    );
  }
  if (status.kind === 'done') {
    return (
      <Link className={`${cls} exam-hub__btn--soft`} to={`/exams/${slug}/${key}/results`}>
        {ht ? 'Wè rezilta a' : 'Voir le résultat'}
      </Link>
    );
  }
  return (
    <Link className={`${cls} ${big ? 'exam-hub__btn--primary' : 'exam-hub__btn--line'}`} to={`/exams/${slug}/${key}`}>
      <PlayCircle size={big ? 18 : 15} aria-hidden="true" /> {big ? (ht ? 'Kòmanse eprèv la' : 'Démarrer l’épreuve') : (ht ? 'Kòmanse' : 'Démarrer')}
    </Link>
  );
}

export function StatusPill({ status, ht }: { status: PaperStatus; ht: boolean }) {
  if (status.kind === 'draft') {
    return <span className="exam-hub__pill exam-hub__pill--amber">{ht ? `An kou · ${status.answered} rep.` : `En cours · ${status.answered} rép.`}</span>;
  }
  if (status.kind === 'done') {
    const tone = status.pct == null ? 'slate' : status.pct >= 60 ? 'green' : status.pct >= 40 ? 'amber' : 'red';
    return <span className={`exam-hub__pill exam-hub__pill--${tone}`}>{status.pct == null ? (ht ? 'Fèt' : 'Fait') : `${status.pct}%`}</span>;
  }
  return <span className="exam-hub__pill exam-hub__pill--slate">{ht ? 'Pou fè' : 'À faire'}</span>;
}

/* ── Boards redesign helpers (shared by every exam list) ─────────────────── */

const SERIES_ALIAS: Record<string, string> = { SVT: 'SVT', SMP: 'SMP', SES: 'SES', LLA: 'LLA', LET: 'LLA', LA: 'LLA', ARTS: 'LLA' };
export const SERIES_ORDER = ['SVT', 'SMP', 'SES', 'LLA'];

/** The Bac séries a paper was set for, read off `tracks` (when it names one)
 *  or the `_series` parsed from the records-office title. Words that are not
 *  a série ("MATH", "JUILLET", nicknames) are dropped; LET/LA/ARTS are LLA. */
export function paperSeries(exam: any): string[] {
  const fromTracks = (Array.isArray(exam?.tracks) ? exam.tracks : [])
    .map((tr: string) => SERIES_ALIAS[String(tr || '').toUpperCase()])
    .filter(Boolean);
  const raw = String(exam?._series || '').toUpperCase().split(/[\s,·/\-–]+/);
  const fromTitle = raw.map((x) => SERIES_ALIAS[x]).filter(Boolean);
  const all = [...new Set([...fromTracks, ...fromTitle])];
  return SERIES_ORDER.filter((s) => all.includes(s));
}

export function seriesText(series: string[], ht: boolean): string {
  if (!series.length) return '';
  return `${ht ? 'Seri' : series.length > 1 ? 'Séries' : 'Série'} ${series.join(', ')}`;
}

/** A percentage as a mark out of 20, French decimal comma ("14,5"). */
export function on20(pct: number): string {
  const v = Math.round((pct / 5) * 10) / 10;
  return String(v).replace('.', ',');
}

export function scoreTone(pct: number | null | undefined): 'ok' | 'warn' | 'bad' | '' {
  if (typeof pct !== 'number') return '';
  return pct >= 60 ? 'ok' : pct >= 40 ? 'warn' : 'bad';
}

/** "Bac 2025", "9ᵉ AF 2025", or just the year for université papers. */
export function yearHeading(rawLevel: string, year: string, ht: boolean): string {
  if (!/^\d{4}$/.test(year)) return year;
  if (rawLevel === 'baccalaureat') return `${ht ? 'Bak' : 'Bac'} ${year}`;
  if (rawLevel === '9eme_af') return `${ht ? '9yèm AF' : '9ᵉ AF'} ${year}`;
  return year;
}
