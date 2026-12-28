/**
 * Mon Bac (a): where the student stands. One tonal block, three modes chosen
 * by useMonBac (utils/monBac standingOf):
 *   estimate   ≈ 12 /20, Mon niveau / sans Français, objectif = Note visée
 *   readiness  62 %, Mon niveau, objectif = Note visée × 5
 *   countdown  182 j, Avant le Bac (no data yet)
 * Mode none renders nothing. ≤ 96pt tall. Tap → Ma progression.
 */
import React from 'react';
import { View, Text } from 'react-native';
import { Hourglass, ChevronRight } from 'lucide-react-native';
import { useTheme, fonts } from '../../theme/theme';
import { HeroBlock, StatNumber, Label, Meter, quietGrey, META_SEP } from '../bd';
import { subjectDisplayName } from '../../utils/examUtils';
import type { MonBac } from '../../hooks/useMonBac';
import { levelLabel } from '../../utils/monBac';

type Standing = MonBac['standing'];

export default function StandingBlock({ standing, kind, t, onPress }: {
  standing: Standing;
  kind: 'bac' | '9e' | 'concours';
  t: (fr: string, ht: string) => string;
  onPress?: () => void;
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

  return (
    <HeroBlock onPress={onPress} accessibilityLabel={a11y} style={{ paddingVertical: 12, paddingHorizontal: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center' }}>
        {/* The one allowed caption rides on the label line, so the block stays ≤ 96pt. */}
        <Label style={{ flex: 1 }} >{without ? `${label}${META_SEP}${without}` : label}</Label>
        {mode !== 'countdown' && daysLeft != null ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Hourglass color={colors.muted} size={15} strokeWidth={1.75} />
            <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.muted, fontVariant: ['tabular-nums'] }}>{`${daysLeft} j`}</Text>
          </View>
        ) : null}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 2 }}>
        {mode === 'estimate' ? (
          <Text style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.heading, fontSize: 22, color: colors.muted }}>{'≈ '}</Text>
            <StatNumber value={standing.estimate20 ?? ''} size={34} />
            <Text style={{ fontFamily: fonts.regular, fontSize: 17, color: colors.muted }}>{' /20'}</Text>
          </Text>
        ) : mode === 'readiness' ? (
          // MB4 (3): "≈" on every level, % too.
          <Text style={{ flex: 1 }}>
            <Text style={{ fontFamily: fonts.heading, fontSize: 22, color: colors.muted }}>{'≈ '}</Text>
            <StatNumber value={standing.pct ?? ''} unit="%" size={34} />
          </Text>
        ) : (
          <StatNumber value={daysLeft ?? ''} unit=" j" size={34} style={{ flex: 1 }} />
        )}
        {objectif != null ? <Label tone="accent">{t(`Objectif ${objectif}`, `Objektif ${objectif}`)}</Label> : null}
        {onPress ? <ChevronRight color={quietGrey(isDark)} size={18} strokeWidth={2} style={{ alignSelf: 'center' }} /> : null}
      </View>
      {meterValue != null ? <Meter value={meterValue} target={meterTarget} height={4} style={{ marginTop: 8 }} /> : null}
    </HeroBlock>
  );
}

function htSubject(s: string): string {
  return s === 'Français' ? 'Fransè' : subjectDisplayName(s);
}
