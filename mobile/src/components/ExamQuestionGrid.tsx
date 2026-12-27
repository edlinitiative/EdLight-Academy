import React from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { X } from 'lucide-react-native';
import useStore from '../contexts/store';
import { useColors, typeScale, fonts } from '../theme/theme';
import PressableScale from './ui/PressableScale';
import { TextLink } from './bd';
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
  visible, onClose, sections, total, current, filled, onGoto,
}: {
  visible: boolean;
  onClose: () => void;
  sections: { title: string; start: number; end: number }[];
  total: number;
  current: number;
  filled: (i: number) => boolean;
  onGoto: (i: number) => void;
}) {
  const colors = useColors();
  const insets = useSafeAreaInsets();
  const isCreole = useStore((s) => s.language) === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  const groups = sections.length ? sections : [{ title: t('Questions', 'Kesyon'), start: 0, end: total - 1 }];
  const unanswered: number[] = [];
  for (let i = 0; i < total; i++) if (!filled(i)) unanswered.push(i);
  const nextEmpty = unanswered.find((i) => i > current) ?? unanswered[0];

  const go = (i: number) => { onGoto(i); onClose(); };

  return (
    <Modal visible={visible} transparent animationType="slide" onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(11,18,32,0.4)' }} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Fermer', 'Fèmen')} />
      <View style={{ maxHeight: '80%', backgroundColor: colors.bg, borderTopLeftRadius: 14, borderTopRightRadius: 14, paddingBottom: insets.bottom + 16 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', paddingHorizontal: 16, paddingTop: 14, paddingBottom: 8 }}>
          <View style={{ flex: 1 }}>
            <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 19, letterSpacing: -0.4, color: colors.ink }}>{t('Ta progression', 'Pwogrè ou')}</Text>
            <Text style={[typeScale.meta, { color: colors.faint, fontVariant: ['tabular-nums'] }]}>
              {total - unanswered.length}/{total} {t('répondues', 'reponn')}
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
              <TextLink small label={t('Aller à la suivante', 'Ale nan pwochen an')} onPress={() => go(nextEmpty)} />
            </View>
          ) : null}

          {groups.map((g, gi) => {
            const count = g.end - g.start + 1;
            let done = 0;
            for (let i = g.start; i <= g.end; i++) if (filled(i)) done++;
            return (
              <View key={gi} style={{ gap: 10 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
                  <Text style={{ flex: 1, fontFamily: fonts.bold, fontSize: 15, color: colors.ink }} numberOfLines={1}>{calmTitle(g.title)}</Text>
                  <Text style={[typeScale.meta, { color: colors.muted, fontVariant: ['tabular-nums'] }]}>{done}/{count}</Text>
                </View>
                <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
                  {Array.from({ length: count }, (_, k) => {
                    const i = g.start + k;
                    const active = i === current;
                    const ok = filled(i);
                    return (
                      <PressableScale
                        key={i}
                        onPress={() => go(i)}
                        accessibilityRole="button"
                        accessibilityState={{ selected: active }}
                        accessibilityLabel={`${t('Question', 'Kesyon')} ${i + 1}, ${active ? t('ouverte', 'louvri') : ok ? t('répondue', 'reponn') : t('sans réponse', 'san repons')}`}
                        style={{
                          width: 44, height: 44, borderRadius: 6, alignItems: 'center', justifyContent: 'center',
                          backgroundColor: active ? colors.ink : ok ? colors.azureSoft : colors.surface,
                        }}
                      >
                        <Text style={{ fontFamily: fonts.heading, fontSize: 14, color: active ? colors.bg : ok ? colors.azureInk : colors.muted, fontVariant: ['tabular-nums'] }}>{k + 1}</Text>
                      </PressableScale>
                    );
                  })}
                </View>
              </View>
            );
          })}

          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 14 }}>
            {[
              { c: colors.ink, l: t('Question ouverte', 'Kesyon louvri') },
              { c: colors.azureSoft, l: t('Répondu', 'Reponn') },
              { c: colors.surface, l: t('Sans réponse', 'San repons') },
            ].map((x) => (
              <View key={x.l} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
                <View style={{ width: 12, height: 12, borderRadius: 3, backgroundColor: x.c, borderWidth: x.c === colors.surface ? 1 : 0, borderColor: colors.border }} />
                <Text style={[typeScale.caption, { color: colors.faint }]}>{x.l}</Text>
              </View>
            ))}
          </View>
        </ScrollView>
      </View>
    </Modal>
  );
}
