import React, { useRef } from 'react';
import { View, Text, StyleSheet, useWindowDimensions } from 'react-native';
import { createBottomTabNavigator } from '@react-navigation/bottom-tabs';
import { Platform } from 'react-native';
import { popToRootOnTabPress } from './tabPressBehaviour';
import NativeTabNavigator from './NativeTabNavigator';
import Constants, { ExecutionEnvironment } from 'expo-constants';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useQueryClient } from '@tanstack/react-query';
import TabIcon, { type TabIconName } from './TabIcon';
import useStore from '../contexts/store';
import { tapLight } from '../utils/haptics';
import { lightColors, darkColors } from '../theme/theme';
import { JS_TAB_BAR } from '../onboarding/tourGeometry';

import { DashboardTab, CoursesTab, ExamsTab, TriviaTab, SchoolTab } from './tabScreens';

export type TabParamList = {
  Dashboard: undefined;
  Courses: undefined;
  /** intent: opened from the ArenaHub route as practice or a friend challenge. */
  Trivia: {
    intent?: 'practice' | 'challenge'; nonce?: number;
    /** Home's game rail: open this arcade game directly (consumed by TriviaScreen). */
    game?: string;
    /** Home's Explorer "Jeux": open the hub on this segment (consumed by JeuxHub). */
    hub?: 'jouer' | 'arene' | 'records' | 'classement';
  } | undefined;
  Exams: undefined;
  /** Mon école (P4, 2026-12-28): a tab now. `preview` / `school` are dev-only. */
  School: { preview?: string | boolean; school?: string } | undefined;
  /**
   * NOT a tab any more (P4): Profil is a ROOT stack screen opened from the
   * header avatar. Kept in this list only so tab screens can still call
   * `navigation.navigate('Profile')` with types — the action bubbles up to the
   * root stack, which owns the route.
   */
  Profile: undefined;
};

/** The five tabs, in bar order (Ted's design pack, P4). */
export const TAB_ORDER = ['Dashboard', 'Courses', 'Trivia', 'Exams', 'School'] as const;

const Tab = createBottomTabNavigator<TabParamList>();

/**
 * The bar from Ted's design pack (P4, 2026-12-28): a FLAT full-width bar on the
 * page surface with one hairline on top — no floating pill, no capsule, no
 * shadow. Thin Lucide line icons (20pt, 1.7 stroke) over an 11pt caption; the
 * selected tab is the brand blue (icon + caption, caption semibold), the rest
 * muted. Pack: `.nav{border-top:1px solid #e5e9ef;padding:13px 6px 8px}`,
 * `.nav div{gap:5px;font-size:10px;color:#64748b}`, `.active{color:#2563eb}`.
 */
const barColors = (dark: boolean) => {
  const c = dark ? darkColors : lightColors;
  // Light: white page + rule hairline. Dark: the `surface` step off the page.
  return { bg: dark ? c.surface : c.bg, hairline: c.border, active: c.azure, inactive: c.muted, scene: c.bg };
};

/** Height of the bar's content ABOVE the bottom safe-area band (see tabBarSpace). */
const BAR_HEIGHT = JS_TAB_BAR.height;
const ICON_SIZE = 20;

// Two taps on the SAME tab within this window trigger a data refresh.
const DOUBLE_TAP_MS = 350;

function TabItem({ icon, label, color, focused }: { icon: TabIconName; label: string; color: string; focused: boolean }) {
  return (
    <View style={styles.item}>
      <TabIcon name={icon} color={color} size={ICON_SIZE} focused={focused} />
      <Text
        numberOfLines={1}
        maxFontSizeMultiplier={1.2}
        style={{ fontFamily: focused ? 'SourceSans3-SemiBold' : 'SourceSans3-Regular', fontSize: 11, lineHeight: 13, color }}
      >
        {label}
      </Text>
    </View>
  );
}

