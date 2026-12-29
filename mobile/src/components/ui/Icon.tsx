/**
 * Icon — the one way the app draws a line icon.
 *
 * Learned from the EdLight Code app (src/components/icon.tsx): one family
 * (Lucide, 24-unit grid), round caps and joins, and ONE stroke rule, so a row
 * of icons from different screens reads as one set. Before this, 150 files
 * passed their own strokeWidth (1.5 to 3) and size (10 to 28): uneven.
 *
 * SIZES (pt). Pick a token; numbers are for illustration-scale glyphs only.
 *   xs 14   inline with caption text, inside small badges
 *   sm 16   inline with body text, chips, meta rows
 *   md 20   the default: list rows, headers, buttons, the tab bar (design
 *           pack: every icon is 20px at stroke 1.7)
 *   lg 24   a lone action icon, empty-state rows
 *   xl 32   a glyph used as a small picture
 *
 * STROKE RULE (optical, not absolute). The stroke is set on the 24-unit grid
 * so that md lands exactly on the pack (20pt / 1.7), and scales as
 *     grid = 1.7 × (20 / size)^0.45
 * which renders 1.17pt at 14, 1.27 at 16, 1.42 at 20, 1.57 at 24, 1.84 at 32:
 * small icons get relatively heavier lines so they don't go faint, large ones
 * slightly heavier absolute lines so they don't look wiry. Same visual weight
 * at every size. `active` (a selected tab, a pressed toggle) is ×1.12.
 * Callers never pass strokeWidth.
 *
 * A11y: decorative by default (hidden), because an icon almost always sits
 * beside its own label. Pass `accessibilityLabel` for an icon that is the only
 * content of a control.
 */
import React from 'react';
import type { ColorValue } from 'react-native';
import type { LucideProps } from 'lucide-react-native';

/** A Lucide glyph, or any component with the same size/color/stroke props. */
export type IconGlyph =
  | React.ComponentType<LucideProps>
  | React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }>;

export const ICON_SIZES = { xs: 14, sm: 16, md: 20, lg: 24, xl: 32 } as const;
export type IconSizeToken = keyof typeof ICON_SIZES;
export type IconSize = IconSizeToken | number;

/** Resolve a token or number to points. */
export function iconPx(size: IconSize = 'md'): number {
  return typeof size === 'number' ? size : ICON_SIZES[size];
}

/** Snap a legacy point size to the nearest token (14/16/20/24/32); > 36 stays. */
export function snapIconSize(n: number): IconSize {
  if (n <= 14) return 'xs';
  if (n <= 17) return 'sm';
  if (n <= 21) return 'md';
  if (n <= 27) return 'lg';
  if (n <= 36) return 'xl';
  return n;
}

/** Icon-only buttons: one press and disabled look app-wide, 44pt target. */
export const ICON_BUTTON = { hit: 44, pressedOpacity: 0.5, disabledOpacity: 0.35 } as const;

/** The one stroke rule: grid-unit stroke width for an icon drawn at `px`. */
export function iconStroke(px: number, active = false): number {
  const grid = 1.7 * Math.pow(20 / Math.max(8, px), 0.45) * (active ? 1.12 : 1);
  return Math.round(grid * 100) / 100;
}

export type IconProps = Omit<LucideProps, 'size' | 'strokeWidth' | 'color' | 'absoluteStrokeWidth'> & {
  /** The Lucide glyph (import it from lucide-react-native). */
  as: IconGlyph;
  /** Token or points. Default md (20). */
  size?: IconSize;
  color?: ColorValue;
  /** Selected / active state: slightly heavier line. */
  active?: boolean;
  accessibilityLabel?: string;
};

export default function Icon({ as, size = 'md', color, active = false, accessibilityLabel, ...rest }: IconProps) {
  const Glyph = as as React.ComponentType<LucideProps>;
  const px = iconPx(size);
  const decorative = accessibilityLabel === undefined;
  return (
    <Glyph
      size={px}
      color={color as string | undefined}
      strokeWidth={iconStroke(px, active)}
      strokeLinecap="round"
      strokeLinejoin="round"
      accessibilityElementsHidden={decorative}
      importantForAccessibility={decorative ? 'no-hide-descendants' : 'yes'}
      accessibilityLabel={accessibilityLabel}
      {...rest}
    />
  );
}

export { Icon };
