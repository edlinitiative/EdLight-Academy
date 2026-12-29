/**
 * Mon Bac (d): the scope's subjects in the one coefficient order (R18, never
 * reshuffles). Meta = coef + a status word when there is one (amber dot for
 * work, "À jour" at the objectif), else the paper count. Value = the tile's
 * mark, always "≈" (MB2): /20 from 20 answers, % from 10, nothing below.
 */
import React from 'react';
import { View, Text } from 'react-native';
import { useTheme, fonts } from '../../theme/theme';
import { SectionTitle, ValueRow, MiniBar, META_SEP } from '../bd';
import SubjectIcon from '../ui/SubjectIcon';
import { useSubjectAccentFn } from '../../theme/subjectAccent';
import { subjectDisplayName } from '../../utils/examUtils';
import type { MonBac } from '../../hooks/useMonBac';
import { tileValue, subjectStatus } from './monBacView';

type SubjectRow = MonBac['subjects'][number];

export default function SubjectRows({ subjects, mode, target20, targetPct, t, onOpen, bare }: {
  subjects: SubjectRow[];
  /** 'estimate' shows /20 (≥ 20 answers), 'readiness' %, 'none' no value (light mode). */
  mode: 'estimate' | 'readiness' | 'none';
  target20: number | null;
  targetPct: number;
  t: (fr: string, ht: string) => string;
  onOpen: (subject: string) => void;
  /** No section title (inside the Tout voir sheet, which has its own). */
  bare?: boolean;
}) {
  const { colors } = useTheme();
  const accentOf = useSubjectAccentFn();
  if (subjects.length === 0) return null;
  return (
    <View>
      {bare ? null : <SectionTitle title={t('Matières', 'Matyè')} />}
      {subjects.map((s) => {
        const name = subjectDisplayName(s.subject);
        const coef = s.coef ? t(`coef ${s.coef}`, `koef ${s.coef}`) : '';
        // MB2 (2): the tile's mark ("≈ 12 /20", "≈ 62 %", nothing under 10 answers).
        const v = tileValue(s, mode);
        // MB2 (7): amber word when there is work, "À jour" only at the objectif.
        const status = subjectStatus(s, target20, targetPct, mode, t);
        const papers = t(`${s.papers} sujet${s.papers === 1 ? '' : 's'}`, `${s.papers} sijè`);
        return (
          <ValueRow
            key={s.subject}
            iconNode={<SubjectIcon subject={s.subject} />}
            title={name}
            subtitle={status ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 1 }}>
                {coef ? <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted }}>{`${coef}${META_SEP}`}</Text> : null}
                {status.tone === 'warn' ? <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: colors.warn }} /> : null}
                <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted }}>{status.word}</Text>
              </View>
            ) : [coef, v ? '' : papers].filter(Boolean).join(META_SEP)}
            // MB4 (3): in estimate mode a % (under 20 answers) is muted; the header says the rule.
            value={v ? (mode === 'estimate' && v.unit === ' %'
              ? <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: colors.muted, fontVariant: ['tabular-nums'] }}>{`${v.value}${v.unit}`}</Text>
              : v.value) : undefined}
            valueSuffix={v && !(mode === 'estimate' && v.unit === ' %') ? v.unit : undefined}
            valueBelow={v ? <MiniBar value={v.bar} width={56} color={accentOf(s.subject)} style={{ marginTop: 6 }} /> : undefined}
            onPress={() => onOpen(s.subject)}
            accessibilityLabel={[name, coef, v ? v.spoken : papers, status?.word].filter(Boolean).join(', ')}
            last
            style={{ paddingVertical: 10, minHeight: 52 }}
          />
        );
      })}
    </View>
  );
}
