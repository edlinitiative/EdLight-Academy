/**
 * TabIcon — real SF Symbols on iOS, Lucide everywhere else.
 * Direction A (2026-12-28): OUTLINE glyphs (house / book / doc.text /
 * gamecontroller / person; Lucide House / BookOpen / FileText / Swords /
 * UserRound). The notes below describe the earlier filled set.
 * ---------------------------------------------------------------------------
 * The reference bar (Ted's Ledger app) is a stock SwiftUI `TabView` with
 * `.tint(Ink.brass)` and nothing else: verified there is ZERO tab-bar
 * customisation in that codebase. So every glyph in it is a *filled* SF Symbol
 * drawn by the system.
 *
 * Lucide is a monoline set — outlines, not solids. Thickening the stroke gets
 * closer but an outline next to a solid still reads as a different family, which
 * is most of what "not identical" meant. `expo-symbols` renders the actual SF
 * Symbol on iOS 15+, so on iOS these are now literally the same glyphs Ledger
 * draws, in the same `.fill` weight.
 *
 * Android has no SF Symbols, so it keeps the Lucide equivalents.
 *
 * Mon école (2026-12-28, Ted: "the premium floating bar we shipped"): the
 * shipped set restored as-is, plus the 5th tab drawn in the SAME outline
 * family. P4-R3: the school-house of the illustration set (house + flag): SF
 * `house.and.flag` on iOS, SchoolHouseGlyph (Lucide grid) elsewhere; the bank
 * columns read as a bank. `profile` stays for the NavTour miniature.
 */
import React from 'react';
import { Platform } from 'react-native';
import { SymbolView, type SymbolViewProps } from 'expo-symbols';
import {
  House, BookOpen, FileText, ListChecks, Swords, UserRound,
} from 'lucide-react-native';
import SchoolHouseGlyph from '../components/illustrations/SchoolHouseGlyph';

export type TabIconName = 'dashboard' | 'courses' | 'exams' | 'quiz' | 'games' | 'school' | 'profile';

/**
 * Filled SF Symbols, chosen to sit in the same visual family as Ledger's set
 * (calendar.badge.clock / dumbbell.fill / books.vertical.fill /
 * square.and.pencil / cup.and.saucer.fill) — solid, high-weight glyphs.
 */
// Direction A (2026-12-28): outline glyphs everywhere, selected stays outline.
const SF: Record<TabIconName, SymbolViewProps['name']> = {
  dashboard: 'house',
  courses: 'book',
  exams: 'doc.text',
  quiz: 'checklist',
  games: 'gamecontroller',
  // P4-R3: the school-house of the illustration set (house + flag), iOS 16+.
  school: 'house.and.flag',
  profile: 'person',
};

const LUCIDE: Record<TabIconName, typeof House> = {
  dashboard: House,
  courses: BookOpen,
  exams: FileText,
  quiz: ListChecks,
  games: Swords,
  // Same props as a Lucide icon (color / size / strokeWidth).
  school: SchoolHouseGlyph as unknown as typeof House,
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
  if (Platform.OS === 'ios') {
    return (
      <SymbolView
        name={SF[name]}
        size={size}
        tintColor={color}
        // `monochrome` keeps the symbol a single tinted colour, which is how the
        // reference renders under `.tint()`. Weight lifts slightly when active,
        // mirroring the system bar's selected emphasis.
        type="monochrome"
        weight={focused ? 'semibold' : 'regular'}
        // If a symbol is missing on an older iOS, fall back rather than render
        // an empty box.
        fallback={renderLucide(name, color, size, focused)}
      />
    );
  }
  return renderLucide(name, color, size, focused);
}

function renderLucide(name: TabIconName, color: string, size: number, focused: boolean) {
  const Icon = LUCIDE[name];
  return <Icon color={color} size={size} strokeWidth={focused ? 2 : 1.75} />;
}
