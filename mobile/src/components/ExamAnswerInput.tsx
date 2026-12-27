import React from 'react';
import { ScrollView, Text, TextInput, TouchableOpacity, View } from 'react-native';
import MathText from './MathText';
import useStore from '../contexts/store';
import { useColors, typeScale, fonts } from '../theme/theme';
import { mathToText } from '../utils/mathText';

/**
 * Answer inputs for open exam questions, mirroring the PWA (src/pages/ExamTake.tsx):
 *  - WordCountAnswer: essay / short_answer textarea + "X mots · minimum Y" helper
 *    (same word constants as the PWA).
 *  - ExamAnswerInput: fill_blank / calculation / open input with an optional
 *    math symbol-chip row and a live MathText preview when the value contains
 *    LaTeX markers.
 */

// ── Word-count constants (mirror the PWA's ExamTake.jsx) ─────────────────────
export const ESSAY_MIN_WORDS = 50;
export const ESSAY_TARGET_WORDS = 130;
export const SHORT_ANSWER_MIN_WORDS = 5;
export const SHORT_ANSWER_TARGET_WORDS = 25;

// ── Math detection helpers ───────────────────────────────────────────────────

/** Bare LaTeX / math markers in an authored string (mirrors the PWA). */
export const MATH_MARK_RE = /[\\${}^]/;

/** Digits combined with operators, e.g. "2x + 3 = 7". */
const DIGIT_OP_RE = /\d\s*[+\-*/×÷=<>≤≥^]/;

/** Whether any of the given strings looks like it contains math notation. */
export function looksMathy(...texts: (string | null | undefined)[]): boolean {
  return texts.some(
    (t) => typeof t === 'string' && (MATH_MARK_RE.test(t) || DIGIT_OP_RE.test(t)),
  );
}

/** The current answer contains LaTeX markers → worth showing a live preview. */
export function hasLatexMarkers(value: string): boolean {
  return /[$\\]/.test(String(value ?? ''));
}

/**
 * Display-only cleanup of a LaTeX-ish string for native Text (option chips).
 * Delegates to `mathToText` so plain-text surfaces have exactly ONE LaTeX
 * transform: the local symbol table this used to carry knew nothing about
 * \frac, greek letters or superscripts, so exam option chips rendered raw
 * source ("5 × 3 × \frac{5!}{2!2!}") straight to students.
 */
export const prettifyMath = mathToText;

// ── Math symbol chips ────────────────────────────────────────────────────────

const MATH_CHARS = ['²', '³', '√', 'π', '÷', '×', '±', '≤', '≥', '≠', '∞', '/', '(', ')'];

// Screen readers voice bare math glyphs unpredictably (often silently), so each
// chip gets a spoken name. Shared FR/HT where the term is the same word.
const MATH_CHAR_LABELS: Record<string, string> = {
  '²': 'carré', '³': 'cube', '√': 'racine carrée', 'π': 'pi',
  '÷': 'division', '×': 'multiplication', '±': 'plus ou moins',
  '≤': 'inférieur ou égal', '≥': 'supérieur ou égal', '≠': 'différent de',
  '∞': 'infini', '/': 'barre de fraction', '(': 'parenthèse ouvrante', ')': 'parenthèse fermante',
};

export function MathChips({ onInsert }: { onInsert: (char: string) => void }) {
  const colors = useColors();
  return (
    <ScrollView
      horizontal
      showsHorizontalScrollIndicator={false}
      keyboardShouldPersistTaps="always"
      style={{ flexGrow: 0 }}
      contentContainerStyle={{ gap: 6, paddingVertical: 2 }}
    >
      {MATH_CHARS.map((c) => (
        <TouchableOpacity
          key={c}
          onPress={() => onInsert(c)}
          accessibilityRole="button"
          accessibilityLabel={MATH_CHAR_LABELS[c] ?? c}
          // A real 44×44 target rather than horizontal hitSlop: these sit 6pt
          // apart in a scroller, so slop would overlap the neighbours — and a
          // mis-tap here inserts the wrong operator into a timed exam answer.
          style={{
            width: 44,
            height: 44,
            borderRadius: 8,
            backgroundColor: colors.surface,
            alignItems: 'center',
            justifyContent: 'center',
          }}
        >
          <Text style={{ fontSize: 16, color: colors.ink }}>{c}</Text>
        </TouchableOpacity>
      ))}
    </ScrollView>
  );
}

