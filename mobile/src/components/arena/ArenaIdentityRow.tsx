import React from 'react';
import { Text, View } from 'react-native';
import { ChevronRight } from 'lucide-react-native';
import PressableScale from '../ui/PressableScale';
import { typeScale, radius } from '../../theme/theme';
import { useArenaColors, arenaType } from '../../theme/arenaTheme';
import { select } from '../../utils/haptics';
import Icon from '../ui/Icon';

/**
 * One line of "this is who is about to be registered".
 *
 * From TestFlight feedback on build 58: the lobby asked a student to tick "je
 * confirme que ces informations sont exactes" while showing them exactly one
 * piece of information — their school. The name that would appear on the
 * public board and the class that decides eligibility were both invisible, and
 * both unchangeable from here. A student whose class was wrong got a disabled
 * button and a sentence that read like a general notice.
 *
 * So each fact gets a row, each row is tappable, and a row that is blocking
 * registration says so in its own words rather than in a footnote.
 */
export default function ArenaIdentityRow({
  icon,
  label,
  value,
  placeholder,
  problem,
  onPress,
}: {
  icon: React.ReactNode;
  label: string;
  /** What is set today. Null renders `placeholder` in the muted tone. */
  value: string | null;
  placeholder: string;
  /** Why this row is stopping registration, in the student's language. */
  problem?: string | null;
  onPress: () => void;
}) {
  const colors = useArenaColors();
  const blocking = !!problem;

  return (
    <PressableScale
      onPress={() => { select(); onPress(); }}
      pressedScale={0.98}
      accessibilityRole="button"
      accessibilityLabel={`${label}: ${value ?? placeholder}`}
      accessibilityHint={problem ?? undefined}
      style={{
        padding: 13,
        borderRadius: radius.card,
        // A blocking problem is a danger wash, never a red outline.
        backgroundColor: blocking ? colors.dangerSoft : colors.surface,
        gap: 6,
      }}
    >
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
        {icon}
        <View style={{ flex: 1, gap: 1 }}>
          <Text style={[arenaType.label, { color: colors.muted }]}>{label}</Text>
          <Text numberOfLines={1} style={[typeScale.label, { color: value ? colors.ink : colors.faint }]}>
            {value ?? placeholder}
          </Text>
        </View>
        <Icon as={ChevronRight} color={colors.faint} size="sm" />
      </View>

      {problem ? (
        <Text style={[arenaType.status, { color: colors.danger }]}>{problem}</Text>
      ) : null}
    </PressableScale>
  );
}
