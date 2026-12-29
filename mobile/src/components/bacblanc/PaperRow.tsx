/**
 * One subject of a Bac blanc (hub and report), in every state:
 *   todo       Chimie 2023                         ›   coef 3 / 3 h / 100 pts
 *   running    Physique 2024            ● En cours     coef 4 / reste 1 h 12
 *   done       Mathématiques 2024        14 /20  ↑ 2   coef 5 / 2 h 41 sur 3 h [/ corrigé 62 / 100 pts]
 *   pending    Philosophie 2025                        coef 2 / correction en cours
 *   unmarked   Anglais 2025              Non noté      coef 2 / corrigé 31 / 100 pts
 *   notSat / abandoned / noPaper: muted word, muted icon, not tappable.
 * Subject line icon 20, title 17, meta 15, value 17 + 13. No hairline, no card.
 */
import React from 'react';
import { View, Text, Pressable } from 'react-native';
import { ChevronRight, TrendingUp, TrendingDown } from 'lucide-react-native';
import { useTheme, fonts } from '../../theme/theme';
import { metaLine, quietGrey } from '../bd';
import { subjectIcon } from '../../utils/subjectIcon';
import { useSubjectAccentFn } from '../../theme/subjectAccent';
import { subjectDisplayName } from '../../utils/examUtils';
import type { PaperView } from './types';
import { minutesLabel, msLabel, paperTitle, ptsLabel } from './format';
import AppIcon from '../ui/Icon';

type T = (fr: string, ht: string) => string;

export function Delta({ value, t }: { value: number | null | undefined; t: T }) {
  const { colors } = useTheme();
  if (value == null || value === 0 || !Number.isFinite(value)) return null;
  const up = value > 0;
  const Icon = up ? TrendingUp : TrendingDown;
  const c = up ? colors.successInk : colors.warnInk;
  return (
    <View accessible accessibilityLabel={up ? t(`plus ${value}`, `plis ${value}`) : t(`moins ${-value}`, `mwens ${-value}`)}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 3 }}>
      <AppIcon as={Icon} color={c} size="sm" />
      <Text style={{ fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, color: c, fontVariant: ['tabular-nums'] }}>{Math.abs(value)}</Text>
    </View>
  );
}

/** Keep one meta part on one line when the line wraps ("corrigé 62 / 100 pts" never splits). */
const nb = (x: string) => x.replace(/ /g, '\u00A0');

export function paperMeta(p: PaperView, t: T, now: number): string {
  const coef = t(`coef ${p.coef}`, `koef ${p.coef}`);
  const total = minutesLabel(p.minutes, t);
  const coverage = p.coverage && p.coverage.available > 0 && p.coverage.marked < p.coverage.available
    ? nb(t(`corrigé ${Math.round(p.coverage.marked)} / ${Math.round(p.coverage.available)} pts`, `korije ${Math.round(p.coverage.marked)} / ${Math.round(p.coverage.available)} pwen`))
    : '';
  switch (p.state) {
    case 'todo':
      return metaLine(coef, total || t('sans chrono', 'san kwonomèt'), p.points ? ptsLabel(p.points, t) : '');
    case 'running': {
      const left = p.deadlineMs != null ? p.deadlineMs - now : p.remainingMs;
      return metaLine(coef, left != null && p.minutes ? t(`reste ${msLabel(left, t, true)}`, `rete ${msLabel(left, t, true)}`) : t('sans chrono', 'san kwonomèt'));
    }
    case 'done':
    case 'unmarked': {
      const used = p.usedMs != null ? msLabel(p.usedMs, t) : '';
      const time = p.autoHandIn ? t('Remise à la fin du temps', 'Remèt lè tan an fini')
        : used && total ? t(`${used} sur ${total}`, `${used} sou ${total}`) : used;
      return metaLine(coef, nb(time), coverage);
    }
    case 'pending':
      return metaLine(coef, t('correction en cours', 'koreksyon ap fèt'));
    default:
      return coef;
  }
}

export default function PaperRow({ paper: p, t, onPress, now = Date.now(), showDelta = false }: {
  paper: PaperView;
  t: T;
  onPress?: () => void;
  now?: number;
  showDelta?: boolean;
}) {
  const { colors, isDark } = useTheme();
  const accentOf = useSubjectAccentFn();
  const muted = p.state === 'notSat' || p.state === 'abandoned' || p.state === 'noPaper';
  const Icon = subjectIcon(p.subject);
  const title = p.state === 'noPaper' ? subjectDisplayName(p.subject) : paperTitle(p.subject, p.year);
  const meta = paperMeta(p, t, now);
  const word = p.state === 'unmarked' ? t('Non noté', 'Pa gen nòt')
    : p.state === 'notSat' ? t('Non passée', 'Pa pase')
      : p.state === 'abandoned' ? t('Abandonnée', 'Abandone')
        : p.state === 'noPaper' ? t('Pas de sujet', 'Pa gen sijè') : '';
  const tappable = !!onPress && !muted;

  let right: React.ReactNode = null;
  if (p.state === 'running') {
    right = (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
        <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.azure }} />
        <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.azure }}>{t('En cours', 'Ap fèt')}</Text>
      </View>
    );
  } else if (p.state === 'done' && p.note20 != null) {
    right = (
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <Text style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, color: colors.ink, fontVariant: ['tabular-nums'] }}>
          {p.note20}
          <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted }}>{' /20'}</Text>
        </Text>
        {showDelta ? <Delta value={p.delta} t={t} /> : null}
      </View>
    );
  } else if (word) {
    right = <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.muted }}>{word}</Text>;
  }

  const body = (pressed: boolean) => (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 8, minHeight: 56, opacity: pressed ? 0.6 : 1 }}>
      <AppIcon as={Icon} color={muted ? colors.muted : accentOf(p.subject)} size="md" />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text numberOfLines={1} style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: muted ? colors.muted : colors.ink }}>{title}</Text>
        {meta ? <Text numberOfLines={2} style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted, fontVariant: ['tabular-nums'] }}>{meta}</Text> : null}
      </View>
      {right}
      {tappable && (p.state === 'todo' || p.state === 'running' || p.state === 'done' || p.state === 'pending' || p.state === 'unmarked')
        ? <AppIcon as={ChevronRight} color={quietGrey(isDark)} size="md" /> : null}
    </View>
  );
  const a11y = [title, word, p.state === 'done' && p.note20 != null ? t(`${p.note20} sur 20`, `${p.note20} sou 20`) : '', p.state === 'running' ? t('en cours', 'ap fèt') : '', meta].filter(Boolean).join(', ');
  if (!tappable) return <View accessible accessibilityLabel={a11y}>{body(false)}</View>;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={a11y}>
      {({ pressed }) => body(pressed)}
    </Pressable>
  );
}
