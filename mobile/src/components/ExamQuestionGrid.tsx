import React from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import useStore from '../contexts/store';
import { useColors, typeScale, fonts } from '../theme/theme';
import PressableScale from './ui/PressableScale';
import { TextLink } from './bd';
import Button from './ui/Button';
import { calmTitle } from './ExamSectionContext';

/**
 * The exam's question overview — the phone version of the web's sidebar
 * (src/pages/ExamTake.tsx: the grid grouped by section with x/y per section,
 * "N questions sans réponse · Aller à la suivante", and the legend).
 *
 * The horizontal rail only shows a handful of pills at a time; on a 20-question
 * paper with four parts the student could not see which part they were in or
 * which questions were still empty.
 */
export default function ExamQuestionGrid({
  visible, onClose, sections, total, current, filled, onGoto, onSubmit, submitting, isExtra, practice,
}: {
  visible: boolean;
  onClose: () => void;
  sections: { title: string; start: number; end: number }[];
  total: number;
  current: number;
  filled: (i: number) => boolean;
  onGoto: (i: number) => void;
  /** "Remettre" lives here (and on the last question), not in the top bar. */
  onSubmit?: () => void;
  submitting?: boolean;
  /**
   * Questions inserted during a practice session (a re-ask, a re-test,
   * utils/teachLoop isPlannedQuestion). They get no cell and are not counted,
   * so the sheet's "n/N" and numbers match the header's planned "4/9" (R20);
   * the session reaches them in order.
   */
  isExtra?: (i: number) => boolean;
  /**
   * A practice set (daily, diagnostic, chapter set: R22). While questions are
   * still open the one primary action is the next unanswered question, and
   * "Remettre" steps down to a quiet link; once all are answered it is the
   * primary again. A Bac paper keeps "Remettre" as its primary throughout.
   */
  practice?: boolean;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const isCreole = useStore((s) => s.language) === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  const groups = sections.length ? sections : [{ title: t('Questions', 'Kesyon'), start: 0, end: total - 1 }];
  const counted = (i: number) => !isExtra?.(i);
  const unanswered: number[] = [];
  let plannedTotal = 0;
  for (let i = 0; i < total; i++) {
    if (!counted(i)) continue;
    plannedTotal++;
    if (!filled(i)) unanswered.push(i);
  }
  // In a practice set the primary returns to the first open question, the
  // current one included (on an empty Q1 it says "question 1", not "2").
  const nextEmpty = practice && unanswered.includes(current)
    ? current
    : unanswered.find((i) => i > current) ?? unanswered[0];
  /** The number the student sees for a question (planned cells only, 1-based). */
  const shownNumber = (idx: number) => {
    let n = 0;
    for (let i = 0; i <= idx; i++) if (counted(i)) n++;
    return n;
  };
  const goNextFirst = !!practice && unanswered.length > 0 && nextEmpty != null;
  const nextLabel = goNextFirst
    ? t(`Aller à la question ${shownNumber(nextEmpty)}`, `Ale nan kesyon ${shownNumber(nextEmpty)}`)
    : '';

  const go = (i: number) => { onGoto(i); onClose(); };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(11,18,32,0.4)' }} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Fermer', 'Fèmen')} />
      <View style={{ maxHeight: '80%', backgroundColor: colors.bg, paddingBottom: insets.bottom + 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8 }}>
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 20, letterSpacing: -0.4, color: colors.ink }}>{t('Ta progression', 'Pwogrè ou')}</Text>
            <Text style={[typeScale.meta, { color: colors.faint, fontVariant: ['tabular-nums'] }]}>
              {plannedTotal - unanswered.length}/{plannedTotal} {t('répondues', 'reponn')}
            </Text>
          </View>
          <PressableScale onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Fermer', 'Fèmen')} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}>
            <X color={colors.muted} size={22} />
          </PressableScale>
        </View>

        <ScrollView contentContainerStyle={{ paddingHorizontal: 16, paddingBottom: 8, gap: 18 }}>
          {unanswered.length > 0 && nextEmpty != null ? (
            <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, paddingVertical: 12, borderTopWidth: 1, borderBottomWidth: 1, borderColor: colors.border }}>
              <Text style={{ fontFamily: fonts.heading, fontSize: 17, color: colors.ink, fontVariant: ['tabular-nums'] }}>{unanswered.length}</Text>
              <Text style={[typeScale.bodyMd, { flex: 1, color: colors.muted }]}>
                {t(`question${unanswered.length > 1 ? 's' : ''} sans réponse`, 'kesyon san repons')}
              </Text>
              {goNextFirst ? null : <TextLink small label={t('Aller à la suivante', 'Ale nan pwochen an')} onPress={() => go(nextEmpty)} />}
            </View>
          ) : null}

          {groups.map((g, gi) => {
            const cells: number[] = [];
            for (let i = g.start; i <= g.end; i++) if (counted(i)) cells.push(i);
            const count = cells.length;
            let done = 0;
            for (const i of cells) if (filled(i)) done++;
            return (
              <View key={gi} style={{ gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={{ flex: 1, fontFamily: fonts.bold, fontSize: 15, color: colors.ink }} numberOfLines={1}>{calmTitle(g.title)}</Text>
                  <Text style={[typeScale.meta, { color: colors.muted, fontVariant: ['tabular-nums'] }]}>{done}/{count}</Text>
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {cells.map((i, k) => {
                    const active = i === current;
                    const ok = filled(i);
                    return (
                      <PressableScale
                        key={i}
                        onPress={() => go(i)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        accessibilityLabel={`${t('Question', 'Kesyon')} ${k + 1}, ${active ? t('ouverte', 'louvri') : ok ? t('répondue', 'reponn') : t('sans réponse', 'san repons')}`}
                        style={{
                          width: 44, height: 44, alignItems: 'center', justifyContent: 'center',
                          // Same code as the rail: open = 2pt ink-blue
                          // underline, answered = ink, the rest muted.
                          borderBottomWidth: 2, borderBottomColor: active ? colors.azure : 'transparent',
                        }}
                      >
                        <Text style={{ fontFamily: active ? fonts.heading : fonts.bold, fontSize: 15, color: active || ok ? colors.ink : colors.muted, fontVariant: ['tabular-nums'] }}>{k + 1}</Text>
                      </PressableScale>
                    );
                  })}
                </View>
              </View>
            );
          })}

          {goNextFirst ? (
            <View style={{ marginTop: 6, gap: 4, alignItems: 'center' }}>
              <Button
                label={nextLabel}
                accessibilityLabel={nextLabel}
                onPress={() => go(nextEmpty)}
                size="lg"
                fullWidth
              />
              {onSubmit ? <TextLink small label={t('Remettre', 'Remèt')} onPress={onSubmit} /> : null}
            </View>
          ) : onSubmit ? (
            <Button
              label={t('Remettre', 'Remèt')}
              accessibilityLabel={t('Remettre', 'Remèt')}
              onPress={onSubmit}
              loading={!!submitting}
              size="lg"
              fullWidth
              style={{ marginTop: 6 }}
            />
          ) : null}
        </ScrollView>
      </View>
    </Modal>
  );
}
