import React from 'react';
import { ScrollView, Text, TextInput, TouchableOpacity, View, Platform, InputAccessoryView, StyleSheet } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import MathText from './MathText';
import useStore from '../contexts/store';
import { useColors, typeScale, fonts } from '../theme/theme';
import { usePq } from './journey/practice/bdPractice';
import { mathToText } from '../utils/mathText';
import { CORNER } from '../theme/theme';
import { answerReading, plainMath } from '../utils/autoMath';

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

function MathKey({ c, onInsert, compact }: { c: string; onInsert: (char: string) => void; compact?: boolean }) {
  const colors = useColors();
  return (
    <TouchableOpacity
      onPress={() => onInsert(c)}
      accessibilityRole="button"
      accessibilityLabel={MATH_CHAR_LABELS[c] ?? c}
      // A real 44pt-tall target: a mis-tap inserts the wrong operator into a
      // timed exam answer, so no overlapping hitSlop.
      style={[
        { height: 44, borderRadius: CORNER, backgroundColor: compact ? colors.bg : colors.surface, alignItems: 'center', justifyContent: 'center' },
        compact ? { width: 44 } : { flexGrow: 1, flexBasis: '12%', minWidth: 40 },
      ]}
    >
      <Text style={{ fontFamily: fonts.heading, fontSize: 17, color: colors.ink }}>{c}</Text>
    </TouchableOpacity>
  );
}

/**
 * The math symbol keys, wrapped onto two rows so every key is visible (the
 * single scrolling row cut "≤ ≥ ≠ …" off the right edge with no cue,
 * TestFlight 2026-12-28 "not easy to answer").
 *
 * With `accessoryFor` on iOS the keys ride above the keyboard instead
 * (InputAccessoryView bound to that TextInput's inputAccessoryViewID) and
 * nothing is drawn in the page.
 */
export function MathChips({ onInsert, accessoryFor }: { onInsert: (char: string) => void; accessoryFor?: string }) {
  const colors = useColors();
  if (accessoryFor && Platform.OS === 'ios') {
    return (
      <InputAccessoryView nativeID={accessoryFor}>
        <View style={{ backgroundColor: colors.surface, borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }}>
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            keyboardShouldPersistTaps="always"
            contentContainerStyle={{ gap: 6, paddingHorizontal: 8, paddingVertical: 6, paddingRight: 32 }}
          >
            {MATH_CHARS.map((c) => <MathKey key={c} c={c} onInsert={onInsert} compact />)}
          </ScrollView>
          {/* Edge fade: the row scrolls, and says so. */}
          <LinearGradient
            pointerEvents="none"
            colors={[`${colors.surface}00`, colors.surface]}
            start={{ x: 0, y: 0 }}
            end={{ x: 1, y: 0 }}
            style={{ position: 'absolute', right: 0, top: 0, bottom: 0, width: 32 }}
          />
        </View>
      </InputAccessoryView>
    );
  }
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 6 }}>
      {MATH_CHARS.map((c) => <MathKey key={c} c={c} onInsert={onInsert} />)}
    </View>
  );
}

/** True where the keys go above the keyboard (so a TextInput should bind them). */
export const MATH_KEYS_AS_ACCESSORY = Platform.OS === 'ios';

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
      <MathText text={value} style={{ fontSize: 15, color: colors.ink }} />
    </View>
  );
}

/**
 * R26: under a written math answer, how the app reads it, once it parses:
 * "-2pi/3" → "= −2π/3", typeset, quiet 13pt in the muted voice. No label, no
 * box (the old "Aperçu" panel); nothing while the input does not parse.
 */
export function AnswerReading({ value }: { value: string }) {
  const colors = useColors();
  const reading = answerReading(value);
  if (!reading) return null;
  return (
    <View pointerEvents="none" accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ paddingHorizontal: 2 }}>
      <MathText text={reading} style={{ fontSize: 13, lineHeight: 18, color: colors.muted }} />
    </View>
  );
}

