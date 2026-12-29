import React, { useMemo, useState } from 'react';
import { Modal, View, Text, TouchableOpacity, ScrollView, StyleSheet, Pressable, PanResponder, useWindowDimensions } from 'react-native';
import Animated, { useSharedValue, useAnimatedStyle, withTiming, interpolate, Easing } from 'react-native-reanimated';
import type { ExplainSurface } from '../../../shared/explainContext';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { X, RotateCcw, Check } from 'lucide-react-native';
import { useAppData } from '../hooks/useData';
import useStore from '../contexts/store';
import { recordQuizBankAnswer } from '../services/skillStore';
import { FLASHCARD_WEIGHT } from '../utils/skills';
import { useColors, fonts, radiusA, type Palette } from '../theme/theme';
import { Tabs, StatNumber, TextLink } from './bd';
import { selectCardsScoped, toInt, type PracticeCard as Card } from '../utils/practiceCards';
import PracticeRunner from './journey/practice/PracticeRunner';
import { AnswerStatus, Rich } from './journey/practice/Answer';
import { itemFromCard, tally, statusOf, type Tally } from './journey/practice/session';
import { pickQuizSiblings } from '../utils/similarQuestions';
import { toPracticeCard } from '../utils/practiceCards';
import { trackJourney } from '../utils/learningJourney';
import Button from './ui/Button';
import {
  lessonMastery, masteryLabel, masteryColor, masteryNextStep, applyExerciseScore, type MasteryLevel,
} from '../utils/mastery';
import { success } from '../utils/haptics';
import { MasteryMeter } from './MasteryMeter';
import { modalAnimation, isReduceMotionOn, useReduceMotion } from '../utils/motion';
import Icon from './ui/Icon';

// Cards come from the shared quiz bank (Firestore `quizzes`), keyed by
// subject_code + unit_no + lesson_no — the same source the web flashcards /
// Exercices read. See utils/practiceCards for the field-shape quirks.
function useLessonCards(subjectCode?: string, unitNo?: any, lessonNo?: any): { cards: Card[]; scope: 'lesson' | 'chapter' | 'none'; isLoading: boolean } {
  const { data, isLoading } = useAppData();
  const raw: any[] = data?.quizBank?.raw ?? [];
  const res = useMemo(
    () => selectCardsScoped(raw, subjectCode, unitNo, lessonNo, { includeUngradable: true }),
    [raw, subjectCode, unitNo, lessonNo],
  );
  return { ...res, isLoading };
}

// ─── Flashcards ───────────────────────────────────────────────────────────────