function JsTabNavigator() {
  const theme = useStore((s) => s.theme);
  const language = useStore((s) => s.language);
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);
  const focusMode = useStore((s) => s.focusMode);
  const insets = useSafeAreaInsets();
  const dark = theme === 'dark';
  const queryClient = useQueryClient();
  const bar = barColors(dark);
  const { width } = useWindowDimensions();
  // Tablets: the five slots stay phone-width and centred on the full-width bar.
  const sidePad = Math.max(0, (width - 520) / 2);

  // Tracks the last tab press so we can detect a quick double-tap on the same tab.
  const lastPress = useRef<{ name: string; time: number }>({ name: '', time: 0 });

  // The bar sits ON the bottom edge and pads itself over the home indicator.
  const bottomPad = Math.max(insets.bottom, JS_TAB_BAR.minBottomOffset);

  const item = (icon: TabIconName, label: string) => ({
    tabBarAccessibilityLabel: label,
    tabBarIcon: ({ color, focused }: { color: string; focused: boolean }) => (
      <TabItem icon={icon} label={label} color={color} focused={focused} />
    ),
  });

  return (
    <Tab.Navigator
      // The bar is absolutely positioned so content keeps the full height;
      // each screen reserves `tabBarSpace(insets.bottom)` at its bottom.
      screenListeners={({ route }) => ({
        // Single tap keeps default behavior (navigate / pop-to-top of the stack).
        // A second tap on the same tab within DOUBLE_TAP_MS refreshes all data.
        tabPress: () => {
          tapLight();
          const now = Date.now();
          const prev = lastPress.current;
          if (prev.name === route.name && now - prev.time < DOUBLE_TAP_MS) {
            // Only refresh what's currently on screen (never the whole cache).
            queryClient.invalidateQueries({ type: 'active' });
            lastPress.current = { name: '', time: 0 };
          } else {
            lastPress.current = { name: route.name, time: now };
          }
        },
      })}
      screenOptions={{
        headerShown: false,
        sceneStyle: { backgroundColor: bar.scene },
        tabBarActiveTintColor: bar.active,
        tabBarInactiveTintColor: bar.inactive,
        // Icon + caption are drawn together in TabItem.
        tabBarShowLabel: false,
        // Focus mode (exam-taking, trivia gameplay) hides the bar so it never
        // overlaps a screen's own bottom actions (e.g. the Submit button).
        tabBarStyle: focusMode
          ? { display: 'none' }
          : {
              position: 'absolute',
              left: 0,
              right: 0,
              bottom: 0,
              height: BAR_HEIGHT + bottomPad,
              paddingTop: 6,
              paddingBottom: bottomPad,
              paddingHorizontal: sidePad + 6,
              backgroundColor: bar.bg,
              borderTopWidth: StyleSheet.hairlineWidth,
              borderTopColor: bar.hairline,
              elevation: 0,
              shadowOpacity: 0,
            },
        tabBarItemStyle: { paddingHorizontal: 0, height: BAR_HEIGHT - 6 },
        tabBarIconStyle: { width: '100%', height: BAR_HEIGHT - 6 },
      }}
    >
      <Tab.Screen name="Dashboard" component={DashboardTab} options={item('dashboard', t('Accueil', 'Akèy'))} />
      <Tab.Screen
        name="Courses"
        component={CoursesTab}
        listeners={({ navigation }) => ({
          // Tapping "Cours" always lands on the catalog root, never a retained
          // lesson. The `resetAt` nonce also clears CourseList's own
          // level/subject drill-down, which is local state the navigator can't see.
          tabPress: popToRootOnTabPress(navigation, 'Courses', 'CourseList', () => ({
            resetAt: Date.now(),
          })),
        })}
        options={item('courses', t('Cours', 'Kou'))}
      />
      <Tab.Screen name="Trivia" component={TriviaTab} options={item('games', t('Arène', 'Arèn'))} />
      <Tab.Screen
        name="Exams"
        component={ExamsTab}
        listeners={({ navigation }) => ({
          // Tapping "Examens" lands on the exam home, not a retained exam
          // context (in-progress answers resume from the "Reprendre" banner).
          tabPress: popToRootOnTabPress(navigation, 'Exams', 'ExamLanding'),
        })}
        options={item('exams', t('Examens', 'Egzamen'))}
      />
      <Tab.Screen name="School" component={SchoolTab} options={item('school', t('Mon école', 'Lekòl mwen'))} />
    </Tab.Navigator>
  );
}

const styles = StyleSheet.create({
  item: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: 4,
    minWidth: 60,
    minHeight: 44,
  },
});

/**
 * P4 (Ted's design pack, 2026-12-28): the FLAT bar above on every platform.
 * The iOS 26 system bar (NativeTabNavigator) is a floating Liquid Glass
 * capsule, which is exactly the "floating pill" the pack replaces, so iOS now
 * runs the JS bar too. NativeTabNavigator stays in the tree, kept in step
 * (same five tabs), in case the system bar comes back: flip USE_NATIVE_IOS_BAR.
 */
const USE_NATIVE_IOS_BAR = false;

export default function TabNavigator() {
  return USE_NATIVE_IOS_BAR && Platform.OS === 'ios' && !IN_EXPO_GO ? <NativeTabNavigator /> : <JsTabNavigator />;
}

/** Expo Go has no RNCTabView, so the native bar is a pink "Unimplemented
 *  component" overlay there; dev runs in Expo Go use the JS bar instead. */
const IN_EXPO_GO = Constants.executionEnvironment === ExecutionEnvironment.StoreClient;
