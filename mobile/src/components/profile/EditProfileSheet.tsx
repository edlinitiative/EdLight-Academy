import React, { useRef } from 'react';
import { Modal, Platform, Pressable, Text, View } from 'react-native';
import { Pencil, X } from 'lucide-react-native';
import { SettingsRow } from './SettingsCard';
import PressableScale from '../ui/PressableScale';
import { useTheme, touch } from '../../theme/theme';
import { useReduceMotion } from '../../utils/motion';
import { CORNER } from '../../theme/theme';
import Icon from '../ui/Icon';

export type ProfileField = 'name' | 'grade' | 'school' | 'place' | 'track' | 'subjects' | 'target' | 'avatar' | 'exam' | 'score' | 'minutes';

/** One editable fact: its icon, label and current value (null = not set yet). */
export type ProfileFieldRow = { field: ProfileField; icon: React.ComponentType<any>; label: string; value: string | null };

/**
 * "Modifier" on the Profil identity card.
 *
 * From TestFlight feedback on build 63 ("how do we change your school?"): the
 * card showed "NS I · Collège …" beside a button labelled "Modifier" that only
 * ever opened the class picker. Each fact the card shows now has its own row
 * here, and each row opens the editor that already exists for it.
 *
 * Every editor is itself a Modal, and iOS cannot present one while another is
 * still dismissing — so the choice is held until this sheet is fully gone
 * (`onDismiss`, iOS only; Android has no such restriction).
 */
export default function EditProfileSheet({
  visible,
  isCreole,
  rows,
  onChoose,
  onClose,
  title,
  avatarRow = true,
}: {
  visible: boolean;
  isCreole: boolean;
  /** Sheet title; "Modifier mon profil" by default (Mon objectif passes its own). */
  title?: string;
  /** The trailing Avatar row (identity sheet only). */
  avatarRow?: boolean;
  /** Profil's "À propos de moi" fields, in the same order; the avatar row is added last. */
  rows: ProfileFieldRow[];
  onChoose: (field: ProfileField) => void;
  onClose: () => void;
}) {
  const { colors, fonts } = useTheme();
  const reduce = useReduceMotion();
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const pending = useRef<ProfileField | null>(null);

  const flush = () => {
    const f = pending.current;
    pending.current = null;
    if (f) onChoose(f);
  };

  const pick = (f: ProfileField) => {
    pending.current = f;
    onClose();
    if (Platform.OS !== 'ios') flush();
  };

  const notSet = t('Ajouter', 'Ajoute');

  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduce ? 'none' : 'slide'}
      onRequestClose={onClose}
      onDismiss={flush}
    >
      <Pressable
        style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.55)' }}
        onPress={onClose}
        accessibilityRole="button"
        accessibilityLabel={t('Fermer', 'Fèmen')}
      />
      <View
        accessibilityViewIsModal
        style={{
          // A floating sheet: the page ground, a small top corner.
          backgroundColor: colors.bg,
          borderTopLeftRadius: CORNER,
          borderTopRightRadius: CORNER,
          paddingHorizontal: 16,
          paddingTop: 12,
          paddingBottom: 34,
        }}
      >
        <View
          accessibilityElementsHidden
          importantForAccessibility="no-hide-descendants"
          style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, marginBottom: 8 }}
        />
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' }}>
          <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: colors.ink }}>
            {title ?? t('Modifier mon profil', 'Modifye pwofil mwen')}
          </Text>
          <PressableScale
            onPress={onClose}
            haptic={false}
            accessibilityRole="button"
            accessibilityLabel={t('Fermer', 'Fèmen')}
            style={{ width: touch.min, height: touch.min, alignItems: 'center', justifyContent: 'center', marginRight: -10 }}
          >
            <Icon as={X} size="lg" color={colors.muted} />
          </PressableScale>
        </View>

        <View style={{ marginTop: 8 }}>
        {rows.map((r) => (
          <SettingsRow
            key={r.field}
            icon={r.icon}
            label={r.label}
            value={r.value || notSet}
            valueTone={r.value ? 'ink' : undefined}
            onPress={() => pick(r.field)}
            accessibilityLabel={`${t('Modifier', 'Modifye')} ${r.label}, ${r.value || notSet}`}
          />
        ))}
        {avatarRow ? (
          <SettingsRow
            icon={Pencil}
            label={t('Avatar', 'Avatar')}
            onPress={() => pick('avatar')}
            accessibilityLabel={t('Modifier mon avatar', 'Modifye avatar mwen')}
          />
        ) : null}
        </View>
      </View>
    </Modal>
  );
}