function Flashcards({ cards, isCreole, onExercices, onRate }: {
  cards: Card[];
  isCreole: boolean;
  onExercices?: () => void;
  /** « À revoir » (false) / « Je sais » (true): the first rating of each card feeds Révision and the skill model. */
  onRate?: (card: Card, knows: boolean) => void;
}) {
  const colors = useColors();
  const styles = makeStyles(colors);
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const reduceMotion = useReduceMotion();
  const { height: screenH } = useWindowDimensions();
  /** The deck being studied: all cards, or only the ones marked « À revoir ». */
  const [deck, setDeck] = useState<Card[]>(cards);
  const [idx, setIdx] = useState(0);
  const [flipped, setFlipped] = useState(false);
  const [known, setKnown] = useState<Set<string>>(new Set());
  const [review, setReview] = useState<Set<string>>(new Set());
  const [done, setDone] = useState(false);
  const rot = useSharedValue(0); // 0 = front, 180 = back
  React.useEffect(() => { setDeck(cards); setIdx(0); setFlipped(false); setKnown(new Set()); setReview(new Set()); setDone(false); }, [cards]);

  const card = deck[idx];
  const turnTo = (back: boolean) => {
    setFlipped(back);
    rot.value = reduceMotion
      ? (back ? 180 : 0)
      : withTiming(back ? 180 : 0, { duration: 350, easing: Easing.out(Easing.cubic) });
  };
  const show = (i: number) => { rot.value = 0; setFlipped(false); setIdx(i); };
  const go = (d: number) => {
    const n = idx + d;
    if (n < 0) return;
    if (n >= deck.length) { setDone(true); return; }
    show(n);
  };
  // One signal per card per opening: a second pass on « Revoir les cartes »
  // is practice, like a second try.
  const rated = React.useRef<Set<string>>(new Set());
  React.useEffect(() => { rated.current = new Set(); }, [cards]);
  const grade = (knows: boolean) => {
    if (!card) return;
    const id = card.id;
    if (!rated.current.has(String(id))) { rated.current.add(String(id)); onRate?.(card, knows); }
    setKnown((k) => { const x = new Set(k); if (knows) x.add(id); else x.delete(id); return x; });
    setReview((r) => { const x = new Set(r); if (knows) x.delete(id); else x.add(id); return x; });
    go(1);
  };

  // Swipe left = next card, right = previous (simple, no gesture library).
  const pan = React.useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_e, g) => Math.abs(g.dx) > 18 && Math.abs(g.dx) > Math.abs(g.dy) * 1.5,
    onPanResponderRelease: (_e, g) => { if (g.dx < -60) go(1); else if (g.dx > 60) go(-1); },
  }), [idx, deck.length]); // eslint-disable-line react-hooks/exhaustive-deps

  // Front and back faces: a real 3D turn (perspective + rotateY); with Reduce
  // Motion the faces cross-fade instead.
  const frontStyle = useAnimatedStyle(() => reduceMotion
    ? { opacity: interpolate(rot.value, [0, 90, 180], [1, 0, 0]) }
    : { transform: [{ perspective: 1200 }, { rotateY: `${rot.value}deg` }], opacity: rot.value < 90 ? 1 : 0 });
  const backStyle = useAnimatedStyle(() => reduceMotion
    ? { opacity: interpolate(rot.value, [0, 90, 180], [0, 0, 1]) }
    : { transform: [{ perspective: 1200 }, { rotateY: `${rot.value - 180}deg` }], opacity: rot.value >= 90 ? 1 : 0 });

  if (done) {
    const toReview = deck.filter((c) => review.has(c.id));
    return (
      <View style={{ flex: 1, padding: 20, justifyContent: 'center' }}>
        <View style={{ alignItems: 'center' }}>
          <StatNumber value={known.size} unit={` / ${deck.length}`} unitSize={20} size={44} />
          <Text style={{ fontFamily: fonts.regular, fontSize: 15, color: colors.muted, marginTop: 4 }}>{t('maîtrisées', 'metrize')}</Text>
        </View>
        <View style={{ gap: 12, marginTop: 32 }}>
          {toReview.length > 0 ? (
            <Button
              label={t(`Revoir les ${toReview.length} cartes`, `Revize ${toReview.length} kat yo`)}
              icon={<Icon as={RotateCcw} color="#FFFFFF" size="md" />}
              onPress={() => { setDeck(toReview); setKnown(new Set()); setReview(new Set()); setDone(false); show(0); }}
              size="lg"
              fullWidth
            />
          ) : (
            <Button
              label={t('Recommencer', 'Rekòmanse')}
              icon={<Icon as={RotateCcw} color="#FFFFFF" size="md" />}
              onPress={() => { setDeck(cards); setKnown(new Set()); setReview(new Set()); setDone(false); show(0); }}
              size="lg"
              fullWidth
            />
          )}
          {onExercices ? <Button label={t('Exercices', 'Egzèsis')} variant="secondary" size="lg" fullWidth onPress={onExercices} /> : null}
        </View>
      </View>
    );
  }
  if (!card) return null;

  const cardH = Math.round(screenH * 0.56);
  return (
    <View style={{ flex: 1, paddingHorizontal: 16, paddingTop: 14 }}>
      {/* Progress: one slim segment per card, "1 / 5" small at the right. */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        <View style={{ flex: 1, flexDirection: 'row', gap: 4 }}>
          {deck.map((c, i) => (
            <View key={c.id ?? i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i < idx ? colors.azure : i === idx ? colors.azureBorder : colors.border }} />
          ))}
        </View>
        <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted, fontVariant: ['tabular-nums'] }}>{idx + 1} / {deck.length}</Text>
      </View>

      <View style={{ flex: 1, justifyContent: 'center' }} {...pan.panHandlers}>
        <Pressable
          onPress={() => turnTo(!flipped)}
          accessibilityRole="button"
          accessibilityLabel={flipped ? `${t('Réponse', 'Repons')} : ${card.answer}` : `Question : ${card.question}`}
          accessibilityHint={flipped ? t('Touche pour revoir la question', 'Touche pou wè kesyon an') : t('Touche pour voir la réponse', 'Touche pou wè repons lan')}
          style={{ height: cardH }}
        >
          <Animated.View style={[styles.face, frontStyle]}>
            <Text style={styles.faceLabel}>Question</Text>
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }} showsVerticalScrollIndicator={false}>
              <Rich text={card.question} style={styles.cardText} />
            </ScrollView>
            <View style={styles.flipCorner}><Icon as={RotateCcw} color={colors.muted} size="md" /></View>
          </Animated.View>
          <Animated.View style={[styles.face, styles.faceBack, backStyle]}>
            <Rich text={card.question} style={styles.backQuestion} />
            <View style={{ height: StyleSheet.hairlineWidth, backgroundColor: colors.border, marginVertical: 16 }} />
            <ScrollView style={{ flex: 1 }} contentContainerStyle={{ flexGrow: 1, justifyContent: 'center' }} showsVerticalScrollIndicator={false}>
              <Rich text={card.answer} style={styles.cardText} />
              {card.explanation ? <Rich text={card.explanation} style={styles.cardExpl} /> : null}
            </ScrollView>
            <View style={styles.flipCorner}><Icon as={RotateCcw} color={colors.muted} size="md" /></View>
          </Animated.View>
        </Pressable>
      </View>

      {/* Before the turn: one centred « Retourner ». After: « À revoir » / « Je sais ». */}
      <View style={{ flexDirection: 'row', gap: 12, paddingBottom: 12 }}>
        {flipped ? (
          <>
            <TouchableOpacity onPress={() => grade(false)} style={[styles.bigBtn, { backgroundColor: colors.azureSoft }]} accessibilityRole="button" accessibilityLabel={t('À revoir', 'Pou revize')}>
              <Icon as={RotateCcw} color={colors.azure} size="md" />
              <Text style={[styles.bigBtnLabel, { color: colors.azure }]}>{t('À revoir', 'Pou revize')}</Text>
            </TouchableOpacity>
            <TouchableOpacity onPress={() => grade(true)} style={[styles.bigBtn, { backgroundColor: colors.azureFill }]} accessibilityRole="button" accessibilityLabel={t('Je sais', 'Mwen konnen')}>
              <Icon as={Check} color="#FFFFFF" size="md" />
              <Text style={[styles.bigBtnLabel, { color: '#FFFFFF' }]}>{t('Je sais', 'Mwen konnen')}</Text>
            </TouchableOpacity>
          </>
        ) : (
          <TouchableOpacity onPress={() => turnTo(true)} style={[styles.bigBtn, { backgroundColor: colors.azureFill }]} accessibilityRole="button" accessibilityLabel={t('Retourner la carte', 'Vire kat la')}>
            <Icon as={RotateCcw} color="#FFFFFF" size="md" />
            <Text style={[styles.bigBtnLabel, { color: '#FFFFFF' }]}>{t('Retourner', 'Vire')}</Text>
          </TouchableOpacity>
        )}
      </View>
    </View>
  );
}

