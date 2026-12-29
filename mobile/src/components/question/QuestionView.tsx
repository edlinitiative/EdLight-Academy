import React from 'react';
import { Text, TextInput, View } from 'react-native';
import { validate, type Block, type CompiledQuestion, type Response, type Widget } from '../../utils/question';
import MathText from '../MathText';
import ExamFigure from '../ExamFigure';
import { MathChips, MathPreview, AnswerReading, MATH_KEYS_AS_ACCESSORY } from '../ExamAnswerInput';
import { inlineLabel, labelMath } from '../ScaffoldAnswer';
import useStore from '../../contexts/store';
import { useColors, useTheme, typeScale, fonts } from '../../theme/theme';
import { mathToText } from '../../utils/mathText';
import { flowPieces } from '../../utils/flowPieces';
import MathRunsText, { renderRuns } from '../MathRunsText';
import { balanceMathAcrossBlanks } from '../../../../shared/mathBlanks';
import { CORNER } from '../../theme/theme';
import { soleTrailingBlank } from '../../utils/blankLayout';
import { answerFormatExample, unicodeMath } from '../../utils/autoMath';
import { usePq } from '../journey/practice/bdPractice';

/** A checked single-field answer: its field tinted right (c) or wrong (w). */
export type FieldTone = 'c' | 'w' | undefined;

/**
 * Renders a compiled question: the prompt is a document, and each answer is a
 * hole in it.
 *
 * The app used to draw the question text as one block and put a box underneath,
 * whatever the question was. A sentence with two blanks ("unis par une ____
 * liaison tandis qu'on trouve une ____ liaison") got one box, so one of the two
 * answers was literally impossible to give. 1,796 questions carry blanks and
 * 619 of them sit mid-sentence, which is why the prompt has to be able to hold
 * its own inputs rather than being a string to append a field to.
 *
 * Every decision about what input to show comes from the compiled widget, not
 * from re-reading `type` and `correct` here. That re-derivation, repeated
 * slightly differently on each surface, is what kept producing the same class
 * of bug in a new place after it was fixed in another.
 */

// A field inline in a sentence has to be wide enough to read what you typed but
// narrow enough that the sentence still reads as a sentence.
const INLINE_MIN_WIDTH = 128;

function useT() {
  const language = useStore((s) => s.language);
  return (fr: string, ht: string) => (language === 'ht' ? ht : fr);
}

/** The label a widget shows above itself, if it has one worth showing. */
function widgetLabel(w: Widget): string {
  return 'label' in w && w.label ? mathToText(String(w.label)) : '';
}

function ValidityNote({ widget, value }: { widget: Widget; value: Response[string] }) {
  const colors = useColors();
  const t = useT();
  const v = validate(widget, value);
  if (v.state !== 'invalid') return null;
  // Telling a student "wrong" for typing "douze" into a number field teaches
  // them nothing — they have not answered wrongly, they have not answered yet.
  const message = v.reason === 'not-a-number'
    ? t('Entre un nombre, par exemple 12 ou 3,5', 'Antre yon nimewo, tankou 12 oswa 3,5')
    : t('Complète toutes les parties', 'Konplete tout pati yo');
  return (
    <Text style={[typeScale.caption, { color: colors.warnInk, marginTop: 4 }]}>
      {message}
    </Text>
  );
}

