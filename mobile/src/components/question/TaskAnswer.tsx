/**
 * The inputs for tasks the question's type doesn't name (shared/question/task):
 * putting things in order, building a sentence from its words, linking two
 * columns, Vrai / Faux and a printed list of choices. Plus the plain writing
 * field for written answers that are not essays.
 *
 * Every one stores plain text, so the results screen, the web and the grader
 * read the answer as it is. Filled rows, corner 10, no captions.
 */
import React, { useMemo, useRef, useState } from 'react';
import { Animated, PanResponder, Text, TextInput, View } from 'react-native';
import { Check, ChevronDown, ChevronUp, GripVertical, X } from 'lucide-react-native';
import useStore from '../../contexts/store';
import { useColors, useTheme, fonts, CORNER } from '../../theme/theme';
import {
  boolValue, pairAnswer, parsePairAnswer, parseReorderAnswer, reorderAnswer,
  type BoolTask, type ChoiceTask, type PairTask, type ReorderTask, type Task,
} from '../../../../shared/question/task';
import { dropSlot, moveItem, slotShift } from '../../utils/dragOrder';
import { countWords } from '../../../../shared/essayWorkshop';
import { quantityLabel } from '../../../../shared/question/layout';
import { select, tapLight, tapMedium } from '../../utils/haptics';
import MathText from '../MathText';
import PressableScale from '../ui/PressableScale';
import Icon from '../ui/Icon';
import { OptionRow } from '../ExamBits';

type Tx = (fr: string, ht: string) => string;
type Marks = { correct: boolean }[] | undefined;

function useTx(): Tx {
  const isCreole = useStore((s) => s.language) === 'ht';
  return (fr, ht) => (isCreole ? ht : fr);
}

const textStyle = (ink: string) => ({ fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: ink });

// ── Putting things in order ─────────────────────────────────────────────────

const ROW_GAP = 8;

/**
 * Rows dragged up and down by their handle; the arrows do the same for
 * VoiceOver and for a finger that would rather tap. The page's scrolling is
 * held while a row is in the air (onDragChange).
 */
