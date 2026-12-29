import React, { useMemo } from 'react';
import { Text, TextInput, View } from 'react-native';
import { useColors, useTheme, fonts } from '../theme/theme';
import useStore from '../contexts/store';
import { flowPieces } from '../utils/flowPieces';
import { renderRuns } from './MathRunsText';
import { balanceMathAcrossBlanks } from '../../../shared/mathBlanks';
import { CORNER } from '../theme/theme';
import { blankPlaceholder } from '../utils/blankLayout';

/**
 * One input per blank, for questions whose text carries more than one blank.
 *
 * 883 of the 2291 fill_blank questions in the catalog have two or more blanks
 * ("... unis par une ____ liaison tandis qu'on trouve une ____ liaison ..."),
 * but the app only ever drew a single "Complétez le blanc…" box, so one of the
 * answers was literally impossible to give. The PWA has handled this for a
 * while (`FillBlankText` in src/pages/ExamTake.tsx) with inline inputs; on a
 * phone, inline fields inside wrapping text are cramped and easy to mis-tap, so
 * the blanks are numbered in the sentence (①②③…) and answered in a labeled row
 * each — the same shape the scaffold answers already use.
 *
 * Values are stored pipe-joined ("val1|val2"), the format the shared grader
 * splits per blank, so web and mobile attempts stay interchangeable.
 */

/** Authored blanks are runs of 4+ underscores or dots. Matches the PWA. */
export const BLANK_RE = /_{4,}|\.{4,}/g;

const CIRCLED = ['①', '②', '③', '④', '⑤', '⑥', '⑦', '⑧', '⑨', '⑩', '⑪', '⑫'];
const circled = (i: number) => CIRCLED[i] ?? `(${i + 1})`;

export function countBlanks(text: string): number {
  return (String(text ?? '').match(BLANK_RE) ?? []).length;
}

/** Split a pipe-joined value into exactly `count` entries. */
export function splitValues(value: string, count: number): string[] {
  const parts = String(value ?? '').split('|');
  return Array.from({ length: count }, (_, i) => parts[i] ?? '');
}

export default function FillBlankAnswer({
  text,
  value,
  onChange,
}: {
  text: string;
  value: string;
  onChange: (v: string) => void;
}) {
  const colors = useColors();
  const isCreole = useStore((s) => s.language) === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  const segments = useMemo(() => String(text ?? '').split(BLANK_RE), [text]);
  const count = Math.max(segments.length - 1, 0);
  const values = splitValues(value, count);

  // A parenthetical right after a blank labels it, e.g. "____ (plan)".
  const hints = useMemo(
    () => segments.slice(1).map((seg) => seg.match(/^\s*\(([^)]+)\)/)?.[1] ?? ''),
    [segments],
  );

  const setBlank = (i: number, v: string) => {
    const next = [...values];
    next[i] = v;
    // Trailing empties are kept so blank 2 still lands in slot 2 when blank 1
    // is left empty — the grader matches by position. But when EVERY blank is
    // empty, emit '' rather than "|": a pipe-only string is a non-empty value,
    // so typing a character and deleting it would otherwise leave the question
    // counted as answered in the header, the submit warning and the draft.
    const joined = next.join('|');
    onChange(next.some((v2) => v2.trim() !== '') ? joined : '');
  };

  return (
    <View>
      <View style={{ borderTopWidth: 1, borderTopColor: colors.border }} />

      {Array.from({ length: count }, (_, i) => (
        <View
          key={i}
          style={{ paddingVertical: 14, gap: 10, borderBottomWidth: 1, borderBottomColor: colors.border }}
        >
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Text style={{ fontFamily: fonts.heading, fontSize: 15, color: colors.azure }}>{circled(i)}</Text>
            <Text style={{ fontFamily: fonts.bold, fontSize: 15, color: colors.ink, flex: 1 }}>
              {hints[i] || t(`Blanc ${i + 1}`, `Espas ${i + 1}`)}
            </Text>
          </View>
          <TextInput
            value={values[i]}
            onChangeText={(v) => setBlank(i, v)}
            placeholder={t('Ta réponse', 'Repons ou')}
            placeholderTextColor={colors.faint}
            accessibilityLabel={
              hints[i]
                ? `${t('Blanc', 'Espas')} ${i + 1}, ${hints[i]}`
                : `${t('Blanc', 'Espas')} ${i + 1}`
            }
            style={{
              backgroundColor: colors.surface,
              borderRadius: CORNER,
              paddingHorizontal: 14,
              minHeight: 48,
              fontFamily: fonts.regular,
              fontSize: 17,
              color: colors.ink,
            }}
          />
        </View>
      ))}
    </View>
  );
}

