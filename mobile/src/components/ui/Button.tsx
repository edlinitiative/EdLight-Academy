import React from 'react';
import { Text, ActivityIndicator, StyleProp, ViewStyle } from 'react-native';
import PressableScale from './PressableScale';
import { useTheme } from '../../theme/theme';
import { CORNER } from '../../theme/theme';

type Variant = 'primary' | 'secondary' | 'text' | 'outline' | 'ghost' | 'danger' | 'success';
type Size = 'sm' | 'md' | 'lg';

/** Control heights (web 52/44/36; md is 48 to keep the touch floor). */
export const BUTTON_HEIGHTS: Record<Size, number> = { lg: 52, md: 48, sm: 40 };

/**
 * The one button. Built on PressableScale (spring + haptic), driven by tokens
 * (color / radius / type), with real disabled + loading states — so every CTA in
 * the app shares one height, radius, weight and press feel.
 *
 * Variants (premium pass, round 5 — binding):
 *  - primary   square, flat azureFill, white label. ONE per screen. Disabled =
 *              colors.surface ground + colors.faint label (round 8).
 *  - text      a secondary action: ink-blue label only — no fill, no border.
 *  - secondary alias of `text` (no filled grey/tonal secondaries anywhere).
 *  - ghost     same as text (kept for existing callers).
 *  - outline   white with a 1px `border` ring.
 *  - danger / success  filled, white label.
 */
export default function Button({
  label,
  onPress,
  variant = 'primary',
  size = 'md',
  icon,
  trailingIcon,
  disabled = false,
  loading = false,
  fullWidth = false,
  style,
  accessibilityLabel,
}: {
  label: string;
  onPress?: () => void;
  variant?: Variant;
  size?: Size;
  /** Leading icon node (sized/coloured by the caller). */
  icon?: React.ReactNode;
  /** Trailing icon node — e.g. the "→" ArrowRight the web puts on primary CTAs. */
  trailingIcon?: React.ReactNode;
  disabled?: boolean;
  loading?: boolean;
  fullWidth?: boolean;
  style?: StyleProp<ViewStyle>;
  accessibilityLabel?: string;
}) {
  const { colors, fonts } = useTheme();

  const minHeight = BUTTON_HEIGHTS[size];
  const paddingHorizontal = size === 'sm' ? 14 : size === 'lg' ? 22 : 18;
  // r11 type scale (13/15/17/20/22/28/34/44): 15 small, 17 otherwise.
  const fontSize = size === 'sm' ? 15 : 17;

  // Filled variants use the *Fill grounds, not `azure`/`success`: those two
  // tokens are tuned for text/icons, so white-on-them fails AA as a button
  // ground (azure is 2.90:1 in dark; success is 2.28:1 in light).
  const V = {
    primary: { bg: colors.azureFill, fg: '#ffffff', border: 'transparent' },
    secondary: { bg: 'transparent', fg: colors.azure, border: 'transparent' },
    text: { bg: 'transparent', fg: colors.azure, border: 'transparent' },
    outline: { bg: colors.surface, fg: colors.ink, border: colors.border },
    ghost: { bg: 'transparent', fg: colors.azure, border: 'transparent' },
    danger: { bg: colors.dangerFill, fg: '#ffffff', border: 'transparent' },
    success: { bg: colors.successFill, fg: '#ffffff', border: 'transparent' },
  }[variant];
  const isText = variant === 'text' || variant === 'secondary' || variant === 'ghost';
  // Disabled (round 8 — binding): filled variants turn into the neutral
  // surface ground with a muted label (r11: colors.muted, #8A94A6-level
  // contrast — faint on surface was too pale; never a pale blue); text
  // variants fade to faint. No opacity, so the label stays legible.
  const C = disabled
    ? isText
      ? { ...V, fg: colors.faint }
      : { bg: colors.surface, fg: colors.muted, border: 'transparent' }
    : V;

  return (
    <PressableScale
      onPress={disabled || loading ? undefined : onPress}
      disabled={disabled || loading}
      // The disabled look is the ground + label above; PressableScale's own
      // 0.45 fade would wash the label out past legibility (r11).
      disabledOpacity={1}
      accessibilityRole="button"
      accessibilityLabel={accessibilityLabel ?? label}
      accessibilityState={{ disabled: disabled || loading, busy: loading }}
      pressedScale={0.97}
      style={[
        {
          flexDirection: 'row',
          alignItems: 'center',
          justifyContent: 'center',
          gap: 8,
          borderRadius: CORNER,
          borderWidth: 1,
          borderColor: C.border,
          backgroundColor: C.bg,
          alignSelf: fullWidth ? 'stretch' : undefined,
          minHeight,
          paddingVertical: 8,
          paddingHorizontal: isText ? 4 : paddingHorizontal,
        },
        style,
      ]}
    >
      {loading ? (
        <ActivityIndicator color={C.fg} size="small" />
      ) : (
        <>
          {icon}
          <Text
            // 2.0 still prevents a single label from blowing up a row at the
            // very largest accessibility sizes.
            maxFontSizeMultiplier={2}
            style={{ fontFamily: fonts.bold, color: C.fg, fontSize, lineHeight: fontSize + 5 }}
          >
            {label}
          </Text>
          {trailingIcon}
        </>
      )}
    </PressableScale>
  );
}