function ReorderList({ task, value, onChange, onDragChange, marks, t }: {
  task: ReorderTask; value: string; onChange: (v: string) => void;
  onDragChange?: (dragging: boolean) => void; marks: Marks; t: Tx;
}) {
  const colors = useColors();
  const { isDark } = useTheme();
  const order = useMemo(() => {
    const given = parseReorderAnswer(task, value);
    return given && given.length === task.items.length ? given : task.items.map((_, i) => i);
  }, [task, value]);
  const [drag, setDrag] = useState<{ from: number; to: number } | null>(null);
  const dy = useRef(new Animated.Value(0)).current;
  const heights = useRef<Record<number, number>>({});
  // The responders are made once per item: they read the latest of these.
  const live = useRef({ order, onChange, onDragChange });
  live.current = { order, onChange, onDragChange };
  const target = useRef({ from: 0, to: 0 });

  const commit = (from: number, to: number) => {
    if (from === to || to < 0 || to >= live.current.order.length) return;
    live.current.onChange(reorderAnswer(task, moveItem(live.current.order, from, to)));
  };

  const responders = useMemo(() => task.items.map((_, item) => {
    const end = () => {
      const { from, to } = target.current;
      dy.setValue(0);
      setDrag(null);
      live.current.onDragChange?.(false);
      commit(from, to);
    };
    return PanResponder.create({
      onStartShouldSetPanResponder: () => true,
      onMoveShouldSetPanResponder: () => true,
      onPanResponderTerminationRequest: () => false,
      onShouldBlockNativeResponder: () => true,
      onPanResponderGrant: () => {
        const from = live.current.order.indexOf(item);
        target.current = { from, to: from };
        dy.setValue(0);
        setDrag({ from, to: from });
        live.current.onDragChange?.(true);
        tapMedium();
      },
      onPanResponderMove: (_e, g) => {
        dy.setValue(g.dy);
        const { from } = target.current;
        const rows = live.current.order.map((i) => (heights.current[i] ?? 56) + ROW_GAP);
        const to = dropSlot(rows, from, g.dy);
        if (to !== target.current.to) {
          target.current = { from, to };
          setDrag({ from, to });
          tapLight();
        }
      },
      onPanResponderRelease: end,
      onPanResponderTerminate: end,
    });
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }), [task]);

  return (
    <View style={{ gap: ROW_GAP }}>
      {order.map((item, pos) => {
        const lifted = drag?.from === pos;
        const lift = drag ? (heights.current[order[drag.from]] ?? 56) + ROW_GAP : 0;
        const mark = marks?.[pos];
        const fill = mark ? (mark.correct ? colors.successSoft : colors.dangerSoft) : lifted ? colors.azureSoft : colors.surface;
        const arrow = (to: number, icon: any, label: string) => {
          const off = to < 0 || to >= order.length;
          return (
            <PressableScale
              onPress={() => { select(); commit(pos, to); }}
              disabled={off}
              disabledOpacity={0.3}
              accessibilityRole="button"
              accessibilityLabel={`${label} : ${task.items[item]}`}
              hitSlop={{ top: 0, bottom: 0, left: 4, right: 4 }}
              style={{ width: 40, height: 32, alignItems: 'center', justifyContent: 'center' }}
            >
              <Icon as={icon} color={colors.muted} size="sm" />
            </PressableScale>
          );
        };
        return (
          <Animated.View
            key={item}
            onLayout={(e) => { heights.current[item] = e.nativeEvent.layout.height; }}
            style={{
              flexDirection: 'row', alignItems: 'center', borderRadius: CORNER, backgroundColor: fill, minHeight: 64,
              zIndex: lifted ? 2 : 0,
              transform: [{ translateY: lifted ? dy : drag ? slotShift(pos, drag.from, drag.to) * lift : 0 }],
              ...(lifted ? { shadowColor: '#000', shadowOpacity: isDark ? 0.5 : 0.12, shadowRadius: 10, shadowOffset: { width: 0, height: 4 }, elevation: 4 } : null),
            }}
          >
            <View
              {...responders[item].panHandlers}
              accessible
              accessibilityLabel={`${pos + 1}. ${task.items[item]}`}
              accessibilityActions={[{ name: 'increment', label: t('Monter', 'Monte') }, { name: 'decrement', label: t('Descendre', 'Desann') }]}
              onAccessibilityAction={(e) => commit(pos, e.nativeEvent.actionName === 'increment' ? pos - 1 : pos + 1)}
              style={{ flex: 1, flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, paddingLeft: 10, alignSelf: 'stretch' }}
            >
              <Icon as={GripVertical} color={colors.faint} size="md" />
              <Text style={{ width: 18, fontFamily: fonts.bold, fontSize: 15, color: colors.muted, fontVariant: ['tabular-nums'] }}>{pos + 1}</Text>
              <View style={{ flex: 1 }} pointerEvents="none">
                <MathText text={task.items[item]} style={textStyle(colors.ink)} />
              </View>
            </View>
            <View style={{ paddingRight: 2, paddingVertical: 2 }}>
              {arrow(pos - 1, ChevronUp, t('Monter', 'Monte'))}
              {arrow(pos + 1, ChevronDown, t('Descendre', 'Desann'))}
            </View>
          </Animated.View>
        );
      })}
    </View>
  );
}

