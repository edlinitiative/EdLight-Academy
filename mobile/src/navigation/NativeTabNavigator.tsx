/**
 * NativeTabNavigator — the REAL iOS tab bar (UITabBarController).
 * 2026-12-28 (Ted: "use the icons and the premium floating design we
 * shipped"): mounted again on iOS — the iOS 26 Liquid Glass floating capsule
 * with the shipped outline SF Symbols, now over the five P4 tabs
 * (Accueil / Cours / Arène / Examens / Mon école).
 * ---------------------------------------------------------------------------
 * The reference (Ted's Ledger app) is a stock SwiftUI `TabView` with nothing but
 * `.tint(Ink.brass)` — verified: zero tab-bar customisation in that codebase. So
 * everything admired in it (Liquid Glass, the selection capsule, the metrics,
 * drag-along-the-bar to switch tabs, minimize-on-scroll) is the SYSTEM bar, and
 * no amount of styling a React Native View reproduces it. This renders the
 * actual UIKit control instead, so those behaviours are the OS's, not ours.
 *
 * iOS only. Android keeps the JS bar (see TabNavigator.tsx) because the native
 * Android bar takes bitmap `ImageSourcePropType` icons and this project has no
 * tab icon assets — SF Symbols have no Android equivalent.
 *
 * Everything the JS bar did is preserved: bilingual labels,
 * focus-mode hiding, pop-to-root on tab press, and double-tap-to-refresh.
 */
import { Platform } from 'react-native';
import React, { useRef } from 'react';
import { createNativeBottomTabNavigator } from '@bottom-tabs/react-navigation';
import { useQueryClient } from '@tanstack/react-query';
import useStore from '../contexts/store';
import { lightColors, darkColors } from '../theme/theme';
import { popToRootOnTabPress } from './tabPressBehaviour';

import { DashboardTab, CoursesTab, ExamsTab, TriviaTab, SchoolTab } from './tabScreens';
import { usePreference } from '../settings/preferences';

const Tab = createNativeBottomTabNavigator();

/** Two taps on the SAME tab within this window trigger a data refresh. */
const DOUBLE_TAP_MS = 350;

/** Direction A (Ted, 2026-12-28): OUTLINE SF Symbols, the closest match to the
 *  Lucide line icons of the mockup (House, BookOpen, FileText, Gamepad, User).
 *  Selected stays outline; the ink tint + system capsule mark it. */
// Shipped glyphs (main, c88c1f0) + Mon école in the same outline family.
const SF = {
  dashboard: 'house',
  courses: 'book',
  games: 'gamecontroller',
  exams: 'doc.text',
  // P4-R3: the school-house of the art (house + flag), not the bank columns.
  // 'house.and.flag' is iOS 16+; older systems get 'building.2' (never blank).
  school: parseInt(String(Platform.Version), 10) >= 16 ? 'house.and.flag' : 'building.2',
} as const;

const icon = (sfSymbol: string) => () => ({ sfSymbol } as any);

export default function NativeTabNavigator() {
  const [hapticsOn] = usePreference('hapticsEnabled');
  const theme = useStore((s) => s.theme);
  const language = useStore((s) => s.language);
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);
  const focusMode = useStore((s) => s.focusMode);
  // The 3rd tab is "Examens" for EVERY grade (TestFlight build 63). Quick
  // practice is the `Quizzes` route inside the same stack.
  const dark = theme === 'dark';
  const queryClient = useQueryClient();
  const lastPress = useRef<{ name: string; time: number }>({ name: '', time: 0 });

  return (
    <Tab.Navigator
      // The system bar tints exactly like SwiftUI's `.tint()`.
      tabBarActiveTintColor={dark ? darkColors.azure : lightColors.azure}
      tabBarInactiveTintColor={dark ? darkColors.muted : lightColors.muted}
      // Captions under the icons (Boards review, 2026-12-27): with icons only,
      // the five glyphs read as decoration in the simulator review. The same
      // tabBarLabel values feed accessibility and the iPad sidebar.
      labeled
      // iOS 26 can minimize the bar as content scrolls down. That was the first
      // read of "can you make it disappear on scrolling?" (2026-08-17), but the
      // OS doesn't hide it — it shrinks it to a single floating glyph, and Ted
      // rejected that twice on seeing it (2026-08-17 "i don't like when it
      // collapses", 2026-09-09 "can you remove that feature"). The bar now stays
      // whole; screens that genuinely need the space set `focusMode` instead.
      minimizeBehavior="never"
      // Matches the JS bar's press haptic; honours Profile › Vibrations.
      hapticFeedbackEnabled={hapticsOn}
      // Exam-taking and gameplay hide the bar so it can never cover a screen's
      // own submit/next controls.
      tabBarHidden={focusMode}
      screenListeners={({ route }) => ({
        tabPress: () => {
          const now = Date.now();
          const prev = lastPress.current;
          if (prev.name === route.name && now - prev.time < DOUBLE_TAP_MS) {
            // Only refresh what's on screen; a blanket invalidate refetched the
            // heavy exam catalog on a stray double tap.
            queryClient.invalidateQueries({ type: 'active' });
            lastPress.current = { name: '', time: 0 };
          } else {
            lastPress.current = { name: route.name, time: now };
          }
        },
      })}
      screenOptions={{
        sceneStyle: { backgroundColor: dark ? darkColors.bg : lightColors.bg },
      }}
    >
      <Tab.Screen
        name="Dashboard"
        component={DashboardTab}
        options={{ tabBarLabel: t('Accueil', 'Akèy'), tabBarIcon: icon(SF.dashboard) }}
      />
      <Tab.Screen
        name="Courses"
        component={CoursesTab}
        listeners={({ navigation }) => ({
          tabPress: popToRootOnTabPress(navigation, 'Courses', 'CourseList', () => ({
            resetAt: Date.now(),
          })),
        })}
        options={{ tabBarLabel: t('Cours', 'Kou'), tabBarIcon: icon(SF.courses) }}
      />
      <Tab.Screen
        name="Trivia"
        component={TriviaTab}
        options={{ tabBarLabel: t('Arène', 'Arèn'), tabBarIcon: icon(SF.games) }}
      />
      <Tab.Screen
        name="Exams"
        component={ExamsTab}
        listeners={({ navigation }) => ({
          tabPress: popToRootOnTabPress(navigation, 'Exams', 'ExamLanding'),
        })}
        options={{
          tabBarLabel: t('Examens', 'Egzamen'),
          tabBarIcon: icon(SF.exams),
        }}
      />
      <Tab.Screen
        name="School"
        component={SchoolTab}
        options={{ tabBarLabel: t('Mon école', 'Lekòl mwen'), tabBarIcon: icon(SF.school) }}
      />
    </Tab.Navigator>
  );
}
