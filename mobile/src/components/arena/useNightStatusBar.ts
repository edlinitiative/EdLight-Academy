import { useCallback } from 'react';
import { useFocusEffect } from '@react-navigation/native';
import { setStatusBarStyle } from 'expo-status-bar';
import { useTheme } from '../../theme/theme';

/**
 * Status bar for the Arène family. Boards (2026-12-27): the Jeux tab and the
 * Arène screens are white pages now, so they pass `night = false` and follow
 * the app theme. A screen that still sits on the night (the Défi handoff)
 * keeps the default and gets light content while focused.
 */
export default function useNightStatusBar(night = true) {
  const { isDark } = useTheme();
  useFocusEffect(
    useCallback(() => {
      setStatusBarStyle(night || isDark ? 'light' : 'dark', true);
      return () => setStatusBarStyle(isDark ? 'light' : 'dark', true);
    }, [isDark, night]),
  );
}