// ── Live LaTeX preview ───────────────────────────────────────────────────────

export function MathPreview({ value }: { value: string }) {
  const colors = useColors();
  const language = useStore((s) => s.language);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  if (!hasLatexMarkers(value)) return null;
  return (
    <View
      style={{
        borderLeftWidth: 0,
        borderTopWidth: 1,
        borderTopColor: colors.border,
        paddingTop: 10,
      }}
    >
      <Text style={{ fontFamily: fonts.heading, fontSize: 13, color: colors.faint, marginBottom: 4 }}>
        {t('Aperçu', 'Apèsi')}
      </Text>
      <MathText text={value} style={{ fontSize: 14, color: colors.ink }} />
    </View>
  );
}

// ── Essay / short answer with word-count helper ──────────────────────────────

export function countWords(value: string): number {
  return String(value ?? '').trim().split(/\s+/).filter(Boolean).length;
}

export function WordCountAnswer({ value, onChangeText, type }: {
  value: string;
  onChangeText: (v: string) => void;
  type: 'essay' | 'short_answer';
}) {
  const colors = useColors();
  const language = useStore((s) => s.language);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const isShort = type === 'short_answer';
  const minWords = isShort ? SHORT_ANSWER_MIN_WORDS : ESSAY_MIN_WORDS;
  const targetWords = isShort ? SHORT_ANSWER_TARGET_WORDS : ESSAY_TARGET_WORDS;
  const wc = countWords(value);
  const reachedMin = wc >= minWords;
  const [focused, setFocused] = React.useState(false);
  // Boards input: a quiet fill; focus draws the ink-blue outline.
  const inputStyle = {
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: focused ? colors.azure : 'transparent',
    borderRadius: 8,
    padding: 16,
    fontSize: 16,
    lineHeight: 23,
    color: colors.ink,
  } as const;

  return (
    <View style={{ gap: 6 }}>
      <TextInput
        style={[inputStyle, { minHeight: isShort ? 100 : 140 }]}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        value={value}
        onChangeText={onChangeText}
        multiline
        textAlignVertical="top"
        placeholder={t('Rédigez votre réponse…', 'Ekri repons ou…')}
        placeholderTextColor={colors.faint}
      />
      <Text style={[typeScale.caption, { color: reachedMin ? colors.successInk : colors.faint, fontVariant: ['tabular-nums'] }]}>
        {wc} {t(wc !== 1 ? 'mots' : 'mot', 'mo')} · {t('minimum', 'minimòm')} {minWords}
        {reachedMin && wc < targetWords ? ` · ${t('visez', 'vize')} ~${targetWords}` : ''}
      </Text>
    </View>
  );
}

// ── Open / fill_blank / calculation input ────────────────────────────────────

export default function ExamAnswerInput({
  value,
  onChangeText,
  placeholder,
  minHeight = 100,
  mathy = false,
}: {
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  minHeight?: number;
  mathy?: boolean;
}) {
  const colors = useColors();
  const language = useStore((s) => s.language);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const [focused, setFocused] = React.useState(false);
  // Boards input: a quiet fill; focus draws the ink-blue outline.
  const inputStyle = {
    backgroundColor: colors.surface,
    borderWidth: 1.5,
    borderColor: focused ? colors.azure : 'transparent',
    borderRadius: 8,
    padding: 16,
    fontSize: 16,
    lineHeight: 23,
    color: colors.ink,
  } as const;
  return (
    <View style={{ gap: 8 }}>
      {mathy ? <MathChips onInsert={(c) => onChangeText(value + c)} /> : null}
      <TextInput
        style={[inputStyle, { minHeight }]}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        value={value}
        onChangeText={onChangeText}
        multiline
        textAlignVertical="top"
        placeholder={placeholder ?? t('Votre réponse…', 'Repons ou…')}
        placeholderTextColor={colors.faint}
      />
      <MathPreview value={value} />
    </View>
  );
}
