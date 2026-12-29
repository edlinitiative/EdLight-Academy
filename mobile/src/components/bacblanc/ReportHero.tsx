/**
 * The Bac blanc's one tonal block (≈ 100pt), two modes:
 *   count     Épreuves                 ⧗ 5 j       (hub; report without a moyenne: "4 / 11 matières")
 *             4 / 11
 *             ▬▬▬▬▬▬▬▬
 *   moyenne   9 / 11 matières / sans Français   ↑ 2
 *             ≈ 12 /20               Objectif 14
 *             ▬▬▬▬▬▬▬▬▬▬|▬▬▬
 *             dont 212 pts corrigés par IA        (OWNER DECISION: AI points count, and we say so)
 */
import React from 'react';
import { View, Text } from 'react-native';
import { Hourglass } from 'lucide-react-native';
import { useTheme, fonts } from '../../theme/theme';
import { HeroBlock, StatNumber, Label, Meter, META_SEP } from '../bd';
import type { HeroView } from './types';
import { withoutLabel } from './format';
import { Delta } from './PaperRow';
import Icon from '../ui/Icon';

type T = (fr: string, ht: string) => string;

export default function ReportHero({ hero, t, daysLeft, report }: {
  hero: HeroView;
  t: T;
  /** Hub: days left in the 7-day window (hourglass on the label line). */
  daysLeft?: number | null;
  /** Report (session closed): the count mode reads "x / 11 matières". */
  report?: boolean;
}) {
  const { colors } = useTheme();
  const days = daysLeft != null && daysLeft >= 0 ? (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
      <Icon as={Hourglass} color={colors.muted} size="sm" />
      <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] }}>{`${daysLeft} j`}</Text>
    </View>
  ) : null;

  if (hero.kind === 'count') {
    const pct = hero.total > 0 ? Math.round((hero.done / hero.total) * 100) : 0;
    const unit = report ? t(` / ${hero.total} matières`, ` / ${hero.total} matyè`) : ` / ${hero.total}`;
    const a11y = [
      report ? t(`${hero.done} matières notées sur ${hero.total}`, `${hero.done} matyè ki gen nòt sou ${hero.total}`)
        : t(`${hero.done} épreuves rendues sur ${hero.total}`, `${hero.done} eprèv remèt sou ${hero.total}`),
      daysLeft != null ? t(`${daysLeft} jours restants`, `${daysLeft} jou ki rete`) : '',
    ].filter(Boolean).join(', ');
    return (
      <HeroBlock accessibilityLabel={a11y} style={{ paddingVertical: 12, paddingHorizontal: 16 }}>
        {!report ? (
          <View style={{ flexDirection: 'row', alignItems: 'center' }}>
            <Label style={{ flex: 1 }}>{t('Épreuves', 'Eprèv')}</Label>
            {days}
          </View>
        ) : null}
        <Text style={{ marginTop: 2 }}>
          <StatNumber value={hero.done} size={28} />
          <Text style={{ fontFamily: fonts.regular, fontSize: 15, color: colors.muted, fontVariant: ['tabular-nums'] }}>{unit}</Text>
        </Text>
        <Meter value={pct} height={4} style={{ marginTop: 8 }} />
      </HeroBlock>
    );
  }

  const without = withoutLabel(hero.excluded, t);
  const countLine = [t(`${hero.noted} / ${hero.total} matières`, `${hero.noted} / ${hero.total} matyè`), without].filter(Boolean).join(META_SEP);
  const ai = hero.aiPoints && hero.aiPoints > 0
    ? t(`dont ${Math.round(hero.aiPoints)} pts corrigés par IA`, `ladan yo ${Math.round(hero.aiPoints)} pwen IA korije`) : '';
  const a11y = [
    t(`Moyenne estimée environ ${hero.value} sur 20`, `Mwayèn estime anviwon ${hero.value} sou 20`),
    hero.target20 != null ? t(`objectif ${hero.target20}`, `objektif ${hero.target20}`) : '',
    hero.delta ? (hero.delta > 0 ? t(`plus ${hero.delta} depuis le dernier`, `plis ${hero.delta} depi dènye a`) : t(`moins ${-hero.delta} depuis le dernier`, `mwens ${-hero.delta} depi dènye a`)) : '',
    countLine, ai,
  ].filter(Boolean).join(', ');
  return (
    <HeroBlock accessibilityLabel={a11y} style={{ paddingVertical: ai ? 10 : 12, paddingHorizontal: 16 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Label style={{ flex: 1 }}>{countLine}</Label>
        {hero.delta ? <Delta value={hero.delta} t={t} /> : days}
      </View>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 10, marginTop: 2 }}>
        <Text style={{ flex: 1 }}>
          <Text style={{ fontFamily: fonts.regular, fontSize: 17, color: colors.muted }}>{'≈ '}</Text>
          <StatNumber value={hero.value} size={28} />
          <Text style={{ fontFamily: fonts.regular, fontSize: 15, color: colors.muted }}>{' /20'}</Text>
        </Text>
        {hero.target20 != null ? <Label tone="accent">{t(`Objectif ${hero.target20}`, `Objektif ${hero.target20}`)}</Label> : null}
      </View>
      <Meter value={hero.value * 5} target={hero.target20 != null ? hero.target20 * 5 : undefined} height={4} style={{ marginTop: ai ? 6 : 8 }} />
      {ai ? <Label style={{ marginTop: 4 }}>{ai}</Label> : null}
    </HeroBlock>
  );
}
