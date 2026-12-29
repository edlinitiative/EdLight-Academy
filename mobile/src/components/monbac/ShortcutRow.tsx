/**
 * Mon Bac shortcuts under the standing block, in Home's Explorer style: bare
 * 22pt line icons over 13pt labels, no tiles (Ted, 2026-12-29). Bac blanc
 * (the timed série, Bac with a filière) or Examen blanc (one real timed
 * paper), Révision (the hub; badge = due mistakes + saved questions, real
 * count), Chapitres clés (most-asked chapters) and Hors ligne. Up to five
 * on one line, each label on one line: with five, each item is as wide as its
 * label and the row spreads them edge to edge.
 * Items without a target are left out by the caller.
 */
import React from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { FileText, RotateCcw, ChartNoAxesColumn, CloudDownload, GraduationCap, Bookmark } from 'lucide-react-native';
import { useTheme, fonts } from '../../theme/theme';
import { Press } from '../bd';
import AppIcon from '../ui/Icon';

export type ShortcutKey = 'mock' | 'bacBlanc' | 'revision' | 'mistakes' | 'saved' | 'frequent' | 'offline';
const ICON = { mock: FileText, bacBlanc: GraduationCap, revision: RotateCcw, mistakes: RotateCcw, saved: Bookmark, frequent: ChartNoAxesColumn, offline: CloudDownload } as const;

export default function ShortcutRow({ items }: {
  items: { key: ShortcutKey; label: string; onPress: () => void; count?: number; busy?: boolean; accessibilityLabel?: string }[];
}) {
  const { colors } = useTheme();
  if (items.length === 0) return null;
  // Five: content-wide items spread edge to edge (fixed 84pt would overflow 350pt).
  const dense = items.length >= 5;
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
            style={({ pressed }) => ({ width: dense ? undefined : 84, minWidth: dense ? 48 : undefined, flexShrink: dense ? 1 : 0, minHeight: 52, alignItems: 'center', gap: 6, opacity: pressed ? 0.6 : 1 })}
          >
            <View style={{ height: 24, justifyContent: 'center' }}>
              {it.busy ? <ActivityIndicator size="small" color={colors.azure} /> : <AppIcon as={Icon} color={colors.azure} size="lg" />}
              {it.count ? (
                <View style={{ position: 'absolute', top: -8, left: 14, minWidth: 20, height: 20, paddingHorizontal: 5, borderRadius: 10, backgroundColor: colors.azureFill, alignItems: 'center', justifyContent: 'center' }}>
                  <Text style={{ fontFamily: fonts.heading, fontSize: 13, lineHeight: 16, color: '#FFFFFF', fontVariant: ['tabular-nums'] }}>{it.count > 99 ? '99+' : it.count}</Text>
                </View>
              ) : null}
            </View>
            {/* MB4 (7): one line for every label, so the four baselines align. */}
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={{ alignSelf: dense ? 'auto' : 'stretch', textAlign: 'center', fontFamily: fonts.medium, fontSize: 13, lineHeight: 17, color: colors.ink }}>{it.label}</Text>
          </Press>
        );
      })}
    </View>
  );
}
