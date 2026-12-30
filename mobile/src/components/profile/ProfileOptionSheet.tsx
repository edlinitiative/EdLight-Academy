import React, { useEffect, useState } from 'react';
import { Modal, Pressable, ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, ChevronLeft, X } from 'lucide-react-native';
import PressableScale from '../ui/PressableScale';
import Button from '../ui/Button';
import { useTheme, touch } from '../../theme/theme';
import { useReduceMotion } from '../../utils/motion';
import { CORNER } from '../../theme/theme';
import Icon from '../ui/Icon';

export type SheetOption = { key: string; label: string; sub?: string };

/**
 * A bottom sheet of choices for one Profil field (filière, matières,
 * université visée, ville). Single choice: a tap saves and closes. Multiple
 * (`max` > 1): taps toggle, "Enregistrer" saves. Rows are 52pt, the chosen
 * ones carry an ink check; no hairlines, the same sheet as "Modifier mon
 * profil".
 *
 * `steps` makes it a two-step pick (département, then commune): the first
 * list's choice opens the second, with a back chevron.
 */
export default function ProfileOptionSheet({
  visible,
  title,
  options,
  value,
  max = 1,
  isCreole,
  onSave,
  onClose,
  next,
  grid = false,
}: {
  visible: boolean;
  title: string;
  options: SheetOption[];
  value: string[];
  max?: number;
  isCreole: boolean;
  onSave: (keys: string[]) => void;
  onClose: () => void;
  /** Optional second step: given the first choice, its own title + options (empty = save the first choice alone). */
  next?: (first: string) => { title: string; options: SheetOption[]; value: string[]; grid?: boolean } | null;
  /** Short values (numbers): four tiles a row instead of a tall list. */
  grid?: boolean;
}) {
  const { colors, fonts, isDark } = useTheme();
  const insets = useSafeAreaInsets();
  const reduce = useReduceMotion();
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const [picked, setPicked] = useState<string[]>(value);
  const [first, setFirst] = useState<string | null>(null);

  useEffect(() => {
    if (visible) { setPicked(value); setFirst(null); }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const step2 = first && next ? next(first) : null;
  const list = step2 ? step2.options : options;
  const heading = step2 ? step2.title : title;
  const multi = !step2 && max > 1;
  const tiles = step2 ? !!step2.grid : grid;

  const tap = (key: string) => {
    if (step2) { onSave([first as string, key]); onClose(); return; }
    if (multi) {
      setPicked((cur) => (cur.includes(key) ? cur.filter((k) => k !== key) : cur.length >= max ? cur : [...cur, key]));
      return;
    }
    if (next) {
      const s = next(key);
      if (s && s.options.length) { setFirst(key); setPicked(s.value); return; }
      onSave([key]); onClose(); return;
    }
    onSave([key]); onClose();
  };

  const chosen = step2 ? picked : multi ? picked : value;

  return (
    <Modal visible={visible} transparent animationType={reduce ? 'none' : 'slide'} onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.55)' }} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Fermer', 'Fèmen')} />
      <View
        accessibilityViewIsModal
        style={{ maxHeight: '75%', backgroundColor: isDark ? colors.surface : colors.bg, borderTopLeftRadius: CORNER, borderTopRightRadius: CORNER, paddingHorizontal: 16, paddingTop: 12, paddingBottom: Math.max(24, insets.bottom + 8) }}
      >
        <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: 8 }} />
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
          {step2 ? (
            <PressableScale onPress={() => setFirst(null)} haptic={false} accessibilityRole="button" accessibilityLabel={t('Retour', 'Retounen')} style={{ width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center', marginLeft: -12 }}>
              <Icon as={ChevronLeft} size="lg" color={colors.ink} />
            </PressableScale>
          ) : null}
          <Text accessibilityRole="header" style={{ flex: 1, fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: colors.ink }}>{heading}</Text>
          <PressableScale onPress={onClose} haptic={false} accessibilityRole="button" accessibilityLabel={t('Fermer', 'Fèmen')} style={{ width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center', marginRight: -10 }}>
            <Icon as={X} size="lg" color={colors.muted} />
          </PressableScale>
        </View>
        {multi ? (
          <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted, marginTop: 2 }}>
            {`${picked.length} / ${max}`}
          </Text>
        ) : null}

        <ScrollView key={first ?? 'first'} style={{ marginTop: 8 }} showsVerticalScrollIndicator={false}>
          {tiles ? (
            <View style={{ flexDirection: 'row', flexWrap: 'wrap', marginHorizontal: -4 }}>
              {list.map((o) => {
                const on = chosen.includes(o.key);
                return (
                  <View key={o.key} style={{ width: list.length === 5 ? '20%' : '25%', padding: 4 }}>
                    <Pressable onPress={() => tap(o.key)} accessibilityRole="button" accessibilityState={{ selected: on }}>
                      <View style={{ height: 48, borderRadius: CORNER, alignItems: 'center', justifyContent: 'center', backgroundColor: on ? colors.ink : isDark ? colors.surfaceAlt : colors.surface }}>
                        <Text style={{ fontFamily: on ? fonts.semibold : fonts.medium, fontSize: 15, color: on ? colors.bg : colors.ink }}>{o.label}</Text>
                      </View>
                    </Pressable>
                  </View>
                );
              })}
            </View>
          ) : list.map((o) => {
            const on = chosen.includes(o.key);
            return (
              <Pressable
                key={o.key}
                onPress={() => tap(o.key)}
                accessibilityRole={multi ? 'checkbox' : 'button'}
                accessibilityState={multi ? { checked: on } : { selected: on }}
              >
                {({ pressed }) => (
                  <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingVertical: 8, gap: 12, opacity: pressed ? 0.6 : 1 }}>
                    <View style={{ flex: 1 }}>
                      <Text style={{ fontFamily: on ? fonts.semibold : fonts.medium, fontSize: 15, lineHeight: 21, color: colors.ink }}>{o.label}</Text>
                      {o.sub ? <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{o.sub}</Text> : null}
                    </View>
                    {on ? <Icon as={Check} size="md" color={colors.azure} /> : null}
                  </View>
                )}
              </Pressable>
            );
          })}
        </ScrollView>

        {multi ? (
          <Button
            size="lg"
            fullWidth
            label={t('Enregistrer', 'Anrejistre')}
            onPress={() => { onSave(picked); onClose(); }}
            style={{ borderRadius: CORNER, marginTop: 12 }}
          />
        ) : null}
      </View>
    </Modal>
  );
}
