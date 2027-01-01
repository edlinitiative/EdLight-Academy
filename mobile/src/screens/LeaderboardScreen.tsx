import React, { useState } from 'react';
import { View, Text, ScrollView } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { GuestBar, actionBarSpace } from '../components/bd';
import SubpageHeader from '../components/ui/SubpageHeader';
import Leaderboard, { MyRankRow, type BoardPeriod, type BoardScope } from '../components/Leaderboard';
import SchoolRace from '../components/trivia/SchoolRace';
import useNightStatusBar from '../components/arena/useNightStatusBar';
import { arenaBoard as C } from '../theme/arenaTheme';
import { useContentContainerStyle } from '../components/ui/ContentContainer';
import useStore from '../contexts/store';
import { fonts } from '../theme/theme';

/**
 * Dedicated, full-page classement — reached from the "Classement" card on the
 * Dashboard and the entry row on Profile (pushed on the root stack, so it gets
 * its own header + back button instead of the board being buried inside a tab).
 * The board itself is the shared <Leaderboard> component in its full, non-compact
 * form (period + scope tabs, join footer, drill-downs all included).
 */
export default function LeaderboardScreen({ onClose }: { onClose: () => void }) {
  useNightStatusBar(false);
  const centerColumn = useContentContainerStyle('readable');
  const insets = useSafeAreaInsets();
  const language = useStore((s) => s.language);
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);
  const isGuest = !useStore((s) => s.user?.uid);

  // Mirrors the tabs inside <Leaderboard> so the sticky bar knows when the
  // weekly national board (the only view it describes) is on screen.
  const [view, setView] = useState<{ period: BoardPeriod; scope: BoardScope }>({ period: 'week', scope: 'national' });

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      {/* Header — back + title, no band. */}
      <SubpageHeader onBack={onClose} title={t('Classement', 'Klasman')} style={{ backgroundColor: C.bg }} />

      <ScrollView
        style={{ flex: 1 }}
        keyboardShouldPersistTaps="handled"
        automaticallyAdjustKeyboardInsets
        contentContainerStyle={[
          { paddingHorizontal: 20, paddingBottom: isGuest ? actionBarSpace(insets.bottom, false) : view.scope === 'national' ? 84 + insets.bottom : 40, paddingTop: 4, gap: 28 },
          centerColumn,
        ]}
        showsVerticalScrollIndicator={false}
      >
        <SchoolRace isCreole={language === 'ht'} />
        <Leaderboard compact={false} maxRows={50} onViewChange={setView} tone="night" />
      </ScrollView>

      {/* Your rank, pinned above the home indicator (national board only). */}
      {view.scope === 'national' ? <MyRankRow bottom={Math.max(insets.bottom, 12) + 4} pageSize={50} period={view.period} /> : null}
      {/* Guests: ranking needs an account — the A guest bar (no tab bar on this pushed screen). */}
      {isGuest ? <GuestBar tabBar={false} /> : null}
    </SafeAreaView>
  );
}