/**
 * R6 (TestFlight: "p(A) =" sat high and half-clipped beside its field): the
 * inline symbol label of a typed field ("p(A) =", "z⁶ =", "J ="). A simple
 * formula is set natively in the math voice (italic letters, spaced "=") so
 * it centres on the 52pt field exactly like text; only a label with real TeX
 * (a fraction, a root) keeps the typeset WebView, centred in the same band.
 */
export function InlineMathLabel({ math, height = 52 }: { math: string; height?: number }) {
  const colors = useColors();
  const native = plainMath(math.includes('$') ? math : `$${math}$`);
  const style = { fontSize: 17, lineHeight: 23, color: colors.ink };
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={{ minHeight: height, justifyContent: 'center', flexShrink: 0 }}>
      {native.includes('$')
        ? <MathText fit text={math} style={style} />
        : <Text style={[style, { fontFamily: fonts.regular }]}>{native}</Text>}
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
  // One exam input: filled surface, no border (the caret shows focus).
  const inputStyle = {
    backgroundColor: colors.surface,
    borderRadius: CORNER,
    padding: 14,
    fontFamily: fonts.regular,
    fontSize: 17,
    lineHeight: 23,
    color: colors.ink,
  } as const;

  return (
    <View style={{ gap: 6 }}>
      <TextInput
        style={[inputStyle, { minHeight: isShort ? 100 : 140 }]}
        value={value}
        onChangeText={onChangeText}
        multiline
        textAlignVertical="top"
        placeholder={t('Ta réponse', 'Repons ou')}
        placeholderTextColor={colors.faint}
      />
      <Text style={[typeScale.caption, { color: reachedMin ? colors.successInk : colors.faint, fontVariant: ['tabular-nums'] }]}>
        {wc} {t(wc !== 1 ? 'mots' : 'mot', 'mo')} / {t('minimum', 'minimòm')} {minWords}
        {reachedMin && wc < targetWords ? ` / ${t('vise', 'vize')} ~${targetWords}` : ''}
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
  tone,
}: {
  value: string;
  onChangeText: (v: string) => void;
  placeholder?: string;
  minHeight?: number;
  mathy?: boolean;
  /** R22: the checked answer, tinted right (c) / wrong (w). */
  tone?: 'c' | 'w';
}) {
  const colors = useColors();
  const pq = usePq();
  const language = useStore((s) => s.language);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  // One exam input: filled surface, no border (the caret shows focus).
  const inputStyle = {
    backgroundColor: tone === 'c' ? pq.okTint : tone === 'w' ? pq.badTint : colors.surface,
    borderRadius: CORNER,
    padding: 14,
    fontFamily: fonts.regular,
    fontSize: 17,
    lineHeight: 23,
    color: colors.ink,
  } as const;
  const accessoryId = `exam-math-${React.useId()}`;
  const [focused, setFocused] = React.useState(false);
  return (
    <View style={{ gap: 8 }}>
      <TextInput
        inputAccessoryViewID={mathy && MATH_KEYS_AS_ACCESSORY ? accessoryId : undefined}
        onFocus={() => setFocused(true)}
        onBlur={() => setFocused(false)}
        style={[inputStyle, { minHeight: tone ? 52 : minHeight, borderRadius: CORNER, borderWidth: 1.5, borderColor: focused ? colors.azure : 'transparent' }]}
        value={value}
        onChangeText={onChangeText}
        multiline
        textAlignVertical="top"
        placeholder={placeholder ?? t('Ta réponse', 'Repons ou')}
        placeholderTextColor={colors.faint}
      />
      {mathy ? <MathChips accessoryFor={accessoryId} onInsert={(c) => onChangeText(value + c)} /> : null}
      {mathy ? <AnswerReading value={value} /> : <MathPreview value={value} />}
    </View>
  );
}
