/**
 * The one empty state (design pass 2026-12-28): a Lucide line icon, ONE line,
 * and an action when there is something useful to do. No paragraphs, no
 * illustration, no disc behind the icon.
 *
 *   ( icon 28, ink blue )
 *   Aucun cours trouvé            ← 17 semibold ink
 *   [ Effacer la recherche ]      ← secondary button, only with onCta
 *
 * `description` is kept for older callers but renders as one muted 15pt line,
 * clipped to two lines, never a paragraph.
 *
 * `inline` sits inside a list or section (no flex:1, smaller padding); the
 * default fills the screen and centres.
 */
import React from 'react';
import { View, Text } from 'react-native';
import { Inbox } from 'lucide-react-native';
import useStore from '../../contexts/store';
import { useColors, fonts } from '../../theme/theme';
import Button from '../ui/Button';

type LucideIcon = React.ComponentType<{ color?: string; size?: number; strokeWidth?: number }>;

export default function EmptyState({
  message,
  title,
  description,
  icon,
  Icon,
  ctaLabel,
  onCta,
  ctaVariant = 'secondary',
  tone,
  inline = false,
}: {
  /** The one line (alias of `title`). */
  message?: string;
  title?: string;
  /** Optional second line, muted, max two lines. Prefer none. */
  description?: string;
  /** A ready node (older callers) … */
  icon?: React.ReactNode;
  /** … or a Lucide component, drawn at 28 in the tone. */
  Icon?: LucideIcon;
  ctaLabel?: string;
  onCta?: () => void;
  /** The empty screen's action is usually not the page's primary. */
  ctaVariant?: 'primary' | 'secondary' | 'ghost';
  /** Icon tint; defaults to the brand ink blue. */
  tone?: string;
  inline?: boolean;
}) {
  const language = useStore((s) => s.language);
  const colors = useColors();
  const tint = tone ?? colors.azure;
  const heading = title ?? message ?? (language === 'ht' ? 'Pa gen anyen la a pou kounye a' : 'Rien ici pour l’instant');
  const G = Icon ?? Inbox;
  return (
    <View
      style={[
        { alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 },
        inline ? { paddingVertical: 32 } : { flex: 1, paddingVertical: 64, backgroundColor: colors.bg },
      ]}
    >
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
        {icon ?? <G color={tint} size={28} strokeWidth={1.75} />}
      </View>
      <Text
        accessibilityRole="header"
        style={{ fontFamily: fonts.medium, fontSize: 17, lineHeight: 22, color: colors.ink, textAlign: 'center', marginTop: 12, maxWidth: 300 }}
      >
        {heading}
      </Text>
      {description ? (
        <Text numberOfLines={2} style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted, textAlign: 'center', marginTop: 4, maxWidth: 300 }}>
          {description}
        </Text>
      ) : null}
      {ctaLabel && onCta ? (
        <Button label={ctaLabel} onPress={onCta} variant={ctaVariant} size="sm" accessibilityLabel={ctaLabel} style={{ marginTop: 16 }} />
      ) : null}
    </View>
  );
}
