/**
 * Boards pieces for practice (web src/styles/bd-practice.css), kept inside the
 * practice folder so the shared bd/ kit stays untouched:
 *
 *   usePq     the status colours and their tints (ok / bad / warn)
 *   Seg       the web's bd-seg: a fill track, the chosen option on paper
 *   Bar       the 4px mastery / progress bar (bd-bar)
 *   Status    an icon and words in colour, never a capsule (pq-status)
 */
import React from 'react';
import { View, Text, Pressable, StyleProp, ViewStyle } from 'react-native';
import { Check, X, AlertCircle, Circle, HelpCircle, RotateCcw } from 'lucide-react-native';
import { useTheme, fonts } from '../../../theme/theme';
import { tapLight } from '../../../utils/haptics';

export function usePq() {
  const { isDark } = useTheme();
  return isDark
    ? { ok: '#5FD394', bad: '#FF8A8A', warn: '#F5B556', okTint: '#10291C', badTint: '#33171B', warnTint: '#2E2312', onKey: '#06101F' }
    : { ok: '#0F7A43', bad: '#C62828', warn: '#B45309', okTint: '#E8F5EE', badTint: '#FBECEC', warnTint: '#FDF3E3', onKey: '#FFFFFF' };
}

export function Seg<K extends string>({ options, value, onChange, style, label }: {
  options: { key: K; label: string; accessibilityLabel?: string; disabled?: boolean }[];
  value: K; onChange: (k: K) => void; style?: StyleProp<ViewStyle>; label?: string;
}) {
  const { colors, isDark } = useTheme();
  return (
    <View accessibilityRole="radiogroup" accessibilityLabel={label}
      style={[{ flexDirection: 'row', backgroundColor: colors.surface, borderRadius: 10, padding: 3, gap: 2 }, style]}>
      {options.map((o) => {
        const on = o.key === value;
        return (
          <Pressable key={o.key} disabled={o.disabled}
            onPress={() => { if (!on) { tapLight(); onChange(o.key); } }}
            accessibilityRole="radio" accessibilityState={{ checked: on, disabled: !!o.disabled }}
            accessibilityLabel={o.accessibilityLabel ?? o.label}
            style={{
              flex: 1, minHeight: 40, paddingHorizontal: 8, borderRadius: 8, alignItems: 'center', justifyContent: 'center',
              backgroundColor: on ? colors.bg : 'transparent', opacity: o.disabled ? 0.45 : 1,
              ...(on && !isDark ? { shadowColor: '#0E1A33', shadowOpacity: 0.08, shadowRadius: 2, shadowOffset: { width: 0, height: 1 }, elevation: 1 } : null),
              ...(on && isDark ? { borderWidth: 1, borderColor: colors.border } : null),
            }}>
            <Text numberOfLines={1} style={{ fontFamily: fonts.bold, fontSize: 14, color: on ? colors.ink : colors.muted }}>{o.label}</Text>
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
export function Status({ kind, words, size = 15 }: { kind: StatusKind; words: string; size?: number }) {
  const fg = useStatusColor(kind);
  const Icon = ICONS[kind];
  return (
    <View accessible accessibilityRole="text" accessibilityLabel={words} style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
      <Icon color={fg} size={size + 1} strokeWidth={2.6} />
      <Text style={{ fontFamily: fonts.bold, fontSize: size, lineHeight: size + 5, color: fg }}>{words}</Text>
    </View>
  );
}