/** A sentence built by tapping its words; tap a placed word to take it back. */
function WordOrder({ task, value, onChange, marks, t }: {
  task: ReorderTask; value: string; onChange: (v: string) => void; marks: Marks; t: Tx;
}) {
  const colors = useColors();
  const placed = useMemo(() => parseReorderAnswer(task, value) ?? [], [task, value]);
  const set = (next: number[]) => { select(); onChange(reorderAnswer(task, next)); };
  const chip = (i: number, onPress: () => void, fill: string, used: boolean, label: string) => (
    <PressableScale
      key={i}
      onPress={onPress}
      disabled={used}
      disabledOpacity={0.25}
      accessibilityRole="button"
      accessibilityLabel={`${label} : ${task.items[i]}`}
      style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: CORNER, justifyContent: 'center', backgroundColor: fill }}
    >
      <Text style={{ fontFamily: fonts.medium, fontSize: 16, color: colors.ink }}>{task.items[i]}</Text>
    </PressableScale>
  );
  const answerFill = marks?.[0] ? (marks[0].correct ? colors.successSoft : colors.dangerSoft) : colors.surface;
  return (
    <View style={{ gap: 16 }}>
      <View
        accessibilityLabel={`${t('Ta phrase', 'Fraz ou a')} : ${value}`}
        style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, minHeight: 68, padding: 12, borderRadius: CORNER, backgroundColor: answerFill }}
      >
        {placed.map((i) => chip(i, () => set(placed.filter((x) => x !== i)), colors.azureSoft, false, t('Retirer', 'Retire')))}
      </View>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
        {task.items.map((_, i) => chip(i, () => set([...placed, i]), colors.surface, placed.includes(i), t('Ajouter', 'Ajoute')))}
      </View>
    </View>
  );
}

// ── Linking two columns / sorting into categories ───────────────────────────

/** Short choices sit as chips under each item; long ones open as a list. */
function Pairs({ task, value, onChange, marks, t }: {
  task: PairTask; value: string; onChange: (v: string) => void; marks: Marks; t: Tx;
}) {
  const colors = useColors();
  const picks = useMemo(() => parsePairAnswer(task, value) ?? task.left.map(() => null), [task, value]);
  const [open, setOpen] = useState<number | null>(null);
  const chips = task.choices.length <= 4 && task.choices.every((c) => c.length <= 22);
  const pick = (row: number, choice: number) => {
    select();
    const next = picks.slice();
    next[row] = next[row] === choice ? null : choice;
    onChange(pairAnswer(task, next));
    setOpen(null);
  };
  return (
    <View style={{ gap: 16 }}>
      {task.left.map((left, row) => {
        const chosen = picks[row];
        const mark = marks?.[row];
        const fill = mark ? (mark.correct ? colors.successSoft : colors.dangerSoft) : chosen != null ? colors.azureSoft : colors.surface;
        return (
          <View key={row} style={{ gap: 8 }}>
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
              {mark ? <Icon as={mark.correct ? Check : X} color={mark.correct ? colors.successInk : colors.dangerInk} size="sm" /> : null}
              <View style={{ flex: 1 }}>
                <MathText text={left} style={{ ...textStyle(colors.ink), fontFamily: fonts.medium }} />
              </View>
            </View>
            {chips ? (
              <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                {task.choices.map((c, i) => (
                  <PressableScale
                    key={i}
                    onPress={() => pick(row, i)}
                    accessibilityRole="radio"
                    accessibilityState={{ checked: chosen === i }}
                    accessibilityLabel={`${left} : ${c}`}
                    style={{ minHeight: 44, paddingHorizontal: 14, borderRadius: CORNER, justifyContent: 'center', backgroundColor: chosen === i ? fill : colors.surface }}
                  >
                    <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: colors.ink }}>{c}</Text>
                  </PressableScale>
                ))}
              </View>
            ) : (
              <>
                <PressableScale
                  onPress={() => { select(); setOpen(open === row ? null : row); }}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: open === row }}
                  accessibilityLabel={`${left} : ${chosen != null ? task.choices[chosen] : t('Choisir', 'Chwazi')}`}
                  pressedScale={0.99}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 52, paddingHorizontal: 14, paddingVertical: 12, borderRadius: CORNER, backgroundColor: fill }}
                >
                  <View style={{ flex: 1 }} pointerEvents="none">
                    {chosen != null
                      ? <MathText text={task.choices[chosen]} style={textStyle(colors.ink)} />
                      : <Text style={textStyle(colors.faint)}>{t('Choisir', 'Chwazi')}</Text>}
                  </View>
                  <Icon as={open === row ? ChevronUp : ChevronDown} color={colors.muted} size="sm" />
                </PressableScale>
                {open === row ? (
                  <View style={{ gap: 6, paddingLeft: 12 }}>
                    {task.choices.map((c, i) => (
                      <OptionRow key={i} label={c} selected={chosen === i} onPress={() => pick(row, i)} />
                    ))}
                  </View>
                ) : null}
              </>
            )}
          </View>
        );
      })}
    </View>
  );
}

