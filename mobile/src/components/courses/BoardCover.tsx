/**
 * BoardCover — the Boards `Board` (components/bd) for course and lesson
 * stills that need more than one candidate URL.
 *
 * Same look as bd's Board: sharp 16:9 on a surface backing (no border), the night level tab
 * bottom-left, an optional 4px progress rule and the centred play disc
 * (the one action colour, azureFill, with a white glyph). On
 * top of that it walks an ordered list of stills on load failure (hq720 is
 * not served for every upload) and applies the physics crop: those
 * recordings carry ~5.5% pillarbox bars inside the 16:9 frame, so the image
 * is scaled up just enough to hide them (web: utils/courseCovers `crop`).
 *
 * The backing is colors.surface so a white board keeps its shape on the white page.
 */
import React from 'react';
import { CORNER } from '../../theme/theme';
import { View, Text, Image, Pressable, StyleProp, ViewStyle } from 'react-native';
import { useTheme, fonts } from '../../theme/theme';
import { useThumbCandidates } from '../../hooks/useCourseThumb';
import { Presentation } from 'lucide-react-native';
import Icon from '../ui/Icon';

/** Web parity (src/utils/courseCovers.ts): the cover frames the mobile table
 *  does not carry yet, and the crop the physics frames need. */
const EXTRA_COVERS: Record<string, string> = {
  'phys-ns1': 'fthM25Oi3z0/maxres1',
  'phys-ns2': 'cGCD0K194KQ/maxresdefault',
  'phys-ns3': 'L-8UMFiz5mc/maxresdefault',
  'hist-ns1': 'DETAn1wCrTk/maxres3',
};
export const PHYSICS_CROP = 0.055;
/**
 * Every still is zoomed this much past the frame, from the centre. YouTube
 * stills of these recordings carry a 1-3px letterbox line or a grey scan edge
 * baked into the pixels (the black rule under the Math cover, the grey left
 * edge on lesson boards). At most 1.5% per side: the Économie NS IV board is
 * written to ~1.5% of its left edge, and a 2% trim clipped "Les approches".
 */
export const EDGE_TRIM = 1.03;

/** The one list thumbnail frame (premium pass r6): 16:9 like the stills
 *  themselves, so a cover fill never crops a board's written edge. */
export const LIST_THUMB_W = 96;
export const LIST_THUMB_H = 54;

const keyOf = (course: any) => String(course?.id ?? course?.code ?? '').trim().toLowerCase();

/** Physics recordings are pillarboxed; everything else fills the frame. */
export function boardCropFor(course: any): number {
  const k = keyOf(course);
  const subject = String(course?.subject ?? '').toUpperCase();
  return k.startsWith('phys') || subject === 'PHYS' || subject === 'PHYSICS' ? PHYSICS_CROP : 0;
}

/** Lead the candidate list with the web's hand-picked frame when the mobile table lacks it. */
export function withBoardCover(course: any, uris: readonly string[]): string[] {
  const frame = EXTRA_COVERS[keyOf(course)];
  if (!frame) return [...uris];
  const cover = `https://i.ytimg.com/vi/${frame}.jpg`;
  return [cover, ...uris.filter((u) => u !== cover)];
}

export default function BoardCover({
  uris, level, play, progress, crop = 0, style, onPress, accessibilityLabel, children, playSize = 52,
}: {
  uris: readonly string[];
  level?: string | null;
  play?: boolean;
  /** 0–100; omit for no rule. */
  progress?: number | null;
  crop?: number;
  style?: StyleProp<ViewStyle>;
  onPress?: () => void;
  accessibilityLabel?: string;
  children?: React.ReactNode;
  playSize?: number;
}) {
  const { colors } = useTheme();
  const { uri, onError } = useThumbCandidates(uris);
  const scale = (crop > 0 ? 1 / (1 - 2 * crop) : 1) * EDGE_TRIM;
  const hasRule = progress != null;
  const tri = Math.round(playSize * 0.29);
  const body = (
    <View style={[{ aspectRatio: 16 / 9, overflow: 'hidden', borderRadius: CORNER, backgroundColor: colors.surface }, style]}>
      {uri ? (
        <Image
          source={{ uri }}
          onError={onError}
          resizeMode="cover"
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, transform: [{ scale }] }}
        />
      ) : (
        // No still (none known, or every candidate failed): a quiet board
        // glyph instead of an empty white box (TestFlight Dec 27).
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
          <Icon as={Presentation} color={colors.muted} size="xl" />
        </View>
      )}
      {children}
      {play ? (
        <View pointerEvents="none" style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
          <View style={{ width: playSize, height: playSize, borderRadius: playSize / 2, backgroundColor: colors.azureFill, alignItems: 'center', justifyContent: 'center' }}>
            <View style={{ marginLeft: Math.round(tri * 0.27), width: 0, height: 0, borderLeftWidth: tri, borderLeftColor: '#fff', borderTopWidth: Math.round(tri * 0.6), borderTopColor: 'transparent', borderBottomWidth: Math.round(tri * 0.6), borderBottomColor: 'transparent' }} />
          </View>
        </View>
      ) : null}
      {level && uri ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, bottom: hasRule ? 4 : 0, backgroundColor: '#0E1A33', paddingHorizontal: 8, paddingVertical: 5 }}>
          <Text maxFontSizeMultiplier={1.3} style={{ color: '#fff', fontFamily: fonts.heading, fontSize: 13, lineHeight: 17 }}>{level}</Text>
        </View>
      ) : null}
      {hasRule ? (
        <View pointerEvents="none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: 4, backgroundColor: colors.border }}>
          <View style={{ height: 4, width: `${Math.max(0, Math.min(100, progress ?? 0))}%`, backgroundColor: colors.azureFill }} />
        </View>
      ) : null}
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable onPress={onPress} accessibilityRole="button" accessibilityLabel={accessibilityLabel}>
      {({ pressed }) => <View style={{ opacity: pressed ? 0.92 : 1 }}>{body}</View>}
    </Pressable>
  );
}

/** A thin progress bar (web .bd-bar): 3px, square, blue on the rule colour. */
export function Bar({ pct, style, color }: { pct: number; style?: StyleProp<ViewStyle>; color?: string }) {
  const { colors } = useTheme();
  return (
    <View style={[{ height: 3, backgroundColor: colors.border }, style]}>
      <View style={{ height: '100%', width: `${Math.max(0, Math.min(100, pct))}%`, backgroundColor: color ?? colors.azureFill }} />
    </View>
  );
}
