import React, { useEffect, useState } from 'react';
import {
  Modal, View, Text, TouchableOpacity, Dimensions, StyleSheet, findNodeHandle, UIManager,
} from 'react-native';
import { useColors, fonts, type Palette } from '../theme/theme';
import { modalAnimation, isReduceMotionOn } from '../utils/motion';
import Button from './ui/Button';
import { CORNER } from '../theme/theme';

const DIM = 'rgba(15,23,42,0.72)';
const { height: SCREEN_H } = Dimensions.get('window');
const PAD = 8;

type Rect = { x: number; y: number; width: number; height: number };

/**
 * One-time coach mark that spotlights a specific on-screen element (measured via
 * its ref) and shows a tooltip explaining it. Used to point at the per-lesson
 * Flashcards / Exercices buttons the first time a lesson is opened.
 */
export default function PracticeSpotlight({
  visible, targetRef, onDismiss, title, body, cta,
}: {
  visible: boolean;
  targetRef: React.RefObject<any>;
  onDismiss: () => void;
  title: string;
  body: string;
  cta: string;
}) {
  const colors = useColors();
  const styles = makeStyles(colors);
  const [rect, setRect] = useState<Rect | null>(null);

  useEffect(() => {
    if (!visible) { setRect(null); return; }
    let tries = 0;
    const measure = () => {
      const node = targetRef.current && findNodeHandle(targetRef.current);
      if (!node) { if (tries++ < 10) setTimeout(measure, 60); return; }
      UIManager.measureInWindow(node, (x, y, width, height) => {
        if (width > 0 && height > 0) setRect({ x, y, width, height });
        else if (tries++ < 10) setTimeout(measure, 60);
      });
    };
    // Wait a frame so layout has settled.
    const t = setTimeout(measure, 120);
    return () => clearTimeout(t);
  }, [visible, targetRef]);

  if (!visible || !rect) return null;

  const holeTop = rect.y - PAD;
  const holeBottom = rect.y + rect.height + PAD;
  const holeLeft = rect.x - PAD;
  const holeRight = rect.x + rect.width + PAD;
  // Tooltip sits above the highlighted row (buttons are mid-screen).
  const tipBottom = SCREEN_H - holeTop + 14;

  return (
    <Modal visible transparent animationType={modalAnimation(isReduceMotionOn(), 'fade')} statusBarTranslucent onRequestClose={onDismiss}>
      <TouchableOpacity accessible={false} accessibilityRole="none" activeOpacity={1} style={StyleSheet.absoluteFill} onPress={onDismiss}>
        {/* 4 dim panels leaving a clear "hole" over the target */}
        <View style={[styles.dim, { top: 0, left: 0, right: 0, height: holeTop }]} />
        <View style={[styles.dim, { top: holeBottom, left: 0, right: 0, bottom: 0 }]} />
        <View style={[styles.dim, { top: holeTop, left: 0, width: holeLeft, height: rect.height + PAD * 2 }]} />
        <View style={[styles.dim, { top: holeTop, left: holeRight, right: 0, height: rect.height + PAD * 2 }]} />

        {/* Highlight ring around the hole */}
        <View
          pointerEvents="none"
          style={{
            position: 'absolute', left: holeLeft, top: holeTop,
            width: rect.width + PAD * 2, height: rect.height + PAD * 2,
            borderRadius: CORNER, borderWidth: 2, borderColor: '#ffffff',
          }}
        />

        {/* Tooltip above the target */}
        <View style={[styles.tip, { bottom: tipBottom }]}>
          <Text style={styles.title}>{title}</Text>
          <Text style={styles.body}>{body}</Text>
          <Button label={cta} onPress={onDismiss} size="sm" style={{ alignSelf: 'flex-start', minHeight: 44 }} />
          <View style={styles.arrow} />
        </View>
      </TouchableOpacity>
    </Modal>
  );
}

const makeStyles = (colors: Palette) => StyleSheet.create({
  dim: { position: 'absolute', backgroundColor: DIM },
  tip: {
    position: 'absolute', left: 20, right: 20,
    backgroundColor: colors.bg, borderRadius: CORNER, padding: 18,
    shadowColor: '#0E1A33', shadowOpacity: 0.28, shadowRadius: 30, shadowOffset: { width: 0, height: 12 }, elevation: 12,
  },
  title: { fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, color: colors.ink, marginBottom: 6 },
  body: { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.muted, marginBottom: 14 },
  arrow: {
    position: 'absolute', bottom: -9, left: '50%', marginLeft: -9,
    width: 0, height: 0, borderLeftWidth: 9, borderRightWidth: 9, borderTopWidth: 10,
    borderLeftColor: 'transparent', borderRightColor: 'transparent', borderTopColor: colors.bg,
  },
});
