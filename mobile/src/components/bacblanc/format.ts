/**
 * Bac blanc display helpers (pure): durations in "2 h 41" / "2 è 41",
 * the paper title "Mathématiques 2024", points "100 pts" / "100 pwen".
 */
import { subjectDisplayName } from '../../utils/examUtils';

type T = (fr: string, ht: string) => string;

/** Minutes → "3 h", "2 h 41", "45 min" (HT "3 è", "2 è 41"). '' for none. */
export function minutesLabel(min: number | null | undefined, t: T): string {
  if (min == null || !Number.isFinite(min) || min <= 0) return '';
  const m = Math.round(min);
  const h = Math.floor(m / 60);
  const r = m % 60;
  if (h === 0) return `${r} min`;
  const hu = t('h', 'è');
  return r === 0 ? `${h} ${hu}` : `${h} ${hu} ${String(r).padStart(2, '0')}`;
}

/** Milliseconds → minutes label, rounded up for time left (never "0 min" while running). */
export function msLabel(ms: number | null | undefined, t: T, roundUp = false): string {
  if (ms == null || !Number.isFinite(ms)) return '';
  const min = roundUp ? Math.max(1, Math.ceil(ms / 60000)) : Math.max(0, Math.round(ms / 60000));
  return minutesLabel(min, t) || (roundUp ? '1 min' : '0 min');
}

export function paperTitle(subject: string, year: number | null | undefined): string {
  return [subjectDisplayName(subject), year ? String(year) : ''].filter(Boolean).join(' ');
}

export function ptsLabel(n: number, t: T): string {
  return t(`${n} pts`, `${n} pwen`);
}

/** "sans Français" (HT "san Fransè"). */
export function withoutLabel(subjects: string[], t: T): string {
  if (!subjects.length) return '';
  const ht = subjects.map((s) => (s === 'Français' ? 'Fransè' : subjectDisplayName(s)));
  return t(`sans ${subjects.map(subjectDisplayName).join(', ')}`, `san ${ht.join(', ')}`);
}

export function shortDate(ms: number, ht: boolean): string {
  try {
    return new Date(ms).toLocaleDateString(ht ? 'fr-HT' : 'fr-FR', { day: 'numeric', month: 'long' });
  } catch {
    return '';
  }
}
