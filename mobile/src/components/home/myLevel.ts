/**
 * ONE level (P4-R4 lead decision): Accueil and Examens show the same
 * level from this selector (owner 2026-12-29: visible label just "Niveau" +
 * the number, "Niveau 11" with a quiet "/20"; "estimé" and "hors français"
 * live in the spoken label only), so one screen never shows "11/20"
 * while the other offers "Mesurer mon niveau".
 *
 *   1. Mon Bac's standing in estimate mode   "11/20"   (source 'estimate')
 *   2. Mon Bac's standing in readiness mode  "51 %"    (source 'readiness')
 *   3. a completed diagnostic                "11/20"   (source 'diagnostic')
 *      A done diagnostic IS a measure: no "Mesurer mon niveau" once it exists.
 *   else null (not measured yet).
 *
 * No "≈" in `text`: the label already says "estimé" (both R4 reviews: two
 * hedges). `spoken` reads "environ 11 sur 20".
 */
import { useDiagnosticSummary, type DiagnosticSummary } from '../../utils/diagnosticSummary';
import { subjectLabel } from '../../utils/subjectName';

type T = (fr: string, ht: string) => string;

export type MyLevel = {
  source: 'estimate' | 'readiness' | 'diagnostic';
  value: number;
  unit: '/20' | '%';
  /** "11/20" or "51 %" (no ≈). */
  text: string;
  /** The number alone ("11", "51") and its quiet unit ("/20", " %"), for "Niveau 11 /20". */
  number: string;
  unitText: string;
  /** "Niveau" (Kreyòl: "Nivo"). No "estimé" in the visible label. */
  label: string;
  /** "hors français" when the /20 leaves a subject out (estimate mode only), else null. */
  without: string | null;
  /** Screen reader: "Niveau estimé, environ 11 sur 20, hors français". */
  spoken: string;
};

export type LevelStanding = { mode: string; estimate20?: number | null; pct?: number | null; excluded?: readonly string[] | null };

export function myLevel(input: {
  standing: LevelStanding | null | undefined;
  summary: Pick<DiagnosticSummary, 'estimate20'> | null | undefined;
  t: T;
  nameOf?: (subject: string) => string;
}): MyLevel | null {
  const { standing, summary, t } = input;
  const nameOf = input.nameOf ?? subjectLabel;
  const label = t('Niveau', 'Nivo');
  // The nuance the visible label dropped stays for VoiceOver.
  const spokenLabel = t('Niveau estimé', 'Nivo estime');
  const of20 = (v: number, source: MyLevel['source'], without: string | null): MyLevel => ({
    source, value: v, unit: '/20', text: `${v}/20`, number: String(v), unitText: '/20', label, without,
    spoken: [spokenLabel, t(`environ ${v} sur 20`, `anviwon ${v} sou 20`), without].filter(Boolean).join(', '),
  });
  const ok = (n: unknown): n is number => typeof n === 'number' && Number.isFinite(n);

  if (standing?.mode === 'estimate' && ok(standing.estimate20)) {
    const ex = (standing.excluded ?? []).filter(Boolean);
    const ht = t('fr', 'ht') === 'ht';
    const without = ex.length
      ? t(`hors ${ex.map((x) => nameOf(x).toLowerCase()).join(', ')}`, `san ${ex.map((x) => (ht && x === 'Français' ? 'fransè' : nameOf(x).toLowerCase())).join(', ')}`)
      : null;
    return of20(standing.estimate20, 'estimate', without);
  }
  if (standing?.mode === 'readiness' && ok(standing.pct)) {
    const p = Math.round(standing.pct);
    return { source: 'readiness', value: p, unit: '%', text: `${p} %`, number: String(p), unitText: ' %', label, without: null, spoken: `${spokenLabel}, ${t(`environ ${p} pour cent`, `anviwon ${p} pousan`)}` };
  }
  if (ok(summary?.estimate20)) return of20(summary!.estimate20 as number, 'diagnostic', null);
  return null;
}

/** The hook form: the screen passes its own standing (useMonBac().standing); the diagnostic summary is read here. */
export function useMyLevel(standing: LevelStanding | null | undefined, t: T, nameOf?: (subject: string) => string): MyLevel | null {
  const { summary } = useDiagnosticSummary();
  return myLevel({ standing, summary, t, nameOf });
}
