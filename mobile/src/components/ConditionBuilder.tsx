import React, { useMemo } from 'react';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import MathText from './MathText';
import useStore from '../contexts/store';
import { useColors, fonts } from '../theme/theme';

/**
 * Guided condition builder for domain / sign / inequality answers (PWA parity).
 *
 * Each condition shows a pre-filled left expression (rendered with MathText),
 * an operator picker (tappable > ≥ < ≤ = ≠), and a value field. The answer
 * serializes to a JSON array of { operator, value } aligned by row to
 * `question.conditions`, and is graded by gradeConditionsAnswer in examUtils —
 * the same shape and grader as the web app.
 */

const OPS = ['>', '≥', '<', '≤', '=', '≠'];

type Row = { operator: string; value: string };

export default function ConditionBuilder({
  question,
  value,
  onChange,
}: {
  question: any;
  value: string;
  onChange: (v: string) => void;
}) {
  const colors = useColors();
  const language = useStore((s) => s.language);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const conditions: any[] = question?.conditions || [];

  const rows: Row[] = useMemo(() => {
    let parsed: any[] = [];
    try {
      const p = typeof value === 'string' ? JSON.parse(value) : value;
      if (Array.isArray(p)) parsed = p;
      else if (p && Array.isArray(p.conditions)) parsed = p.conditions;
    } catch { /* no answer yet */ }
    return conditions.map((_, i) => ({
      operator: parsed[i]?.operator || '',
      value: parsed[i]?.value || '',
    }));
  }, [value, conditions]);

  const update = (i: number, patch: Partial<Row>) => {
    const next = rows.map((r, j) => (j === i ? { ...r, ...patch } : r));
    onChange(JSON.stringify(next));
  };

  return (
    <View style={{ gap: 12 }}>
      <Text style={{ fontFamily: fonts.medium, fontSize: 14, color: colors.muted }}>
        {t('Complétez chaque condition :', 'Konplete chak kondisyon :')}
      </Text>
      {conditions.map((cond, i) => (
        // One block per condition, stacked (Boards, 2026-12-27): the maths on
        // its own line, the operators as one full-width segmented control,
        // then a full-width value field. The old single wrapping row let the
        // maths renderer's late height push the lines on top of each other.
        <View key={i} style={{ backgroundColor: colors.surface, padding: 14, gap: 10 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            {conditions.length > 1 ? (
              <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: colors.faint }}>
                {t(`Condition ${i + 1}`, `Kondisyon ${i + 1}`)}
              </Text>
            ) : null}
            <View style={{ flex: 1, minHeight: 24, justifyContent: 'center' }}>
              <MathText text={`$${cond.left}$`} style={{ fontSize: 17, color: colors.ink }} />
            </View>
          </View>
          <View style={{ flexDirection: 'row', backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.border }}>
            {OPS.map((op, k) => {
              const selected = rows[i].operator === op;
              return (
                <TouchableOpacity
                  key={op}
                  onPress={() => update(i, { operator: op })}
                  accessibilityRole="button"
                  accessibilityState={{ selected }}
                  accessibilityLabel={`${t('Opérateur', 'Operatè')} ${op}`}
                  style={{
                    flex: 1,
                    height: 46,
                    alignItems: 'center',
                    justifyContent: 'center',
                    backgroundColor: selected ? colors.azureFill : 'transparent',
                    borderLeftWidth: k ? 1 : 0,
                    borderLeftColor: colors.border,
                  }}
                >
                  <Text style={{ fontFamily: fonts.heading, fontSize: 18, color: selected ? '#fff' : colors.ink }}>{op}</Text>
                </TouchableOpacity>
              );
            })}
          </View>
          <TextInput
            value={rows[i].value}
            onChangeText={(v) => update(i, { value: v })}
            placeholder={t('Valeur', 'Valè')}
            placeholderTextColor={colors.faint}
            autoCapitalize="none"
            autoCorrect={false}
            style={{
              height: 48,
              borderWidth: 1,
              borderColor: rows[i].value ? colors.azure : colors.border,
              paddingHorizontal: 14,
              fontFamily: fonts.regular,
              fontSize: 16,
              color: colors.ink,
              backgroundColor: colors.bg,
            }}
          />
        </View>
      ))}
    </View>
  );
}
