/**
 * Mon Bac (d): the scope's subjects in the one coefficient order (R18, never
 * reshuffles). Meta = coef + status (dot + word) once measured, else the paper
 * count. Value = /20 in estimate mode (≥ 10 graded questions), % in readiness
 * mode, nothing when unmeasured: never a 0 for "no data".
 */
import React from 'react';
import { View, Text } from 'react-native';
import { useTheme, fonts } from '../../theme/theme';
import { SectionTitle, ValueRow, MiniBar, META_SEP } from '../bd';
import { subjectIcon } from '../../utils/subjectIcon';
import { subjectDisplayName } from '../../utils/examUtils';
import type { MonBac } from '../../hooks/useMonBac';

type SubjectRow = MonBac['subjects'][number];

export default function SubjectRows({ subjects, mode, t, onOpen, bare }: {
  subjects: SubjectRow[];
  /** 'estimate' shows /20, 'readiness' shows %, 'none' shows no value (light mode). */
  mode: 'estimate' | 'readiness' | 'none';
  t: (fr: string, ht: string) => string;
  onOpen: (subject: string) => void;
  /** No section title (inside the Tout voir sheet, which has its own). */
  bare?: boolean;
}) {
  const { colors } = useTheme();
  if (subjects.length === 0) return null;
  return (
    <View>
      {bare ? null : <SectionTitle title={t('Matières', 'Matyè')} />}
      {subjects.map((s) => {
        const name = subjectDisplayName(s.subject);
        const coef = s.coef ? t(`coef ${s.coef}`, `koef ${s.coef}`) : '';
        // Estimate mode speaks /20 only: a subject under 10 questions keeps its
        // status but shows no number (never a % beside the /20s).
        const measured = mode !== 'none' && s.pct != null;
        const valued = measured && (mode !== 'estimate' || s.note20 != null);
        const statusText = s.weak > 0 ? t(`${s.weak} à travailler`, `${s.weak} pou travay`)
          : s.verify > 0 ? t(`${s.verify} à vérifier`, `${s.verify} pou verifye`)
            : t('À jour', 'Ajou');
        const showStatus = measured && s.statusLoaded;
        const statusColor = s.weak > 0 || s.verify > 0 ? colors.warn : colors.success;
        const papers = t(`${s.papers} sujet${s.papers === 1 ? '' : 's'}`, `${s.papers} sijè`);
        const value = !valued ? undefined
          : mode === 'estimate' && s.note20 != null ? String(s.note20)
            : String(s.pct);
        const suffix = !valued ? undefined : mode === 'estimate' && s.note20 != null ? ' /20' : ' %';
        const bar = valued ? (mode === 'estimate' && s.note20 != null ? s.note20 * 5 : s.pct!) : null;
        return (
          <ValueRow
            key={s.subject}
            icon={subjectIcon(s.subject)}
            title={name}
            subtitle={showStatus ? (
              <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 1 }}>
                {coef ? <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted }}>{`${coef}${META_SEP}`}</Text> : null}
                <View style={{ width: 6, height: 6, borderRadius: 3, backgroundColor: statusColor }} />
                <Text numberOfLines={1} style={{ flexShrink: 1, fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted }}>{statusText}</Text>
              </View>
            ) : [coef, papers].filter(Boolean).join(META_SEP)}
            value={value}
            valueSuffix={suffix}
            valueBelow={bar != null ? <MiniBar value={bar} width={56} style={{ marginTop: 6 }} /> : undefined}
            onPress={() => onOpen(s.subject)}
            accessibilityLabel={[
              name, coef,
              value != null ? (suffix === ' /20' ? t(`${value} sur 20`, `${value} sou 20`) : `${value} %`) : '',
              showStatus ? statusText : papers,
            ].filter(Boolean).join(', ')}
            last
            style={{ paddingVertical: 10, minHeight: 52 }}
          />
        );
      })}
    </View>
  );
}
