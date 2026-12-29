import React, { useMemo, useState } from 'react';
import { scaffoldRevealsAnswer } from '../../../shared/scaffoldReveal';
import { Text, TextInput, TouchableOpacity, View } from 'react-native';
import { ChevronDown, ChevronUp } from 'lucide-react-native';
import MathText, { OptionMath } from './MathText';
import useStore from '../contexts/store';
import { useColors, fonts } from '../theme/theme';
import { OptionRow } from './ExamBits';
import {
  MathChips,
  MathPreview,
  AnswerReading,
  hasLatexMarkers,
  looksMathy,
  MATH_KEYS_AS_ACCESSORY,
} from './ExamAnswerInput';
import { mathToText } from '../utils/mathText';
import MathRunsText from './MathRunsText';
import { workedPart } from '../utils/scaffoldText';
import { CORNER } from '../theme/theme';
import { answerFormatExample, unicodeMath, optionGroupTypeset, dropBlankLeaders, typesetValue } from '../utils/autoMath';
import { usePq } from './journey/practice/bdPractice';
import Icon from './ui/Icon';

/**
 * Simplified native port of the PWA's ScaffoldedAnswer (src/pages/ExamTake.tsx):
 * shows the authored solution text with each `{{n}}` blank marker rendered as a
 * circled number (①②③…), then one labeled row per blank — option chips when
 * the blank ships `options` (answer_parts kind: "dropdown"), otherwise a text
 * input with math symbol chips + live LaTeX preview when the blank looks mathy.
 *
 * Answers are persisted as JSON.stringify({ scaffold: [...values] }) — the
 * exact payload the existing grader (utils/examUtils.gradeScaffoldAnswer)
 * and the PWA already understand, so autosave/submit shapes stay intact.
 */

// ── Scaffold routing logic (faithful port of the PWA) ────────────────────────

/** Subjects that benefit from math input (formulas, equations, symbols). */
export const MATH_SUBJECTS = new Set([
  'Mathématiques', 'Physique', 'Chimie', 'SVT', 'Informatique',
]);

/** Native-widget types that keep their own input even when scaffold data exists. */
const NATIVE_INPUT_TYPES = new Set(['multiple_choice', 'multiple_select', 'true_false', 'matching']);

/** A scaffold_blanks array we can actually render (guards odd data). */
function scaffoldDataOk(q: any): boolean {
  if (typeof q?.scaffold_text !== 'string' || !q.scaffold_text.trim()) return false;
  if (!Array.isArray(q?.scaffold_blanks) || q.scaffold_blanks.length === 0) return false;
  return q.scaffold_blanks.every((b: any) => b == null || typeof b === 'object' || typeof b === 'string');
}

/**
 * Should this question render the step-by-step ScaffoldAnswer?
 * Port of the PWA's usesScaffold, including the `scaffold_ready` authoritative
 * override and the NATIVE_INPUT_TYPES / essay exclusions, plus a data-shape
 * guard so odd scaffold payloads fall back to the plain input.
 */
export function usesScaffold(q: any, subject: string): boolean {
  if (!q) return false;
  if (q.type === 'essay') return false;
  if (NATIVE_INPUT_TYPES.has(q.type)) return false;
  // Any subject, as on the web — EXCEPT a scaffold whose text states the
  // answer its blanks ask for (477 non-math scaffolds do: "…se metonimi.
  // Figi estil : {{0}}"). That one would hand the student the answer, so the
  // question keeps its natural input. Shared with the web (shared/scaffoldReveal).
  if (!q.scaffold_text || !q.scaffold_blanks) return false;
  if (scaffoldRevealsAnswer(q)) return false;
  if (!scaffoldDataOk(q)) return false;
  if (typeof q.scaffold_ready === 'boolean') return q.scaffold_ready;
  if (q.type === 'short_answer') return false;
  return !q.correct || MATH_SUBJECTS.has(subject);
}

/** Bare LaTeX / math markers in an authored answer string. */
const MATH_MARK_RE = /[\\${}^]/;

/**
 * Whether a scaffold question's blanks should get math input. Port of the
 * PWA's scaffoldNeedsMath: subject alone is too coarse (a biology definition
 * doesn't need a math keyboard), so we require actual math notation in the
 * authored answer data.
 */
export function scaffoldNeedsMath(q: any, subject: string): boolean {
  if (!q || !subject || !MATH_SUBJECTS.has(subject)) return false;
  const parts = (q.answer_parts && q.answer_parts.length)
    ? q.answer_parts
    : (q.scaffold_blanks || []);
  for (const p of parts) {
    if (!p) continue;
    if (p.kind === 'number') return true;
    if (Array.isArray(p.slots) && p.slots.length > 0) return true; // inline math template
    if (p.matrix) return true;
    if (typeof p.answer === 'string' && MATH_MARK_RE.test(p.answer)) return true;
    if (Array.isArray(p.alternatives) && p.alternatives.some((a: any) => MATH_MARK_RE.test(String(a)))) return true;
  }
  // Authored solution text with LaTeX delimiters / commands.
  if (typeof q.scaffold_text === 'string' && /\$[^$]*\$|\\[a-zA-Z]+/.test(q.scaffold_text)) return true;
  return false;
}