// ─── Exercices (MCQ) ──────────────────────────────────────────────────────────
//
// The same runner, answer anatomy and tally as the quiz bank and Révision
// (components/journey/practice): one try, then result · your answer · the
// expected one · the authored explanation (or an honest "none" line). A card
// whose key matches no option is shown as "non corrigée automatiquement" —
// never marked wrong, never sent to Révision, never counted in the score.

export function Exercices({
  cards, isCreole, onFinish, onAnswer, resultLevel, renderDone, onStart, explainSurface, moreLikeThis, compact = false,
}: {
  /** P4-R5: the lesson sheet's compact question type (PracticeRunner `compact`). */
  compact?: boolean;
  cards: Card[];
  isCreole: boolean;
  /** Percent right among the GRADED cards; not called when none could be graded. */
  onFinish?: (pct: number) => void;
  /** Fired for each graded answer — feeds the missed-question review map. */
  onAnswer?: (card: Card, correct: boolean) => void;
  /** The lesson's mastery level after the score was recorded. */
  resultLevel?: MasteryLevel;
  /** Replace the default end screen (Révision draws its own). */
  renderDone?: (args: { tally: Tally; restart: () => void }) => React.ReactNode;
  onStart?: () => void;
  /**
   * Révision passes 'revision': "Explique-moi" on each wrong answer, live
   * (needs an ExplainProvider above). A lesson's scored exercises omit it.
   */
  explainSurface?: ExplainSurface;
  /**
   * "3 de plus comme celle-ci" under a wrong answer: returns false (no link)
   * when the chapter has no sibling, else opens the side run when tapped.
   */
  moreLikeThis?: { has: (card: Card) => boolean; open: (card: Card) => void };
}) {
  const colors = useColors();
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const items = useMemo(() => cards.map((c) => itemFromCard(c)), [cards]);
  const byId = useMemo(() => new Map(cards.map((c) => [c.id, c])), [cards]);
  const [round, setRound] = useState(0);
  const [done, setDone] = useState<Tally | null>(null);
  const restart = () => { setDone(null); setRound((r) => r + 1); };

  React.useEffect(() => { if (items.length > 0) onStart?.(); }, [round]); // eslint-disable-line react-hooks/exhaustive-deps

  if (done) {
    if (renderDone) return <>{renderDone({ tally: done, restart })}</>;
    const nextStep = resultLevel ? masteryNextStep(resultLevel, isCreole) : null;
    return (
      <ScrollView alwaysBounceVertical={false} contentContainerStyle={{ padding: 20, gap: 14 }}>
        {done.scored > 0 ? (
          <View style={{ alignItems: 'center', gap: 2 }}>
            <Text style={{ fontFamily: fonts.numeral, fontSize: 44, lineHeight: 50, letterSpacing: -1, color: colors.ink, fontVariant: ['tabular-nums'] }}>
              {done.correct}
              <Text style={{ fontFamily: fonts.headingBold, fontSize: 20, letterSpacing: 0, color: colors.muted }}>{`  / ${done.scored}`}</Text>
            </Text>
            <Text style={{ fontFamily: fonts.regular, fontSize: 15, color: colors.muted }}>{t('bonnes réponses', 'bon repons')}</Text>
          </View>
        ) : (
          <Text style={{ fontFamily: fonts.regular, fontSize: 15, color: colors.muted, textAlign: 'center' }}>
            {t('Pas de correction automatique', 'Pa gen koreksyon otomatik')}
          </Text>
        )}
        <View style={{ gap: 6 }}>
          <TallyRow kind="correct" n={done.correct} label={t('Correctes', 'Kòrèk')} t={t} />
          <TallyRow kind="incorrect" n={done.incorrect} label={t('Ratées', 'Rate')} t={t} />
          {done.ungraded > 0 ? <TallyRow kind="ungraded" n={done.ungraded} label={t('Non corrigées automatiquement', 'Pa korije otomatikman')} t={t} /> : null}
        </View>
        {/* The score alone says nothing lasting — the level is what was earned. */}
        {resultLevel ? (
          <View style={{ alignItems: 'center', marginTop: 4, gap: 8 }}>
            <MasteryMeter level={resultLevel} />
            <Text style={{ fontFamily: fonts.medium, fontSize: 13, color: masteryColor(resultLevel, colors) }}>
              {masteryLabel(resultLevel, isCreole)}
            </Text>
          </View>
        ) : null}
        {nextStep ? (
          <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted, textAlign: 'center' }}>
            {t('Prochaine étape', 'Pwochen etap')} : <Text style={{ fontFamily: fonts.medium, color: colors.ink }}>{nextStep}</Text>
          </Text>
        ) : null}
        <Button label={t('Recommencer ces questions', 'Rekòmanse kesyon sa yo')} onPress={restart} variant="secondary" size="lg" fullWidth />
      </ScrollView>
    );
  }
  if (items.length === 0) return null;

  return (
    <PracticeRunner
      key={round}
      items={items}
      mode="quiz"
      chrome="minimal"
      compact={compact}
      title=""
      t={t}
      explainSurface={explainSurface}
      liveExplain={!!explainSurface}
      afterCorrection={moreLikeThis ? (item, entry) => {
        const card = byId.get(item.id);
        if (!card || statusOf(item, entry) !== 'incorrect' || !moreLikeThis.has(card)) return null;
        return (
          <View style={{ marginTop: 12, alignItems: 'flex-start' }}>
            <TextLink small label={t('3 de plus comme celle-ci', '3 lòt tankou sa a')} onPress={() => moreLikeThis.open(card)} />
          </View>
        );
      } : undefined}
      onAnswer={(item, _entry, outcome) => {
        const card = byId.get(item.id);
        if (card && outcome != null) onAnswer?.(card, outcome);
      }}
      onFinish={(log) => {
        const tl = tally(items, log);
        if (tl.scored > 0) onFinish?.((tl.correct / tl.scored) * 100);
        setDone(tl);
      }}
      onExit={() => {}}
    />
  );
}

