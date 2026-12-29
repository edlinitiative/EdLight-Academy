/**
 * How much room the tab bar occupies at the bottom of a tab screen.
 *
 * P4 (Ted's design pack, 2026-12-28): the bar is FLAT and sits on the bottom
 * edge — `FLOATING_BAR_HEIGHT` of content above a bottom band of
 * `max(insets.bottom, 12)` (the home indicator). It is absolutely positioned,
 * so content scrolls UNDER it; anything a screen pins to `bottom: 0` — a
 * sticky CTA, a submit row — lands behind the bar unless it reserves this
 * space. That is exactly how "Commencer l'examen" once ended up hidden.
 *
 * The names keep "FLOATING" so existing callers compile; the math is the flat
 * bar's. Screens that fill the space with scrollable content can keep their
 * own bottom padding; this is for pinned controls that must clear the bar.
 */
import { JS_TAB_BAR } from '../onboarding/tourGeometry';

/** The bar's content height above the bottom safe-area band. */
export const FLOATING_BAR_HEIGHT = JS_TAB_BAR.height;

/** Gap between the bar's top edge and whatever sits above it. */
export const FLOATING_BAR_GAP = 12;

/** The full height of the bar on a device (content + home-indicator band). */
export function tabBarHeight(insetBottom: number): number {
  return Math.max(insetBottom, JS_TAB_BAR.minBottomOffset) + FLOATING_BAR_HEIGHT;
}

/** Bottom padding that clears the tab bar on a given device. */
export function tabBarSpace(insetBottom: number): number {
  return tabBarHeight(insetBottom) + FLOATING_BAR_GAP;
}
