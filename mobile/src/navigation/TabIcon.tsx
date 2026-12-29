/**
 * TabIcon — thin Lucide line glyphs on every platform (P4, Ted's design pack,
 * 2026-12-28). The pack's bar draws 20px outline icons at a 1.7 stroke: a
 * house, an open book, crossed swords, a clipboard with a check and a school.
 * Lucide carries four of the shapes (House, BookOpen, Swords, ClipboardCheck),
 * so iOS no longer swaps in SF Symbols: one family, both platforms. Mon école
 * draws the pack's own glyph (PackSchool: a roof line, a box, a door and two
 * window dots), since Lucide's multi-window School read heavier than the
 * other four (P4 R1 review).
 * The selected tab keeps the same weight; colour alone marks it, as in the pack.
 *
 * `quiz` and `profile` stay in the name set for the NavTour miniature and any
 * caller that still draws them.
 */
import React from 'react';
import Svg, { Path } from 'react-native-svg';
import AppIcon, { type IconGlyph } from '../components/ui/Icon';
import {
  House, BookOpen, ClipboardCheck, ListChecks, Swords, UserRound,
} from 'lucide-react-native';

/** The pack's Mon école glyph (01-accueil nav), same props as a Lucide icon. */
export function PackSchool({ size = 24, color = 'currentColor', strokeWidth = 2 }: { size?: number; color?: string; strokeWidth?: number }) {
  return (
    <Svg width={size} height={size} viewBox="0 0 24 24" fill="none" stroke={color} strokeWidth={strokeWidth} strokeLinecap="round" strokeLinejoin="round">
      <Path d="M2 10 12 3l10 7 M4 10v11h16V10 M9 21v-7h6v7 M7 10h.1 M17 10h.1" />
    </Svg>
  );
}

export type TabIconName = 'dashboard' | 'courses' | 'exams' | 'quiz' | 'games' | 'school' | 'profile';

const LUCIDE: Record<TabIconName, IconGlyph> = {
  dashboard: House,
  courses: BookOpen,
  exams: ClipboardCheck,
  quiz: ListChecks,
  games: Swords,
  school: PackSchool,
  profile: UserRound,
};

export default function TabIcon({
  name,
  color,
  size,
  focused,
}: {
  name: TabIconName;
  color: string;
  size: number;
  focused: boolean;
}) {
  // Through the app's Icon: 20pt lands on the pack's 1.7 stroke, the focused
  // tab a touch heavier (1.9) via `active`.
  return <AppIcon as={LUCIDE[name]} color={color} size={size} active={focused} />;
}
