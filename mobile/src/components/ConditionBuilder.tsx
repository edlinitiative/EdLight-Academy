import React, { useMemo, useState } from 'react';
import { ChevronDown } from 'lucide-react-native';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import MathText from './MathText';
import MathRunsText from './MathRunsText';
import { mathToRuns } from '../utils/mathText';

/** Layout-heavy LaTeX still goes to KaTeX; simple expressions render natively. */
const NEEDS_KATEX = /\\(frac|dfrac|sqrt|int|sum|lim|binom|over|begin)/;
import useStore from '../contexts/store';
import { useColors, fonts } from '../theme/theme';
import { CORNER } from '../theme/theme';
import Icon from './ui/Icon';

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
  // The one condition whose operator list is open (null: none).
  const [openRow, setOpenRow] = useState<number | null>(null);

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
      {conditions.map((cond, i) => {
        const open = openRow === i;
        const op = rows[i].operator;
        // A raised run ("e^x") lifts the label's visual centre above the 48pt
        // field's: nudge such labels down so the base letter sits centred.
        const raised = !NEEDS_KATEX.test(cond.left) && mathToRuns(String(cond.left ?? '')).some((r) => r.script === 'sup');
        const shortLabel = !NEEDS_KATEX.test(cond.left) && String(cond.left ?? '').replace(/[\^{}\s]/g, '').length <= 3;
        const label = conditions.length > 1 ? t(`Condition ${i + 1}`, `Kondisyon ${i + 1}`) : t('Condition', 'Kondisyon');
        return (
          // One line per condition that reads like the inequality itself:
          // the expression, a compact operator picker, the value. The six
          // operators only appear (as one 36pt row) while picking.
          <View key={i} style={{ gap: 4 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              <View
                accessible
                accessibilityLabel={`${label} : ${cond.left}`}
                // r8: a short label ("x", "eˣ") gets a fixed 32pt column; longer
                // expressions size to their content (up to 40 %).
                style={[
                  shortLabel ? { width: 32 } : { minWidth: 40, maxWidth: '40%', flexShrink: 1 },
                  { justifyContent: 'center', height: 48, paddingTop: raised ? 6 : 0 },
                ]}
              >
                {/* Short labels ("x", "e^x") render natively: a WebView per label made the
                    screen's maths race on a cold start (premium pass, 2026-12-27). */}
                {NEEDS_KATEX.test(cond.left)
                  ? <MathText text={`$${cond.left}$`} style={{ fontSize: 17, color: colors.ink }} />
                  : <MathRunsText text={`$${cond.left}$`} style={{ fontFamily: fonts.regular, fontSize: 17, lineHeight: 22, color: colors.ink, fontStyle: 'italic' }} />}
              </View>
              <TouchableOpacity
                onPress={() => setOpenRow(open ? null : i)}
                accessibilityRole="button"
                accessibilityState={{ expanded: open }}
                accessibilityLabel={op ? `${t('Opérateur', 'Operatè')} ${op}` : t('Choisir l’opérateur', 'Chwazi operatè a')}
                style={{
                  width: 112, height: 48, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 6, paddingHorizontal: 14,
                  borderRadius: CORNER, backgroundColor: open ? colors.azureSoft : colors.surface,
                }}
              >
                {/* Placeholder reads like the value field's: left-aligned, 16 regular, faint. */}
                {op
                  ? <Text style={{ fontFamily: fonts.medium, fontSize: 17, color: colors.ink }}>{op}</Text>
                  : <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 17, color: colors.faint }}>{t('Choisir', 'Chwazi')}</Text>}
                <Icon as={ChevronDown} color={colors.faint} size="xs" />
              </TouchableOpacity>
              <TextInput
                value={rows[i].value}
                onChangeText={(v) => update(i, { value: v })}
                placeholder={t('Valeur', 'Valè')}
                placeholderTextColor={colors.faint}
                autoCapitalize="none"
                autoCorrect={false}
                accessibilityLabel={`${label}, ${t('valeur', 'valè')}`}
                style={{
                  flex: 1,
                  minWidth: 0,
                  height: 48,
                  borderRadius: CORNER,
                  paddingHorizontal: 14,
                  fontFamily: fonts.regular,
                  fontSize: 17,
                  color: colors.ink,
                  backgroundColor: colors.surface,
                }}
              />
            </View>
            {open ? (
              <View style={{ flexDirection: 'row', gap: 4 }}>
                {OPS.map((o) => {
                  const selected = op === o;
                  return (
                    <TouchableOpacity
                      key={o}
                      onPress={() => { update(i, { operator: o }); setOpenRow(null); }}
                      accessibilityRole="button"
                      accessibilityState={{ selected }}
                      accessibilityLabel={`${t('Opérateur', 'Operatè')} ${o}`}
                      style={{
                        flex: 1, height: 36, alignItems: 'center', justifyContent: 'center', borderRadius: CORNER,
                        backgroundColor: selected ? colors.azureFill : colors.surface,
                      }}
                    >
                      <Text style={{ fontFamily: fonts.medium, fontSize: 17, color: selected ? '#fff' : colors.ink }}>{o}</Text>
                    </TouchableOpacity>
                  );
                })}
              </View>
            ) : null}
          </View>
        );
      })}
    </View>
  );
}
