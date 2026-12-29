/**
 * MB4 (2) "one today": ONE focus for the day, derived from the set that was
 * actually built (else the plan's targets), so Home's "Aujourd'hui" tag,
 * Mon Bac's today line and Home's done day all tell the same story.
 *
 *   diagnostic  before / during "Mesurer mon niveau"
 *   chapter     today's set works on ONE chapter: the diagnostic day's weak
 *               set, or a daily whose questions are all one chapter. The
 *               label is the chapter ("Nombres complexes").
 *   mix         an interleaved daily: "Économie + 2 matières"; `chapterIds`
 *               are the chapters in today's set (Home tags those, or none)
 *   exam        an Examen blanc / Bac blanc day
 *   done        today's item is finished; keeps what today was about
 *   none        nothing known yet
 *
 * Pure (hooks/useTodayFocus composes useToday + useDailyMix).
 */
import type { Today } from './today';
import { dailyMixLabel } from './today';
import { subjectLabel } from './subjectName';

type T = (fr: string, ht: string) => string;

export type TodayFocusKind = 'diagnostic' | 'chapter' | 'mix' | 'exam' | 'done' | 'none';
export type TodayFocus = {
  kind: TodayFocusKind;
  /** The one chapter ('chapter', or 'done' after a one-chapter day). */
  chapterId: string | null;
  title: string | null;
  subject: string | null;
  /** Today's set's subjects, lead first. */
  subjects: string[];
  /** The chapters in today's set (built paper's tags, else the plan's targets). */
  chapterIds: string[];
  /** The set exists (built paper / weak set), not only planned. */
  built: boolean;
  /** THE today line: the chapter, "Économie + 2 matières", "Mesurer mon niveau", "Examen blanc"; '' when unknown. */
  label: string;
};

export type FocusMix = {
  /** Today's plan subject (practice day), else null. */
  lead: string | null;
  subjects: string[];
  chapterIds: string[];
  built: boolean;
};

const NONE: TodayFocus = { kind: 'none', chapterId: null, title: null, subject: null, subjects: [], chapterIds: [], built: false, label: '' };

export function resolveTodayFocus(input: {
  today: Pick<Today, 'kind' | 'title' | 'start' | 'variant'> | null | undefined;
  mix?: FocusMix | null;
  /** The diagnostic day's weak-set target (summary weakest[0] / verify[0]) when today is that day, for the done state. */
  diagnosticTarget?: { chapterId?: string | null; subject?: string | null; title?: string | null } | null;
  titleOf?: (chapterId: string) => string | null | undefined;
  t?: T;
  nameOf?: (s: string) => string;
}): TodayFocus {
  const { today, mix, diagnosticTarget, titleOf, t = (fr) => fr, nameOf = subjectLabel } = input;
  if (!today) return NONE;
  if (today.kind === 'diagnostic' || today.kind === 'diagnostic-resume') {
    return { ...NONE, kind: 'diagnostic', label: today.title };
  }
  if (today.start.action === 'weak-set') {
    const s = today.start;
    const chapterId = s.chapterId ?? null;
    return {
      kind: 'chapter', chapterId, title: s.title, subject: s.subject ?? null,
      subjects: s.subject ? [s.subject] : [], chapterIds: chapterId ? [chapterId] : [], built: true, label: s.title,
    };
  }
  if (today.kind === 'daily' && today.variant && today.variant !== 'practice') {
    return { ...NONE, kind: 'exam', label: today.title };
  }
  const fromMix = (): Omit<TodayFocus, 'kind'> => {
    const subjects = Array.from(new Set((mix?.subjects ?? []).filter(Boolean)));
    const chapterIds = Array.from(new Set((mix?.chapterIds ?? []).filter(Boolean)));
    const lead = mix?.lead ?? subjects[0] ?? null;
    if (chapterIds.length === 1) {
      const title = String(titleOf?.(chapterIds[0]) ?? '').trim() || null;
      if (title) return { chapterId: chapterIds[0], title, subject: lead, subjects, chapterIds, built: !!mix?.built, label: title };
    }
    return { chapterId: null, title: null, subject: lead, subjects, chapterIds, built: !!mix?.built, label: dailyMixLabel(lead, subjects, t, nameOf) };
  };
  if (today.kind === 'done') {
    const d = diagnosticTarget;
    if (d && (d.chapterId || d.title)) {
      const title = String(d.title ?? '').trim() || String(titleOf?.(String(d.chapterId)) ?? '').trim() || null;
      return {
        kind: 'done', chapterId: d.chapterId ?? null, title, subject: d.subject ?? null,
        subjects: d.subject ? [d.subject] : [], chapterIds: d.chapterId ? [d.chapterId] : [], built: true, label: title ?? '',
      };
    }
    return { kind: 'done', ...fromMix() };
  }
  const f = fromMix();
  return { kind: f.chapterId ? 'chapter' : f.subjects.length ? 'mix' : 'none', ...f };
}

/**
 * Home's "Aujourd'hui" tag: the row is (in) today's set. A one-chapter day
 * tags that chapter; a mixed day tags the listed chapters that are in the
 * set (possibly none); other days tag nothing.
 */
export function isTodayChapter(focus: TodayFocus | null | undefined, row: { chapterId?: string | null; title?: string | null }): boolean {
  if (!focus) return false;
  if (focus.kind === 'chapter') {
    return (!!row.chapterId && row.chapterId === focus.chapterId) || (!!row.title && !!focus.title && row.title === focus.title);
  }
  if (focus.kind === 'mix') return !!row.chapterId && focus.chapterIds.includes(row.chapterId);
  return false;
}
