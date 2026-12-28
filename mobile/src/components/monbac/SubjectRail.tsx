/**
 * Mon Bac (d), compact: the scope's subjects as a horizontal rail of small
 * tiles (≤ 100pt), about 2.5 visible, snapping tile by tile. Tile = subject
 * icon + status dot, name, value ("12 /20" in estimate mode, "62 %" in
 * readiness mode, the paper count when unmeasured) and "coef 4". The R18
 * coefficient order never reshuffles. "Tout voir" (muted) opens the full list.
 */
import React from 'react';
import { View, Text, ScrollView, useWindowDimensions } from 'react-native';
import { useTheme, fonts, CORNER } from '../../theme/theme';
import { Press, MiniBar } from '../bd';
import { subjectIcon } from '../../utils/subjectIcon';
import { subjectDisplayName } from '../../utils/examUtils';
import { tileValue, tileStatus } from './monBacView';
import type { MonBac } from '../../hooks/useMonBac';

type SubjectRow = MonBac['subjects'][number];

const GUTTER = 20;
const GAP = 10;
/** Visible tiles at rest: two and a half, so the rail reads as scrollable. */
const VISIBLE = 2.5;

/** Section title 20 + a quiet muted link on the right (not the azure TextLink). */
export function RailHeader({ title, action, onAction, actionLabel }: { title: string; action?: string; onAction?: () => void; actionLabel?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', marginTop: 28, marginBottom: 8 }}>
      <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 20, lineHeight: 26, letterSpacing: -0.4, color: colors.ink }}>{title}</Text>
      {action && onAction ? (
        <Press onPress={onAction} accessibilityRole="button" accessibilityLabel={actionLabel ?? action} hitSlop={{ top: 6, bottom: 6, left: 10, right: 10 }}
          style={({ pressed }) => ({ minHeight: 44, justifyContent: 'center', opacity: pressed ? 0.55 : 1 })}>
          <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: colors.muted }}>{action}</Text>
        </Press>
      ) : null}
    </View>
  );
}

export default function SubjectRail({ subjects, mode, t, onOpen, onAll, width }: {
  subjects: SubjectRow[];
  mode: 'estimate' | 'readiness' | 'none';
  t: (fr: string, ht: string) => string;
  onOpen: (subject: string) => void;
  onAll: () => void;
  /** Width of the page column (the centred column on iPad); defaults to the window. */
  width?: number;
}) {
  const { colors } = useTheme();
  const win = useWindowDimensions();
  if (subjects.length === 0) return null;
  const column = Math.min(width ?? win.width, win.width);
  const tileW = Math.floor((column - GUTTER - GAP * 2) / VISIBLE);

  return (
    <View>
      <View style={{ paddingHorizontal: GUTTER }}>
        <RailHeader title={t('Matières', 'Matyè')} action={t('Tout voir', 'Wè tout')} onAction={onAll}
          actionLabel={t(`Voir les ${subjects.length} matières`, `Wè ${subjects.length} matyè yo`)} />
      </View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        snapToInterval={tileW + GAP}
        snapToAlignment="start"
        decelerationRate="fast"
        contentContainerStyle={{ paddingHorizontal: GUTTER, gap: GAP }}
        accessibilityLabel={t('Matières', 'Matyè')}
      >
        {subjects.map((s) => {
          const name = subjectDisplayName(s.subject);
          const Icon = subjectIcon(s.subject);
          const v = tileValue(s, mode);
          const status = tileStatus(s, mode);
          const coef = s.coef ? t(`coef ${s.coef}`, `koef ${s.coef}`) : '';
          const papers = t(`${s.papers} sujet${s.papers === 1 ? '' : 's'}`, `${s.papers} sijè`);
          const statusWord = status === 'warn'
            ? (s.weak > 0 ? t(`${s.weak} à travailler`, `${s.weak} pou travay`) : t(`${s.verify} à vérifier`, `${s.verify} pou verifye`))
            : status === 'ok' ? t('À jour', 'Ajou') : '';
          return (
            <Press
              key={s.subject}
              onPress={() => onOpen(s.subject)}
              accessibilityRole="button"
              accessibilityLabel={[
                name, coef,
                v ? (v.unit === ' /20' ? t(`${v.value} sur 20`, `${v.value} sou 20`) : `${v.value} %`) : papers,
                statusWord,
              ].filter(Boolean).join(', ')}
              style={({ pressed }) => ({
                width: tileW, height: 96, borderRadius: CORNER, backgroundColor: colors.surface,
                paddingHorizontal: 12, paddingTop: 12, paddingBottom: 10, justifyContent: 'space-between',
                opacity: pressed ? 0.7 : 1,
              })}
            >
              <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Icon color={colors.azure} size={20} strokeWidth={1.75} />
                {status ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: status === 'warn' ? colors.warn : colors.success }} /> : null}
              </View>
              <Text numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, letterSpacing: -0.1, color: colors.ink }}>{name}</Text>
              <View>
                <View style={{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between', gap: 6 }}>
                  {v ? (
                    <Text numberOfLines={1} style={{ fontVariant: ['tabular-nums'] }}>
                      <Text style={{ fontFamily: fonts.numeral, fontSize: 17, color: colors.ink }}>{v.value}</Text>
                      <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted }}>{v.unit}</Text>
                    </Text>
                  ) : (
                    <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] }}>{papers}</Text>
                  )}
                  {coef ? <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{coef}</Text> : null}
                </View>
                {v ? <MiniBar value={v.bar} onSurface style={{ marginTop: 4 }} /> : null}
              </View>
            </Press>
          );
        })}
      </ScrollView>
    </View>
  );
}
