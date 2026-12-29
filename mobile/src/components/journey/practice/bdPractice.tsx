/**
 * Boards pieces for practice (web src/styles/bd-practice.css), kept inside the
 * practice folder so the shared bd/ kit stays untouched:
 *
 *   usePq     the status colours and their tints (ok / bad / warn)
 *   Seg       bd Segmented's look (surface track, white chosen segment, no
 *             border) plus radio semantics, per-option labels and disabled
 *   Bar       the 4px mastery / progress bar (bd-bar)
 *   Status    an icon and words in colour, never a capsule (pq-status)
 */
import React from 'react';
import { View, Text, Pressable, StyleProp, ViewStyle } from 'react-native';
import { Check, X, AlertCircle, Circle, HelpCircle, RotateCcw } from 'lucide-react-native';
import { useTheme, fonts } from '../../../theme/theme';
import { tapLight } from '../../../utils/haptics';
import AppIcon from '../../ui/Icon';

export function usePq() {
  const { isDark } = useTheme();
  return isDark
    ? { ok: '#5FD394', bad: '#FF8A8A', warn: '#F5B556', okTint: '#10291C', badTint: '#33171B', warnTint: '#2E2312', onKey: '#06101F' }
    : { ok: '#0F7A43', bad: '#C62828', warn: '#B45309', okTint: '#E8F5EC', badTint: '#FDECEC', warnTint: '#FDF3E3', onKey: '#FFFFFF' };
}

/**
 * The bd Segmented control (components/bd), drawn the same way: #F2F5FA
 * track, the chosen option white, no border, no shadow, square corners. Kept
 * for the radio semantics, per-option accessibility labels and disabled
 * options that Segmented does not take. `compact` sizes options to their
 * words instead of stretching them.
 */
export function Seg<K extends string>({ options, value, onChange, style, label, compact = false }: {
  options: { key: K; label: string; accessibilityLabel?: string; disabled?: boolean }[];
  value: K; onChange: (k: K) => void; style?: StyleProp<ViewStyle>; label?: string; compact?: boolean;
}) {
  const { colors } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label}
      style={[{ flexDirection: 'row', gap: compact ? 18 : 0 }, compact ? { alignSelf: 'flex-start' } : null, style]}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable key={o.key} disabled={o.disabled}
            onPress={() => { if (!on) { tapLight(); onChange(o.key); } }}
            accessibilityRole="radio" accessibilityState={{ checked: on, disabled: !!o.disabled }}
            accessibilityLabel={o.accessibilityLabel ?? o.label}
            hitSlop={6}
            style={compact ? undefined : { flex: 1 }}>
            <View style={{
              // Same look as bd Segmented (r4): text options, chosen = ink bold + 2pt underline.
              ...(compact ? { minHeight: 32 } : { minHeight: 36, paddingHorizontal: 8 }),
              alignItems: 'center', justifyContent: 'center',
              borderBottomWidth: 2, borderBottomColor: on ? colors.azure : 'transparent', opacity: o.disabled ? 0.45 : 1,
            }}>
              <Text numberOfLines={1} style={{ fontFamily: on ? fonts.bold : fonts.medium, fontSize: 15, color: on ? colors.ink : colors.muted }}>{o.label}</Text>
            </View>
          </Pressable>
        );
      })}
    </View>
  );
}

export function Bar({ pct, style, color }: { pct: number; style?: StyleProp<ViewStyle>; color?: string }) {
  const { colors } = useTheme();
  return (
    <View style={[{ height: 4, borderRadius: 2, overflow: 'hidden', backgroundColor: colors.border }, style]}>
      <View style={{ height: 4, borderRadius: 2, width: `${Math.max(0, Math.min(100, pct))}%`, backgroundColor: color ?? colors.azure }} />
    </View>
  );
}

export type StatusKind = 'correct' | 'incorrect' | 'partial' | 'unanswered' | 'ungraded' | 'retry';

export function useStatusColor(kind: StatusKind) {
  const pq = usePq();
  const { colors } = useTheme();
  switch (kind) {
    case 'correct': case 'retry': return pq.ok;
    case 'incorrect': return pq.bad;
    case 'partial': return pq.warn;
    case 'ungraded': return colors.azure;
    default: return colors.muted;
  }
}

const ICONS: Record<StatusKind, any> = {
  correct: Check, incorrect: X, partial: AlertCircle, unanswered: Circle, ungraded: HelpCircle, retry: RotateCcw,
};

/** pq-status: an icon and words, in colour. */
export function Status({ kind, words, size = 15, icon = true, semibold = false }: { kind: StatusKind; words: string; size?: number; icon?: boolean; semibold?: boolean }) {
  const fg = useStatusColor(kind);
  const Icon = ICONS[kind];
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={words} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      {icon ? <AppIcon as={Icon} color={fg} size={size + 1} /> : null}
      <Text style={{ fontFamily: semibold ? fonts.medium : fonts.bold, fontSize: size, lineHeight: size + 5, color: fg }}>{words}</Text>
    </View>
  );
}
