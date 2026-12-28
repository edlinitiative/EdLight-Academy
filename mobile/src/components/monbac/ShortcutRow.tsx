/**
 * Mon Bac shortcuts under the standing block, in Home's Explorer style: bare
 * 22pt line icons over 13pt labels, no tiles (Ted, 2026-12-29). Examen blanc
 * (the real timed paper), Mes erreurs (due mistakes, with their real count),
 * Chapitres clés (most-asked chapters of the exam) and Hors ligne. One-line labels.
 * Items without a target are left out by the caller.
 */
import React from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { FileText, RotateCcw, ChartNoAxesColumn, CloudDownload } from 'lucide-react-native';
import { useTheme, fonts } from '../../theme/theme';
import { Press } from '../bd';

export type ShortcutKey = 'mock' | 'mistakes' | 'frequent' | 'offline';
const ICON = { mock: FileText, mistakes: RotateCcw, frequent: ChartNoAxesColumn, offline: CloudDownload } as const;

export default function ShortcutRow({ items }: {
  items: { key: ShortcutKey; label: string; onPress: () => void; count?: number; busy?: boolean; accessibilityLabel?: string }[];
}) {
  const { colors } = useTheme();
  if (items.length === 0) return null;
  return (
    <View style={{ flexDirection: 'row', justifyContent: items.length < 4 ? 'flex-start' : 'space-between', gap: items.length < 4 ? 8 : 0, marginTop: 20 }}>
      {items.map((it) => {
        const Icon = ICON[it.key];
        return (
          <Press
            key={it.key}
            onPress={it.onPress}
            accessibilityRole="button"
            accessibilityLabel={it.accessibilityLabel ?? it.label}
            accessibilityState={{ busy: !!it.busy }}
            style={({ pressed }) => ({ width: 84, minHeight: 52, alignItems: 'center', gap: 6, opacity: pressed ? 0.6 : 1 })}
          >
            <View style={{ height: 24, justifyContent: 'center' }}>
              {it.busy ? <ActivityIndicator size="small" color={colors.azure} /> : <Icon color={colors.azure} size={22} strokeWidth={1.75} />}
              {it.count ? (
                <View style={{ position: 'absolute', top: -8, left: 14, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: colors.azureFill, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontFamily: fonts.heading, fontSize: 13, lineHeight: 16, color: '#FFFFFF', fontVariant: ['tabular-nums'] }}>{it.count > 99 ? '99+' : it.count}</Text>
                </View>
              ) : null}
            </View>
            {/* MB4 (7): one line for every label, so the four baselines align. */}
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={{ alignSelf: 'stretch', textAlign: 'center', fontFamily: fonts.medium, fontSize: 13, lineHeight: 17, color: colors.ink }}>{it.label}</Text>
          </Press>
        );
      })}
    </View>
  );
}
