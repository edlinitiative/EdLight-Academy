/**
 * Examens subpage kit (app-wide style sweep, 2026-12-29).
 *
 * The Examens subpages were built on components/bd at the old, larger scale
 * (SectionTitle 20, ValueRow titles 17). Ted: "size nows are way too big".
 * These adapters keep bd's call shape so the screens change only their
 * import, and render the new scale:
 *
 *   SectionTitle  -> components/ui/SectionTitle (17 semibold, the one shared
 *                    section title). bd `meta` becomes the muted note after
 *                    the title; bd `action` becomes the right link.
 *   ValueRow      -> bd ValueRow with `compact` on: row title 15 medium,
 *                    meta 13, value 15, 48pt min.
 */
import React from 'react';
import type { StyleProp, ViewStyle } from 'react-native';
import UiSectionTitle from '../ui/SectionTitle';
import { ValueRow as BdValueRow } from '../bd';

export function SectionTitle({ title, meta, action, onAction, style, first }: {
  title: string; meta?: string; action?: string; onAction?: () => void; style?: StyleProp<ViewStyle>; first?: boolean;
}) {
  return (
    <UiSectionTitle
      title={title}
      note={meta}
      actionLabel={action}
      onAction={onAction}
      first={first}
      // Hairline rows carry their own 14pt padding: a tighter gap under the title.
      style={[{ marginBottom: 4 }, style]}
    />
  );
}

export function ValueRow(props: React.ComponentProps<typeof BdValueRow>) {
  return <BdValueRow compact {...props} />;
}