// ── Marker rendering ─────────────────────────────────────────────────────────

/**
 * "J =" when a blank's label is a short symbol or expression ("J", "f'(2)",
 * "x₁", "$\\Delta$"), so the field reads as the right side of an equation.
 * null for a real sentence label, which stays above the field.
 */
export function inlineLabel(raw: string): string | null {
  // R26: "b = ........" is the symbol label "b =" (the field is the blank).
  const plain = mathToText(dropBlankLeaders(String(raw ?? ''))).trim().replace(/\s*[=:]\s*$/, '');
  if (!plain || plain.length > 10 || /\s{1}\S+\s\S+/.test(plain)) return null;
  if (/^(étape|etap)\b/i.test(plain)) return null;
  if (/[a-zà-ÿ]{4,}/i.test(plain)) return null; // a word, not a symbol
  return `${plain} =`;
}

/**
 * R26: an inline label ("a", "z⁶", "$\\Delta$") as MathText source, "… =" set
 * as math: "$a =$", "$z⁶ =$". Marked labels keep their TeX.
 */
export function labelMath(raw: string): string {
  const src = dropBlankLeaders(String(raw ?? '')).trim().replace(/\s*[=:]\s*$/, '');
  if (/\$|\\[A-Za-z]/.test(src)) return `$${src.replace(/\$/g, '')} =$`;
  const plain = inlineLabel(src) ?? `${src} =`;
  const tex = typesetValue(plain);
  return tex.includes('$') ? tex : plain;
}

/** R26: the prompt (its blank leaders dropped) ends on "label =" already. */
export function promptEndsOnLabel(prompt: string, label: string): boolean {
  const sym = inlineLabel(label);
  if (!sym) return false;
  const norm = (x: string) => mathToText(x).replace(/[\s$]/g, '').replace(/[−–]/g, '-');
  const p = norm(dropBlankLeaders(String(prompt ?? '')).replace(/[\s.:]+$/, ''));
  return p.endsWith(norm(sym));
}

// ── Component ────────────────────────────────────────────────────────────────

/**
 * The worked reasoning (the scaffold template before its first blank) behind
 * "Voir la démarche". Practice sets show it only after the answer is checked,
 * outside the locked answer area, so the method never leaks before an attempt.
 */
export function ScaffoldDemarche({ question }: { question: any }) {
  const colors = useColors();
  const isCreole = useStore((s) => s.language) === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const [open, setOpen] = useState(false);
  const demarche = useMemo(
    () => workedPart(String(question?.scaffold_text ?? ''), String(question?._displayText ?? question?.question ?? '')),
    [question?.scaffold_text, question?._displayText, question?.question],
  );
  if (!demarche) return null;
  return (
    <View style={{ gap: 8 }}>
      <TouchableOpacity
        onPress={() => setOpen((v) => !v)}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 44 }}
      >
        <Text style={{ fontSize: 15, fontFamily: fonts.bold, color: colors.azure }}>
          {open ? t('Masquer la démarche', 'Kache demach la') : t('Voir la démarche', 'Wè demach la')}
        </Text>
        {open ? <Icon as={ChevronUp} color={colors.azure} size="sm" /> : <Icon as={ChevronDown} color={colors.azure} size="sm" />}
      </TouchableOpacity>
      {open ? (
        <View style={{ backgroundColor: colors.surface, padding: 16, borderRadius: CORNER }}>
          <MathText text={demarche} style={{ fontSize: 15, lineHeight: 21, color: colors.ink }} />
        </View>
      ) : null}
    </View>
  );
}

