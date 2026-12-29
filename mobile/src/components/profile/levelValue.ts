/**
 * "Mon niveau" (Profil, Home's result hero). R20: one student, one level,
 * one unit:
 *
 *   Mon Bac estimate    "≈ 12/20" whenever Mon Bac's hero is in estimate
 *                       mode (useMonBacCore().standing, the same gate), so
 *                       Home, Profil and Mon Bac show one number
 *   readiness           the live readiness % ("≈ 51 %", MB4), the same number as
 *                       Examens' "Prêt pour le Bac", on the diagnostic's day
 *                       too (it is computed from the diagnostic's answers)
 *   no readiness        the diagnostic's estimate ("≈ 11/20"); after its day
 *                       dated ("≈ 11/20 / 28 déc."), so a frozen day-1 number
 *                       never reads as today's
 *
 * Pure: the screen passes the stored summary, useReadiness's figures and
 * Mon Bac's standing.
 */
import { estimateLabel, isDiagnosticDay, type DiagnosticSummary } from '../../utils/diagnosticSummary';
import { formatPercent } from '../../utils/percent';

const MONTHS_FR = ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'];
const MONTHS_HT = ['jan.', 'fev.', 'mas', 'avr.', 'me', 'jen', 'jiy.', 'out', 'sept.', 'okt.', 'nov.', 'des.'];

export type LevelValue = {
  source: 'diagnostic' | 'readiness' | 'estimate';
  /** The /20 behind an 'estimate' value. */
  estimate20?: number;
  /** The row's value. */
  value: string;
  /** What a screen reader says after "Mon niveau". */
  spoken: string;
};

export function profileLevel(input: {
  summary: Pick<DiagnosticSummary, 'estimate20' | 'weighted' | 'at'> | null | undefined;
  readiness: { hasData: boolean; overall: number | null | undefined } | null | undefined;
  /** Mon Bac's hero (useMonBacCore().standing): its /20 wins in estimate mode. */
  standing?: { mode: string; estimate20?: number | null } | null;
  ht?: boolean;
  now?: number;
}): LevelValue | null {
  const { summary, readiness, ht } = input;
  const now = input.now ?? Date.now();
  const tr = (fr: string, h: string) => (ht ? h : fr);
  const resultDay = !!summary && isDiagnosticDay(summary, now);
  const pct = readiness?.hasData && Number.isFinite(Number(readiness.overall)) ? Math.round(Number(readiness.overall)) : null;
  const estimate = estimateLabel(summary ?? null, ht);
  const e20 = summary?.estimate20;
  const spokenEstimate = typeof e20 === 'number'
    ? (summary?.weighted ? tr(`environ ${e20} sur 20`, `anviwon ${e20} sou 20`) : tr(`${e20} sur 20 justes`, `${e20} sou 20 bon`))
    : '';

  const s20 = input.standing?.mode === 'estimate' ? input.standing.estimate20 : null;
  if (typeof s20 === 'number' && Number.isFinite(s20)) {
    return { source: 'estimate', estimate20: s20, value: `≈ ${s20}/20`, spoken: tr(`environ ${s20} sur 20`, `anviwon ${s20} sou 20`) };
  }
  if (pct != null) {
    // MB4 (3): every level % is an estimate too: "≈ 61 %".
    return { source: 'readiness', value: `≈ ${formatPercent(pct)}`, spoken: tr(`environ ${pct} pour cent`, `anviwon ${pct} pousan`) };
  }
  if (resultDay && estimate) return { source: 'diagnostic', value: estimate, spoken: spokenEstimate };
  if (estimate && summary) {
    const d = new Date(summary.at);
    const date = `${d.getDate()} ${(ht ? MONTHS_HT : MONTHS_FR)[d.getMonth()]}`;
    return { source: 'diagnostic', value: `${estimate} / ${date}`, spoken: `${spokenEstimate}, ${tr('mesuré le', 'mezire')} ${date}` };
  }
  return null;
}
