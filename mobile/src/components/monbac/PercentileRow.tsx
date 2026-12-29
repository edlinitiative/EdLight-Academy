/**
 * Top X % on a Mon Bac subject page (SPEC-PERCENTILE §6): one row under the
 * hero, nothing else.
 *
 *   👥 Top 10 %                 Users 20, title 17 ink
 *      parmi 63 élèves SMP      meta 15 muted
 *
 * Below the top half, or before any group reaches 50 students (the dark
 * launch), the student's own gain instead ("+6 pts en 30 j") when it is true,
 * else nothing. Never red, never a rank number, never a placeholder.
 *
 * `hideProgress`: the subject page's hero already shows its 30-day change, so
 * the page passes it to keep only the rank (no second "+6").
 */
import React from 'react';
import { View } from 'react-native';
import { TrendingUp, Users } from 'lucide-react-native';
import { ValueRow } from '../bd';
import { usePercentile } from '../../hooks/usePercentile';

export default function PercentileRow({ subject, hideProgress = false }: { subject: string; hideProgress?: boolean }) {
  const p = usePercentile()(subject);
  if (!p || (hideProgress && p.view.kind === 'progress')) return null;
  return (
    // ValueRow only labels pressable rows: the wrapper speaks the row as one.
    <View accessible accessibilityLabel={p.label.spoken} style={{ marginTop: 8 }}>
      <ValueRow
        icon={p.view.kind === 'top' ? Users : TrendingUp}
        title={p.label.value}
        subtitle={p.label.meta || undefined}
        last
        style={{ paddingVertical: 10, minHeight: 52 }}
      />
    </View>
  );
}

/** The Ma progression row's meta suffix ("Top 10 %", "+6 pts en 30 j"), '' when nothing is shown. */
export function usePercentileSuffix(): (subject: string) => string {
  const of = usePercentile();
  return (subject: string) => of(subject)?.label.value ?? '';
}