// ── One choice ──────────────────────────────────────────────────────────────

type ToneOf = (value: string, selected: boolean) => 'ok' | 'bad' | undefined;

function Choices({ options, selected, onPick, toneOf, letters }: {
  options: string[]; selected: (o: string) => boolean; onPick: (o: string) => void; toneOf?: ToneOf; letters: boolean;
}) {
  return (
    <View accessibilityRole="radiogroup" style={{ gap: 8 }}>
      {options.map((o, i) => (
        <OptionRow
          key={i}
          letter={letters ? String.fromCharCode(65 + i) : undefined}
          label={quantityLabel(o) ?? o}
          selected={selected(o)}
          tone={toneOf?.(o, selected(o))}
          onPress={() => onPick(o)}
        />
      ))}
    </View>
  );
}

function Bool({ task, value, onChange, toneOf }: { task: BoolTask; value: string; onChange: (v: string) => void; toneOf?: ToneOf }) {
  const given = boolValue(value);
  return (
    <Choices
      options={task.labels}
      selected={(o) => given != null && given === boolValue(o)}
      onPick={onChange}
      toneOf={toneOf}
      letters={false}
    />
  );
}

export default function TaskAnswer({ task, value, onChange, onDragChange, toneOf, marks }: {
  task: Task;
  value: string;
  onChange: (v: string) => void;
  onDragChange?: (dragging: boolean) => void;
  /** Choice rows once checked. */
  toneOf?: ToneOf;
  /** Per row verdicts once checked (grader blankResults). */
  marks?: Marks;
}) {
  const t = useTx();
  if (task.kind === 'reorder') {
    return task.unit === 'words'
      ? <WordOrder task={task} value={value} onChange={onChange} marks={marks} t={t} />
      : <ReorderList task={task} value={value} onChange={onChange} onDragChange={onDragChange} marks={marks} t={t} />;
  }
  if (task.kind === 'pairs') return <Pairs task={task} value={value} onChange={onChange} marks={marks} t={t} />;
  if (task.kind === 'bool') return <Bool task={task} value={value} onChange={onChange} toneOf={toneOf} />;
  const choice = task as ChoiceTask;
  return <Choices options={choice.options} selected={(o) => o === value} onPick={onChange} toneOf={toneOf} letters />;
}

/** A written answer that is not an essay: one roomy field and its word count. */
export function WritingAnswer({ value, onChange }: { value: string; onChange: (v: string) => void }) {
  const colors = useColors();
  const { isDark } = useTheme();
  const t = useTx();
  const words = countWords(value);
  return (
    <View style={{ gap: 8 }}>
      <TextInput
        value={value}
        onChangeText={onChange}
        multiline
        textAlignVertical="top"
        placeholder={t('Ta réponse', 'Repons ou')}
        accessibilityLabel={t('Ta réponse', 'Repons ou')}
        placeholderTextColor={colors.faint}
        keyboardAppearance={isDark ? 'dark' : 'light'}
        style={{ backgroundColor: colors.surface, borderRadius: CORNER, padding: 14, fontSize: 17, lineHeight: 24, color: colors.ink, minHeight: 180 }}
      />
      {words ? (
        <Text style={{ alignSelf: 'flex-end', fontFamily: fonts.regular, fontSize: 13, color: colors.muted, fontVariant: ['tabular-nums'] }}>
          {words} {words > 1 ? t('mots', 'mo') : t('mot', 'mo')}
        </Text>
      ) : null}
    </View>
  );
}
