/**
 * Mon Bac (a): where the student stands. One tonal block, three modes chosen
 * by useMonBac (utils/monBac standingOf):
 *   estimate   ≈ 12 /20, Mon niveau / sans Français, objectif = Note visée
 *   readiness  62 %, Mon niveau, objectif = Note visée × 5
 *   countdown  182 j, Avant le Bac (no data yet)
 * Mode none renders nothing. Tap → Ma progression. Design pack (04-examens
 * "Mon objectif bac"): one quiet fill, accent meta line, the number, the
 * objectif / days line, the meter. No drawing: the number is the hero and
 * the Tes objectifs tile above already shows the exam's art.
 */
import React from 'react';
import { View, Text } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import { useTheme, fonts } from '../../theme/theme';
import { StatNumber, Meter, quietGrey, META_SEP } from '../bd';
import { PackCard } from '../pack/PackKit';
import { subjectDisplayName } from '../../utils/examUtils';
import type { MonBac } from '../../hooks/useMonBac';
import { levelLabel } from '../../utils/monBac';
import Icon from '../ui/Icon';

type Standing = MonBac['standing'];

export default function StandingBlock({ standing, kind, t, onPress, sessionYear, hideDays }: {
  standing: Standing;
  kind: 'bac' | '9e' | 'concours';
  t: (fr: string, ht: string) => string;
  onPress?: () => void;
  /** "Session 2027" over the countdown (design pack's meta, sentence case). */
  sessionYear?: number | null;
  /** The page header already says the days left (Examens): don't repeat the number. */
  hideDays?: boolean;
}) {
  const { colors, isDark } = useTheme();
  const { mode, daysLeft } = standing;
  if (mode === 'none') return null;

  // MB2 (3): one name for this number everywhere (Home, Mon Bac, Profil).
  const label = mode === 'estimate' || mode === 'readiness'
    ? levelLabel(t)
    : kind === '9e' ? t('Avant le 9ᵉ AF', 'Anvan 9yèm AF') : kind === 'concours' ? t('Avant le concours', 'Anvan konkou a') : t('Avant le Bac', 'Anvan Bak la');

  // Meter: the number and its objectif on one 0–100 line.
  const meterValue = mode === 'estimate' && standing.estimate20 != null ? standing.estimate20 * 5
    : mode === 'readiness' && standing.pct != null ? standing.pct : null;
  const meterTarget = mode === 'estimate' && standing.target20 != null ? standing.target20 * 5 : standing.targetPct;
  const objectif = mode === 'estimate'
    // No Note visée yet: the marker's default (80 → 16/20), so the label matches the line.
    ? (standing.target20 ?? Math.round(standing.targetPct / 5))
    : mode === 'readiness' ? standing.targetPct : null;
  // The one allowed caption: the honest limit of the /20 (no Bac Français paper).
  const without = mode === 'estimate' && standing.excluded.length > 0
    ? t(`sans ${standing.excluded.map(subjectDisplayName).join(', ')}`, `san ${standing.excluded.map(htSubject).join(', ')}`)
    : '';

  const a11y = [
    label,
    mode === 'estimate' ? t(`environ ${standing.estimate20} sur 20`, `anviwon ${standing.estimate20} sou 20`)
      : mode === 'readiness' ? t(`environ ${standing.pct} %`, `anviwon ${standing.pct} %`)
        : t(`${daysLeft} jours`, `${daysLeft} jou`),
    objectif != null ? t(`objectif ${objectif}`, `objektif ${objectif}`) : '',
    without,
    mode !== 'countdown' && daysLeft != null ? t(`${daysLeft} jours avant l’examen`, `${daysLeft} jou anvan egzamen an`) : '',
  ].filter(Boolean).join(', ');

  const days = !hideDays && mode !== 'countdown' && daysLeft != null ? t(`${daysLeft} j avant l’examen`, `${daysLeft} j anvan egzamen an`) : '';
  return (
    <PackCard onPress={onPress} accessibilityLabel={a11y} testID="standing-block" style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
      <View style={{ flex: 1, minWidth: 0 }}>
        {/* Sentence-case meta in the accent (no caps kicker); the one allowed caption rides on it. */}
        <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.azure }}>
          {mode === 'countdown' ? (sessionYear ? t(`Session ${sessionYear}`, `Sesyon ${sessionYear}`) : label) : without ? `${label}${META_SEP}${without}` : label}
        </Text>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', marginTop: 2 }}>
          {mode === 'estimate' ? (
            <Text>
              <Text style={{ fontFamily: fonts.heading, fontSize: 20, color: colors.muted }}>{'≈ '}</Text>
              <StatNumber value={standing.estimate20 ?? ''} size={28} />
              <Text style={{ fontFamily: fonts.regular, fontSize: 15, color: colors.muted }}>{' /20'}</Text>
            </Text>
          ) : mode === 'readiness' ? (
            // MB4 (3): "≈" on every level, % too.
            <Text>
              <Text style={{ fontFamily: fonts.heading, fontSize: 20, color: colors.muted }}>{'≈ '}</Text>
              <StatNumber value={standing.pct ?? ''} unit="%" size={28} />
            </Text>
          ) : (
            <Text>
              <StatNumber value={daysLeft ?? ''} unit=" j" size={28} />
              <Text style={{ fontFamily: fonts.regular, fontSize: 15, color: colors.muted }}>{`  ${label.toLowerCase()}`}</Text>
            </Text>
          )}
        </View>
        {objectif != null || days ? (
          <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] }}>
            {[objectif != null ? t(`Objectif ${objectif}`, `Objektif ${objectif}`) : '', days].filter(Boolean).join(META_SEP)}
          </Text>
        ) : null}
        {meterValue != null ? <Meter value={meterValue} target={meterTarget} height={5} style={{ marginTop: 10 }} /> : null}
      </View>
      {onPress ? <Icon as={ChevronRight} color={quietGrey(isDark)} size="md" style={{ marginLeft: -4 }} /> : null}
    </PackCard>
  );
}

function htSubject(s: string): string {
  return s === 'Français' ? 'Fransè' : subjectDisplayName(s);
}