/**
 * The question sentence with each blank replaced by its circled number, so the
 * student can see which input fills which hole.
 */
export function numberBlanks(text: string): string {
  let i = 0;
  return String(text ?? '').replace(BLANK_RE, () => {
    const marker = ` ${circled(i)} `;
    i += 1;
    return marker;
  });
}

/**
 * The web's FillBlankText on the phone: the sentence with its inputs IN it.
 * Same split (BLANK_RE + balanceMathAcrossBlanks), same storage (one blank →
 * the raw value, several → "val1|val2"), and the same "(indice)" right after
 * a blank used as that blank's placeholder. Used for the fill_blank questions
 * the shared compiler does not turn into inline widgets.
 */
export function InlineFillBlank({ text, value, onChange, header }: {
  text: string;
  value: string;
  onChange: (v: string) => void;
  header?: React.ReactNode;
}) {
  const colors = useColors();
  const { isDark } = useTheme();
  const isCreole = useStore((st) => st.language) === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const parts = useMemo(() => balanceMathAcrossBlanks(String(text ?? '').split(BLANK_RE)), [text]);
  const blankCount = parts.length - 1;
  const values = blankCount > 1 ? splitValues(value, blankCount) : [value ?? ''];
  const set = (i: number, v: string) => {
    if (blankCount <= 1) { onChange(v); return; }
    const next = [...values];
    next[i] = v;
    onChange(next.every((x) => !x.trim()) ? '' : next.join('|'));
  };
  const word = { fontFamily: fonts.regular, fontSize: 17, lineHeight: 26, color: colors.ink } as const;

  return (
    <View style={{ gap: 14 }}>
      {header}
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
        {parts.map((segment, i) => {
          let hint = '';
          let clean = segment;
          if (i > 0) {
            const m = segment.match(/^\s*\(([^)]+)\)/);
            if (m) { hint = m[1]; clean = segment.slice(m[0].length); }
          }
          return (
            <React.Fragment key={i}>
              {i > 0 ? (
                // A full-width field on its own line where the blank sits:
                // filled surface, no border.
                <TextInput
                  value={values[i - 1]}
                  onChangeText={(v) => set(i - 1, v)}
                  placeholder={blankPlaceholder(hint, t('Ta réponse', 'Repons ou'))}
                  placeholderTextColor={colors.faint}
                  autoCapitalize="none"
                  autoCorrect={false}
                  keyboardAppearance={isDark ? 'dark' : 'light'}
                  accessibilityLabel={blankCount > 1 ? t(`Blanc ${i}`, `Espas vid ${i}`) : t('Blanc à compléter', 'Espas pou ranpli')}
                  style={{
                    width: '100%', minHeight: 48, marginTop: 8,
                    // r11: no trailing margin when the blank ends the sentence, so
                    // the hint below sits a fixed 24pt under the field.
                    marginBottom: clean.trim() ? 8 : 0,
                    paddingHorizontal: 14, paddingVertical: 10, fontFamily: fonts.regular, fontSize: 17, color: colors.ink,
                    backgroundColor: colors.surface, borderRadius: CORNER,
                  }}
                />
              ) : null}
              {flowPieces(clean).map((p, j) => (p.kind === 'break'
                ? <View key={`${i}-${j}`} style={{ width: '100%', height: 0 }} />
                : <Text key={`${i}-${j}`} style={word}>{renderRuns(p.runs, word.fontSize, { color: word.color, fontFamily: word.fontFamily })}</Text>))}
            </React.Fragment>
          );
        })}
      </View>
    </View>
  );
}