function TallyRow({ kind, n, label, t }: { kind: 'correct' | 'incorrect' | 'ungraded' | 'unanswered'; n: number; label: string; t: (fr: string, ht: string) => string }) {
  const colors = useColors();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
      <AnswerStatus kind={kind} t={t} label={label} />
      <Text style={{ fontFamily: fonts.heading, fontSize: 17, color: colors.ink, fontVariant: ['tabular-nums'] }}>{n}</Text>
    </View>
  );
}

// ─── Modal shell ──────────────────────────────────────────────────────────────

export default function LessonPractice({
  visible, onClose, subjectCode, unitNo, lessonNo, lessonId,
  initialMode = 'flashcards', isCreole = false,
}: {
  visible: boolean;
  onClose: () => void;
  subjectCode?: string;
  unitNo?: any;
  lessonNo?: any;
  /** Which lesson these exercises count towards. Omit and nothing is recorded. */
  lessonId?: string;
  initialMode?: 'flashcards' | 'exercices';
  isCreole?: boolean;
}) {
  const colors = useColors();
  const styles = makeStyles(colors);
  const [mode, setMode] = useState<'flashcards' | 'exercices'>(initialMode);
  const { cards, scope, isLoading } = useLessonCards(subjectCode, unitNo, lessonNo);
  // Flashcards need an answer to flip to: a card with no usable key is
  // exercise-only, where it is shown as "non corrigée automatiquement".
  const flashCards = useMemo(() => cards.filter((c) => c.gradable !== false), [cards]);
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const recordLessonScore = useStore((s) => s.recordLessonScore);
  const recordReviewOutcome = useStore((s) => s.recordReviewOutcome);
  const lessonProgress = useStore((s) => (lessonId ? s.progress[lessonId] : undefined));
  const level = lessonMastery(lessonProgress);

  // Keep the tab in sync with whichever button opened the sheet.
  React.useEffect(() => { if (visible) setMode(initialMode); }, [visible, initialMode]);

  // "3 de plus comme celle-ci": up to 3 gradable questions of the same chapter
  // as a missed one, run on top of the exercises (which stay mounted so the
  // student comes back to where they were). Answers feed Révision and the
  // skill model; the side run does not change the lesson's score.
  const { data: appData } = useAppData();
  const raw: any[] = appData?.quizBank?.raw ?? [];
  const [side, setSide] = useState<Card[] | null>(null);
  React.useEffect(() => { if (!visible) setSide(null); }, [visible]);
  const deckIds = useMemo(() => new Set(cards.map((c) => String(c.id))), [cards]);
  const siblingsOf = React.useCallback((card: Card, n: number) => {
    const row = raw.find((r) => String(r?.id) === String(card.id));
    if (!row) return [];
    const usable = (r: any) => { const c = toPracticeCard(r, 0); return !!c && c.gradable !== false; };
    return pickQuizSiblings(row, raw, n, { exclude: deckIds, seed: new Date().toDateString(), usable })
      .map((r, i) => toPracticeCard(r, i))
      .filter((c): c is Card => !!c);
  }, [raw, deckIds]);
  const moreLikeThis = useMemo(() => ({
    has: (card: Card) => siblingsOf(card, 1).length > 0,
    open: (card: Card) => { const got = siblingsOf(card, 3); if (got.length) setSide(got); },
  }), [siblingsOf]);
  const recordAnswer = (card: Card, ok: boolean) => {
    recordReviewOutcome(card.id, ok, {
      subjectCode,
      unitNo: toInt(unitNo) ?? undefined,
      lessonId,
    });
    recordQuizBankAnswer(card.id, ok, { subjectCode, unitNo }, 'lesson');
  };
  // Flashcards are self-rated: « À revoir » puts the card in Révision and
  // « Je sais » climbs its ladder; the skill model hears both at low weight
  // and never counts them toward "Maîtrisé" (utils/skills FLASHCARD_WEIGHT).
  const rateFlashcard = (card: Card, knows: boolean) => {
    recordReviewOutcome(card.id, knows, { subjectCode, unitNo: toInt(unitNo) ?? undefined, lessonId });
    recordQuizBankAnswer(card.id, knows, { subjectCode, unitNo }, 'flashcard', FLASHCARD_WEIGHT);
  };

  return (
    <Modal visible={visible} animationType={modalAnimation(isReduceMotionOn(), 'slide')} onRequestClose={onClose}>
      {/* Own provider so safe-area insets resolve inside the RN Modal window. */}
      <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
        {/* Header — underlined tabs on the white page, a hairline under (Boards). */}
        <View style={styles.header}>
          <Tabs<'flashcards' | 'exercices'>
            items={[
              { key: 'flashcards', label: isCreole ? 'Kat etid' : 'Flashcards' },
              { key: 'exercices', label: isCreole ? 'Egzèsis' : 'Exercices' },
            ]}
            value={mode}
            onChange={setMode}
            style={{ flex: 1, marginBottom: -1 }}
          />
          <TouchableOpacity onPress={onClose} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }} accessibilityRole="button" accessibilityLabel={t('Fermer', 'Fèmen')}>
            <Icon as={X} color={colors.ink} size="lg" />
          </TouchableOpacity>
        </View>

        {cards.length === 0 ? (
          <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28 }}>
            <Text style={{ fontFamily: fonts.regular, fontSize: 15, color: colors.muted, textAlign: 'center' }}>
              {isLoading
                ? t('Chargement des questions…', 'N ap chaje kesyon yo…')
                : t('Aucun exercice pour ce chapitre.', 'Pa gen egzèsis pou chapit sa a.')}
            </Text>
          </View>
        ) : mode === 'flashcards' ? (
          flashCards.length > 0 ? <Flashcards cards={flashCards} isCreole={isCreole} onExercices={() => setMode('exercices')} onRate={lessonId ? rateFlashcard : undefined} /> : (
            <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 12 }}>
              <Text style={{ fontFamily: fonts.regular, fontSize: 15, color: colors.muted, textAlign: 'center' }}>
                {t('Pas de flashcards pour cette leçon.', 'Pa gen kat etid pou leson sa a.')}
              </Text>
              <TextLink label={t('Faire les exercices', 'Fè egzèsis yo')} onPress={() => setMode('exercices')} />
            </View>
          )
        ) : (
          <View style={{ flex: 1 }}>
          {side ? (
            <Exercices
              key={side.map((c) => c.id).join(',')}
              compact
              cards={side}
              isCreole={isCreole}
              onAnswer={recordAnswer}
              renderDone={({ tally: tl }) => (
                <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', padding: 28, gap: 16 }}>
                  {tl.scored > 0 ? (
                    <Text style={{ fontFamily: fonts.numeral, fontSize: 44, lineHeight: 50, letterSpacing: -1, color: colors.ink, fontVariant: ['tabular-nums'] }}>
                      {tl.correct}
                      <Text style={{ fontFamily: fonts.headingBold, fontSize: 20, letterSpacing: 0, color: colors.muted }}>{`  / ${tl.scored}`}</Text>
                    </Text>
                  ) : null}
                  <Button label={t('Reprendre les exercices', 'Retounen nan egzèsis yo')} onPress={() => setSide(null)} variant="secondary" size="lg" fullWidth />
                </View>
              )}
            />
          ) : null}
          <View style={{ flex: 1, display: side ? 'none' : 'flex' }}>
          <Exercices
            compact
            cards={cards}
            isCreole={isCreole}
            resultLevel={lessonId ? level : undefined}
            moreLikeThis={moreLikeThis}
            onStart={() => trackJourney('practice_started', { source: 'lesson_sheet', mode: 'exercices', count: cards.length, scope })}
            onAnswer={recordAnswer}
            onFinish={(pct) => {
              if (!lessonId) return;
              const before = lessonMastery(lessonProgress);
              recordLessonScore(lessonId, pct);
              // Earning a rung is the moment worth feeling. Compare against the
              // level the record WOULD reach, not the (stale) render-time one.
              const after = lessonMastery(
                applyExerciseScore(lessonProgress, pct, Date.now()) ?? lessonProgress,
              );
              if (after !== before) success();
              trackJourney('practice_completed', { source: 'lesson_sheet', mode: 'exercices', pct: Math.round(pct) });
            }}
          />
          </View>
          </View>
        )}
      </SafeAreaView>
      </SafeAreaProvider>
    </Modal>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  header: {
    flexDirection: 'row', alignItems: 'center', gap: 8,
    paddingLeft: 16, paddingRight: 10, paddingTop: 4, backgroundColor: colors.bg,
    borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border,
  },
  face: {
    position: 'absolute', top: 0, left: 0, right: 0, bottom: 0,
    // R2: flat (no shadows in the kit): the card is the screen's one tonal block.
    backgroundColor: colors.surface, borderRadius: radiusA.hero, padding: 22, paddingTop: 20,
    backfaceVisibility: 'hidden',
  },
  faceBack: {},
  faceLabel: { fontFamily: fonts.medium, fontSize: 13, color: colors.ink },
  // P4-R5 (owner: "sizes way too big"): the card's text 20/28, not 22.
  cardText: { fontFamily: fonts.heading, fontSize: 20, color: colors.ink, textAlign: 'center', lineHeight: 28, letterSpacing: -0.3 },
  backQuestion: { fontFamily: fonts.regular, fontSize: 15, color: colors.muted, lineHeight: 20 },
  cardExpl: { fontFamily: fonts.regular, fontSize: 15, color: colors.muted, textAlign: 'center', marginTop: 14, lineHeight: 22 },
  flipCorner: { position: 'absolute', right: 16, bottom: 16 },
  bigBtn: { flex: 1, height: 48, borderRadius: radiusA.button, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8 },
  bigBtnLabel: { fontFamily: fonts.heading, fontSize: 15, letterSpacing: -0.1 },
  disabled: { opacity: 0.4 },
});