/** One typed input. Inline fields sit in the sentence; block fields sit under a label. */
function WidgetInput({ widget, value, onChange, inline, fullWidth, mathy, hideLabel, tone }: {
  widget: Widget;
  value: Response[string];
  onChange: (v: string) => void;
  inline?: boolean;
  /** Inline field on its own line, full width (one blank ending the sentence). */
  fullWidth?: boolean;
  mathy?: boolean;
  /** R22: a question's only field drops its label (it restates the prompt). */
  hideLabel?: boolean;
  /** R22: the checked answer of a one-field question, tinted green / red. */
  tone?: FieldTone;
}) {
  const colors = useColors();
  const pq = usePq();
  const { radius, isDark } = useTheme();
  const t = useT();
  const text = typeof value === 'string' ? value : value == null ? '' : String(value);
  const accessoryId = `widget-math-${React.useId()}`;
  const [focused, setFocused] = React.useState(false);

  const numeric = widget.kind === 'numeric';
  // R22: a free-text key that is an equation / expression gets its FORMAT as
  // the placeholder ("Ex. y = 2x + 1"), never the answer.
  const placeholder = (widget.kind === 'text' ? answerFormatExample(widget.answer) : null) ?? t('Ta réponse', 'Repons ou');
  const field = {
    // Fields are a #F2F5FA fill with no border (premium pass round 3); a
    // checked one-field answer takes the verdict's tint (R22).
    backgroundColor: tone === 'c' ? pq.okTint : tone === 'w' ? pq.badTint : colors.surface,
    borderRadius: CORNER,
    paddingHorizontal: 12,
    paddingVertical: 8,
    fontFamily: fonts.regular,
    fontSize: 17,
    color: colors.ink,
    minHeight: 44,
  } as const;

  if (inline) {
    const input = (
      <TextInput
        value={text}
        onChangeText={onChange}
        // A decimal-capable keypad, not the full keyboard: our numbers are
        // written with a comma as often as a dot, so `decimal-pad` (which is
        // locale-aware) beats `numeric`.
        keyboardType={numeric ? 'decimal-pad' : 'default'}
        keyboardAppearance={isDark ? 'dark' : 'light'}
        autoCapitalize="none"
        autoCorrect={false}
        // Never "0": a number as placeholder reads as a pre-filled answer.
        placeholder={placeholder}
        placeholderTextColor={colors.faint}
        accessibilityLabel={widgetLabel(widget) || t('Réponse à compléter', 'Repons pou konplete')}
        style={fullWidth
          ? [field, { width: '100%', minHeight: 48, marginTop: 10, paddingHorizontal: 14, paddingVertical: 10 }]
          : [field, { minWidth: INLINE_MIN_WIDTH, textAlign: 'center', marginHorizontal: 2 }]}
      />
    );
    // R26: a full-width trailing field of a maths prompt shows its typeset
    // reading under it ("= −2π/3"); an in-sentence field has no room.
    if (fullWidth && mathy && !numeric) {
      return (
        <View style={{ gap: 6 }}>
          {input}
          <AnswerReading value={text} />
        </View>
      );
    }
    return input;
  }

  const unit = numeric && widget.unit ? String(widget.unit) : '';
  const keys = mathy && !numeric;
  // R26: a symbol label ("z⁶", "a") sits before its field as "z⁶ =", set
  // in the prompt's math voice at the field's size; a sentence label stays
  // above in the label voice.
  const rawLabel = widgetLabel(widget) && !hideLabel ? String((widget as any).label) : '';
  const symbolLabel = rawLabel && inlineLabel(rawLabel) ? labelMath(rawLabel) : '';
  return (
    <View style={{ gap: 6 }}>
      {rawLabel && !symbolLabel ? (
        <MathRunsText text={unicodeMath(rawLabel)} style={[typeScale.label, { color: colors.muted }]} />
      ) : null}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
        {symbolLabel ? (
          <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
            <MathText fit text={symbolLabel} style={{ fontSize: 17, lineHeight: 23, color: colors.ink }} />
          </View>
        ) : null}
        <TextInput
          inputAccessoryViewID={keys && MATH_KEYS_AS_ACCESSORY ? accessoryId : undefined}
          accessibilityLabel={symbolLabel ? `${widgetLabel(widget)} =` : undefined}
          onFocus={() => setFocused(true)}
          onBlur={() => setFocused(false)}
          value={text}
          onChangeText={onChange}
          keyboardType={numeric ? 'decimal-pad' : 'default'}
          keyboardAppearance={isDark ? 'dark' : 'light'}
          autoCapitalize="none"
          autoCorrect={false}
          multiline={!numeric}
          placeholder={placeholder}
          placeholderTextColor={colors.faint}
          style={[field, { flex: 1, minHeight: numeric ? 48 : tone ? 52 : 96, paddingVertical: 12, borderRadius: CORNER, borderWidth: 1.5, borderColor: focused ? colors.azure : 'transparent' }]}
          textAlignVertical={numeric ? 'center' : 'top'}
        />
        {unit ? (
          // The unit is shown, never demanded: the answer is the number, and a
          // student who types "3,14 m" is not wrong for saying the unit too.
          <Text style={[typeScale.body, { color: colors.muted }]}>{unit}</Text>
        ) : null}
      </View>
      {keys ? <MathChips accessoryFor={accessoryId} onInsert={(c) => onChange(text + c)} /> : null}
      {!numeric ? (mathy ? <AnswerReading value={text} /> : <MathPreview value={text} />) : null}
      <ValidityNote widget={widget} value={value} />
    </View>
  );
}

export { flowPieces } from '../../utils/flowPieces';

/**
 * The prompt, with its inputs in place. Text is laid out word by word in one
 * wrapping row, so a field sits in the sentence rather than under it.
 */
