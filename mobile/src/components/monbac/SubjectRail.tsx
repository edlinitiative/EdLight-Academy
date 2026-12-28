/**
 * Mon Bac (d), compact: the scope's subjects as a horizontal rail of small
 * tiles (≤ 100pt), about 2.5 visible, snapping tile by tile. Tile (MB2) =
 * icon + "coef 4", name, mark ("≈ 12 /20" with ≥ 20 answers, else "≈ 62 %",
 * muted beside a /20 hero (MB4), else the paper count) with its bar, then one status word: amber dot +
 * "1 à travailler" / "À vérifier" when there is work, "À jour" only at the
 * objectif, else nothing. The R18 order never reshuffles.
 */
import React from 'react';
import { View, Text, ScrollView, useWindowDimensions } from 'react-native';
import { useTheme, fonts, CORNER } from '../../theme/theme';
import { Press, MiniBar } from '../bd';
import { subjectIcon } from '../../utils/subjectIcon';
import { subjectDisplayName } from '../../utils/examUtils';
import { tileValue, subjectStatus } from './monBacView';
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

export default function SubjectRail({ subjects, mode, target20, targetPct, t, onOpen, onAll, width }: {
  subjects: SubjectRow[];
  mode: 'estimate' | 'readiness' | 'none';
  /** The student's objectif, for "À jour" (only when the mark reaches it). */
  target20: number | null;
  targetPct: number;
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
          const mutedPct = (x: { unit: string }) => mode === 'estimate' && x.unit === ' %';
          // MB2 (7): a word only when it means something: amber "1 à travailler" /
          // "À vérifier", or a quiet "À jour" once the mark reaches the objectif.
          const status = subjectStatus(s, target20, targetPct, mode, t);
          const coef = s.coef ? t(`coef ${s.coef}`, `koef ${s.coef}`) : '';
          const papers = t(`${s.papers} sujet${s.papers === 1 ? '' : 's'}`, `${s.papers} sijè`);
          return (
            <Press
              key={s.subject}
              onPress={() => onOpen(s.subject)}
              accessibilityRole="button"
              accessibilityLabel={[name, coef, v ? v.spoken : papers, status?.word].filter(Boolean).join(', ')}
              style={({ pressed }) => ({
                width: tileW, height: 100, borderRadius: CORNER, backgroundColor: colors.surface,
                paddingHorizontal: 12, paddingTop: 10, paddingBottom: 8,
                opacity: pressed ? 0.7 : 1,
              })}
            >
              {/* Fixed rows, so every name sits on the same line whatever the tile holds. */}
              <View style={{ height: 20, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
                <Icon color={colors.azure} size={20} strokeWidth={1.75} />
                {coef ? <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{coef}</Text> : null}
              </View>
              <Text numberOfLines={1} style={{ marginTop: 2, height: 20, fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, letterSpacing: -0.1, color: colors.ink }}>{name}</Text>
              <View style={{ height: 22, flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                {v ? (
                  <>
                    <Text numberOfLines={1} style={{ fontVariant: ['tabular-nums'] }}>
                      {/* MB4 (3): beside a /20 hero a % below the 20-answer gate is muted,
                          so the bar carries it and only /20 marks read as marks. */}
                      <Text style={{ fontFamily: mutedPct(v) ? fonts.medium : fonts.numeral, fontSize: mutedPct(v) ? 15 : 17, color: mutedPct(v) ? colors.muted : colors.ink }}>{v.value}</Text>
                      <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted }}>{v.unit}</Text>
                    </Text>
                    <MiniBar value={v.bar} onSurface style={{ flex: 1 }} />
                  </>
                ) : (
                  <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] }}>{papers}</Text>
                )}
              </View>
              <View style={{ height: 18, flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                {status ? (
                  <>
                    {status.tone === 'warn' ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.warn }} /> : null}
                    <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{status.word}</Text>
                  </>
                ) : null}
              </View>
            </Press>
          );
        })}
      </ScrollView>
    </View>
  );
}
