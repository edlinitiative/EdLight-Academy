import React from 'react';
import { View, Text } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import { Press, ProgressRing } from '../bd';
import { fonts, radiusA } from '../../theme/theme';
import BoardCover from '../courses/BoardCover';
import { formatPercent } from '../../utils/percent';

/**
 * Home's continue card (Ted, 2026-12-28: "the description shouldn't be a
 * separate section… make it more like an overlay"): ONLY the 16:9 board,
 * rounded, with the title, the meta and the ring laid over a bottom scrim,
 * a 44pt play button, and a thin progress line on the bottom edge.
 */
export default function BoardHero({
  uris, crop = 0, title, meta, pct, onPress, accessibilityLabel, tag,
}: {
  uris: readonly string[]; crop?: number; title: string; meta?: string | null;
  /** 0–100 when started: ring + bottom line. */
  pct?: number | null; onPress: () => void; accessibilityLabel: string; tag?: string | null;
}) {
  const started = pct != null;
  return (
    // Soft lift instead of a border, so the white board's corners read on the
    // white page (shadow on the outer View, clipping on the inner one).
    <View style={{ borderRadius: radiusA.hero, backgroundColor: '#FFFFFF', shadowColor: '#0E1A33', shadowOffset: { width: 0, height: 6 }, shadowOpacity: 0.1, shadowRadius: 20, elevation: 4 }}>
    <Press onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel}
      style={({ pressed }) => ({ borderRadius: radiusA.hero, overflow: 'hidden', opacity: pressed ? 0.9 : 1 })}>
      <BoardCover uris={uris} crop={crop}>
        <LinearGradient
          pointerEvents="none"
          colors={['rgba(10,20,45,0)', 'rgba(10,20,45,0.55)', 'rgba(10,20,45,0.85)']}
          locations={[0, 0.5, 1]}
          style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: '55%' }}
        />
        {/* Play: 44pt, centred in the space above the caption. */}
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 64, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: 44, height: 44, borderRadius: 22, backgroundColor: 'rgba(0,74,173,0.92)', alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ marginLeft: 4, width: 0, height: 0, borderLeftWidth: 13, borderLeftColor: '#fff', borderTopWidth: 8, borderTopColor: 'transparent', borderBottomWidth: 8, borderBottomColor: 'transparent' }} />
          </View>
        </View>
        <View pointerEvents="none" style={{ position: 'absolute', left: 16, right: 14, bottom: started ? 15 : 14, flexDirection: 'row', alignItems: 'flex-end', gap: 12 }}>
          <View style={{ flex: 1, minWidth: 0 }}>
            {tag ? <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: 'rgba(255,255,255,0.85)' }}>{tag}</Text> : null}
            <Text numberOfLines={2} style={{ fontFamily: fonts.heading, fontSize: 20, lineHeight: 25, letterSpacing: -0.4, color: '#FFFFFF' }}>{title}</Text>
            {meta ? <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: 'rgba(255,255,255,0.85)', marginTop: 1, fontVariant: ['tabular-nums'] }}>{meta}</Text> : null}
          </View>
          {started ? <ProgressRing value={pct!} label={formatPercent(pct!)} onDark /> : null}
        </View>
        {started ? (
          <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 3, backgroundColor: 'rgba(255,255,255,0.28)' }}>
            <View style={{ height: 3, width: `${Math.max(0, Math.min(100, pct!))}%`, backgroundColor: '#FFFFFF' }} />
          </View>
        ) : null}
      </BoardCover>
    </Press>
    </View>
  );
}