export default function ScaffoldAnswer({ question, value, onChange, mathMode = false, showDemarche = true, flat = false, tone }: {
  question: any;
  value: string;
  onChange: (v: string) => void;
  mathMode?: boolean;
  /** Off in practice sets: the démarche shows after the check (ScaffoldDemarche). */
  showDemarche?: boolean;
  /** No rule above the first step (practice sets separate by spacing). */
  flat?: boolean;
  /** R22: a checked one-blank answer, its field tinted right (c) / wrong (w). */
  tone?: 'c' | 'w';
}) {
  const colors = useColors();
  const pq = usePq();
  const language = useStore((s) => s.language);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const blanks: any[] = Array.isArray(question?.scaffold_blanks) ? question.scaffold_blanks : [];
  const parts: any[] = Array.isArray(question?.answer_parts) ? question.answer_parts : [];

  // Stored JSON → array of blank values (robust to any non-scaffold payload).
  const values = useMemo<string[]>(() => {
    if (typeof value === 'string' && value.trim().startsWith('{')) {
      try {
        const parsed = JSON.parse(value);
        if (parsed && Array.isArray(parsed.scaffold)) {
          return blanks.map((_, i) => String(parsed.scaffold[i] ?? ''));
        }
      } catch { /* not scaffold JSON yet */ }
    }
    return blanks.map(() => '');
  }, [value, blanks]);

  const setBlank = (idx: number, val: string) => {
    const next = [...values];
    next[idx] = val;
    // Keep the "unanswered" semantics of the nav dots: all-empty → ''.
    onChange(next.some((v) => v.trim()) ? JSON.stringify({ scaffold: next }) : '');
  };

  // Which blank the keypad types into. Defaults to the first mathy one so the
  // keypad is useful before anything is tapped.
  const [focused, setFocused] = useState(0);
  // Which field really has focus (for its ink outline); `focused` above stays
  // on the last one so the keypad keeps a target.
  const [active, setActive] = useState<number | null>(null);
  const [demarcheOpen, setDemarcheOpen] = useState(false);
  const accessoryId = `scaffold-math-${React.useId()}`;

  // The web's order (ExamTake ScaffoldedAnswer): the question once, one row
  // per blank, and the worked reasoning (the template BEFORE its first blank)
  // behind "Voir la démarche". The phone used to print the whole template with
  // ①②③ in it, which for most questions repeats the question's own sentences,
  // and the row labels said them a third time ("repeated three times… do like
  // on the website", TestFlight Oct 2026).
  const demarche = useMemo(
    () => workedPart(String(question?.scaffold_text ?? ''), String(question?._displayText ?? question?.question ?? '')),
    [question?.scaffold_text, question?._displayText, question?.question],
  );

  // R26: one voice per question. If any option of any part needs math,
  // every option of the question is typeset ("b − 6 = 0" next to "±√6").
  const typesetGroup = optionGroupTypeset(blanks.flatMap((b, i) => {
    const p = parts[i] && typeof parts[i] === 'object' ? parts[i] : {};
    const opts = Array.isArray(p.options) && p.options.length ? p.options : Array.isArray(b?.options) ? b.options : [];
    return opts.map((o: any) => String(o ?? ''));
  }));

  if (blanks.length === 0) return null; // usesScaffold() guards this upstream

  return (
    <View style={{ gap: 12 }}>
      {/* One row per blank */}
      <View style={flat ? undefined : { borderTopWidth: 1, borderTopColor: colors.border }}>
      {blanks.map((blank, i) => {
        const part = parts[i] && typeof parts[i] === 'object' ? parts[i] : {};
        const rawOptions = Array.isArray(part.options) && part.options.length > 0
          ? part.options
          : Array.isArray(blank?.options) && blank.options.length > 0
            ? blank.options
            : null;
        // R26: a dotted blank in the label is the field itself: dropped.
        const label = dropBlankLeaders(String(blank?.label ?? part?.label ?? '').trim()) || t(`Étape ${i + 1}`, `Etap ${i + 1}`);
        const mathy = mathMode || looksMathy(
          typeof part?.answer === 'string' ? part.answer : undefined,
          typeof blank?.answer === 'string' ? blank.answer : undefined,
        );
        const current = values[i] ?? '';
        // R22: a lone blank drops its sentence label (it restates the
        // question); a symbol label ("J =") stays, it is part of the field.
        const single = blanks.length === 1;
        const key = typeof part?.answer === 'string' ? part.answer : typeof blank?.answer === 'string' ? blank.answer : '';
        const fieldTone = single ? tone : undefined;
        // R26: a lone field whose prompt already ends on its label ("… alors
        // z⁶ =") does not repeat it beside the field.
        const echoed = single && promptEndsOnLabel(String(question?._displayText ?? question?.question ?? ''), label);

        return (
          // One sheet of steps, hairline between them — never a stack of
          // shadowed cards. The step number is the only colour.
          // Practice sets (flat): spacing alone between the parts, no hairline (R18).
          <View key={i} style={{ paddingVertical: 12, gap: 10, borderBottomWidth: !flat && blanks.length > 1 && i < blanks.length - 1 ? 1 : 0, borderBottomColor: colors.border }}>
            {/* A short symbol label ("J") sits INLINE before its field as
                "J =", so it reads as the equation being completed; a long
                label stays above. The step number shows only with 2+ blanks. */}
            {(!rawOptions && inlineLabel(label)) || single ? null : (
              // flex-start, not baseline: a typeset label (a WebView) has no
              // baseline, which dropped the step number below it (R22).
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 10 }}>
                {blanks.length > 1 ? <Text style={{ fontFamily: fonts.heading, fontSize: 15, lineHeight: 21, color: colors.muted, fontVariant: ['tabular-nums'] }}>{i + 1}</Text> : null}
                <View style={{ flex: 1 }}>
                  {/* Native runs, not KaTeX: a label with "$b$" stays in the bold
                      label voice like the others (R22). */}
                  <MathRunsText text={unicodeMath(label)} style={{ fontSize: 15, lineHeight: 21, fontFamily: fonts.bold, color: colors.ink }} />
                </View>
              </View>
            )}

            {rawOptions ? (
              // Options (answer_parts kind: "dropdown"): quiet fill rows,
              // the chosen one outlined in ink blue — as on the web.
              <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
                {rawOptions.map((opt: any, oi: number) => {
                  const optValue = String(opt ?? '');
                  const selected = current === optValue;
                  return (
                    <OptionRow
                      key={oi}
                      label={optValue}
                      selected={selected}
                      onPress={() => setBlank(i, selected ? '' : optValue)}
                      labelNode={typesetGroup
                        ? <OptionMath label={optValue} style={{ fontSize: 15, lineHeight: 22, color: colors.ink }} />
                        : <MathRunsText text={unicodeMath(optValue)} style={{ fontSize: 15, lineHeight: 22, color: colors.ink }} />}
                    />
                  );
                })}
              </View>
            ) : (
              <View style={{ gap: 8 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                  {inlineLabel(label) && !echoed ? (
                    // R26: the label in the prompt's math voice (italic a,
                    // upright =), at the field's 17, never bold sans.
                    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
                      <MathText fit text={labelMath(label)} style={{ fontSize: 17, lineHeight: 23, color: colors.ink }} />
                    </View>
                  ) : null}
                  <TextInput
                    onFocus={() => { setFocused(i); setActive(i); }}
                    onBlur={() => setActive((a) => (a === i ? null : a))}
                    inputAccessoryViewID={mathMode && MATH_KEYS_AS_ACCESSORY ? accessoryId : undefined}
                    accessibilityLabel={inlineLabel(label) ? `${mathToText(label)} =` : mathToText(label)}
                    style={{
                      flex: 1,
                      backgroundColor: fieldTone === 'c' ? pq.okTint : fieldTone === 'w' ? pq.badTint : colors.surface,
                      borderWidth: 1.5,
                      borderColor: active === i ? colors.azure : 'transparent',
                      borderRadius: CORNER,
                      paddingHorizontal: 14,
                      minHeight: 52,
                      fontFamily: fonts.medium,
                      fontSize: 17,
                      color: colors.ink,
                    }}
                    value={current}
                    onChangeText={(v) => setBlank(i, v)}
                    placeholder={answerFormatExample(key) ?? t('Ta réponse', 'Repons ou')}
                    placeholderTextColor={colors.faint}
                    autoCapitalize="none"
                    autoCorrect={false}
                    returnKeyType={i < blanks.length - 1 ? 'next' : 'done'}
                  />
                </View>
                {mathy ? <AnswerReading value={current} /> : hasLatexMarkers(current) ? <MathPreview value={current} /> : null}
              </View>
            )}
          </View>
        );
      })}

      </View>

      {/* ONE keypad for the whole question, typing into the focused blank:
          above the keyboard on iOS, two wrapped rows here elsewhere. */}
      {mathMode ? (
        <MathChips accessoryFor={accessoryId} onInsert={(c) => setBlank(focused, (values[focused] ?? '') + c)} />
      ) : null}

      {/* The worked reasoning, on demand — as on the web. */}
      {showDemarche && demarche ? (
        <View style={{ gap: 8 }}>
          <TouchableOpacity
            onPress={() => setDemarcheOpen((v) => !v)}
            accessibilityRole="button"
            accessibilityState={{ expanded: demarcheOpen }}
            style={{ flexDirection: 'row', alignItems: 'center', gap: 6, alignSelf: 'flex-start', minHeight: 44 }}
          >
            <Text style={{ fontSize: 15, fontFamily: fonts.bold, color: colors.azure }}>
              {demarcheOpen ? t('Masquer la démarche', 'Kache demach la') : t('Voir la démarche', 'Wè demach la')}
            </Text>
            {demarcheOpen ? <Icon as={ChevronUp} color={colors.azure} size="sm" /> : <Icon as={ChevronDown} color={colors.azure} size="sm" />}
          </TouchableOpacity>
          {demarcheOpen ? (
            <View style={{ backgroundColor: colors.surface, padding: 16 }}>
              <MathText text={demarche} style={{ fontSize: 15, lineHeight: 21, color: colors.ink }} />
            </View>
          ) : null}
        </View>
      ) : null}
    </View>
  );
}