function Prompt({ blocks, widgets, response, onChange, autoMath, tone, mathy }: {
  blocks: Block[];
  widgets: Record<string, Widget>;
  response: Response;
  onChange: (id: string, v: string) => void;
  autoMath?: boolean;
  tone?: FieldTone;
  /** A maths question: the trailing field shows its typeset reading (R26). */
  mathy?: boolean;
}) {
  const colors = useColors();
  const hasHole = blocks.some((b) => b.type === 'widget');

  if (!hasHole) {
    return (
      <View style={{ gap: 12 }}>
        {blocks.map((block, i) => (block.type === 'text'
          // Raw: MathText typesets delimited LaTeX and falls back to
          // mathToText itself. Transforming first strips the `$…$` and makes
          // the KaTeX path unreachable.
          ? <MathText key={`t${i}`} text={block.content} autoMath={autoMath} style={{ fontSize: 17, color: colors.ink, lineHeight: 26 }} />
          : block.type === 'figure' ? <ExamFigure key={`f${i}`} description={block.description} /> : null))}
      </View>
    );
  }

  // A blank inside a formula leaves each neighbouring run with an unmatched
  // `$`; close and reopen the formula around it, as the web does.
  const textIdx = blocks.map((b, i) => (b.type === 'text' ? i : -1)).filter((i) => i >= 0);
  const balanced = balanceMathAcrossBlanks(textIdx.map((i) => (blocks[i] as Extract<Block, { type: 'text' }>).content));
  const runText = new Map(textIdx.map((bi, k) => [bi, balanced[k]]));

  // One blank ending the sentence: the field goes full width on its own line
  // under it (a big target), the punctuation after the blank is dropped.
  const trailing = soleTrailingBlank(blocks);
  // The prompt's own 17/26 (as every other prompt, MathText included); the
  // taller 31 only where a field sits inside a line and needs the room.
  const word = { fontFamily: fonts.regular, fontSize: 17, lineHeight: trailing ? 26 : 31, color: colors.ink } as const;
  const holeAt = blocks.findIndex((b) => b.type === 'widget');
  if (trailing) {
    // R22: the sentence before a trailing blank is a plain paragraph, so it
    // takes the same typeset path (KaTeX, auto math) as a prompt without one;
    // the field sits full width under it.
    const hole = blocks[holeAt] as Extract<Block, { type: 'widget' }>;
    const widget = widgets[hole.id];
    return (
      <View style={{ gap: 2 }}>
        {blocks.slice(0, holeAt).map((block, i) => (block.type === 'text'
          ? <MathText key={`t${i}`} text={runText.get(i) ?? block.content} autoMath={autoMath} style={{ fontSize: 17, color: colors.ink, lineHeight: 26 }} />
          : block.type === 'figure' ? <ExamFigure key={`f${i}`} description={block.description} /> : null))}
        {widget ? (
          <WidgetInput widget={widget} value={response[hole.id] ?? ''} onChange={(v) => onChange(hole.id, v)} inline fullWidth tone={tone} mathy={mathy} />
        ) : null}
      </View>
    );
  }
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center' }}>
      {blocks.map((block, i) => {
        if (trailing && i > holeAt) return null;
        if (block.type === 'text') {
          return flowPieces(autoMath ? unicodeMath(runText.get(i) ?? block.content) : runText.get(i) ?? block.content).map((p, j) => (p.kind === 'break'
            ? <View key={`t${i}-${j}`} style={{ width: '100%', height: 0 }} />
            : <Text key={`t${i}-${j}`} style={word}>{renderRuns(p.runs, word.fontSize, { color: word.color, fontFamily: word.fontFamily })}</Text>));
        }
        if (block.type === 'figure') {
          return (
            <View key={`f${i}`} style={{ width: '100%' }}>
              <ExamFigure description={block.description} />
            </View>
          );
        }
        const widget = widgets[block.id];
        if (!widget) return null;
        return (
          <WidgetInput
            key={block.id}
            widget={widget}
            value={response[block.id] ?? ''}
            onChange={(v) => onChange(block.id, v)}
            inline
            fullWidth={trailing}
            tone={tone}
          />
        );
      })}
    </View>
  );
}

export default function QuestionView({ question, response, onChange, mathy, header, autoMath, tone }: {
  question: CompiledQuestion;
  response: Response;
  onChange: (id: string, value: string) => void;
  mathy?: boolean;
  /** Typeset unmarked math in the prompt (maths / physics): utils/autoMath. */
  autoMath?: boolean;
  /** The checked answer of a one-field question: its field tinted (R22). */
  tone?: FieldTone;
  /** Drawn at the top of the prompt card (the "Question 1 / 20 · 4 pts" row),
   *  so header, sentence and blanks sit in ONE card as on the web. */
  header?: React.ReactNode;
}) {

  // Widgets already placed in the prompt are answered there; the rest get a
  // field below it.
  const inPrompt = new Set(
    question.prompt.filter((b): b is Extract<Block, { type: 'widget' }> => b.type === 'widget').map((b) => b.id),
  );
  const below = Object.keys(question.widgets).filter((id) => !inPrompt.has(id));
  // R22: one field = no label above it and the verdict tint once checked;
  // several fields keep their labels (the per-field lines carry the result).
  const single = Object.keys(question.widgets).length === 1;

  return (
    // r8: 20pt from the question to its field.
    <View style={{ gap: 20 }}>
      {/* Boards (2026-12-27): the stem sits straight on the page, as on the
          web's exam screen — no card around it. */}
      <View style={{ gap: 14 }}>
        {header}
        <Prompt
          blocks={question.prompt}
          widgets={question.widgets}
          response={response}
          onChange={onChange}
          autoMath={autoMath}
          tone={single ? tone : undefined}
          mathy={mathy}
        />
      </View>

      {below.map((id) => (
        <WidgetInput
          key={id}
          widget={question.widgets[id]}
          value={response[id] ?? ''}
          onChange={(v) => onChange(id, v)}
          mathy={mathy}
          hideLabel={single}
          tone={single ? tone : undefined}
        />
      ))}
    </View>
  );
}
