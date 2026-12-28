import React, { useState } from 'react';
import { View, Text, ScrollView } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { BackLink, PageTitle, BottomAction, BOTTOM_ACTION_HEIGHT_WITH_LINK } from '../components/bd';
import Button from '../components/ui/Button';
import Leaderboard, { type BoardPeriod, type BoardScope } from '../components/Leaderboard';
import { RANK_COL } from '../components/leaderboardCountdown';
import Avatar from '../components/arena/art/avatars/Avatar';
import { useMyAvatar } from '../hooks/useMyAvatar';
import SchoolRace from '../components/trivia/SchoolRace';
import useNightStatusBar from '../components/arena/useNightStatusBar';
import { arenaBoard as C, arenaType } from '../theme/arenaTheme';
import { useLeaderboard } from '../hooks/useLeaderboard';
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
  const toggleAuthModal = useStore((s) => s.toggleAuthModal);
  const setActiveTab = useStore((s) => s.setActiveTab);
  const openAuth = (tab: 'signin' | 'signup') => { setActiveTab(tab); toggleAuthModal(); };

  // Mirrors the tabs inside <Leaderboard> so the sticky bar knows when the
  // weekly national board (the only view it describes) is on screen.
  const [view, setView] = useState<{ period: BoardPeriod; scope: BoardScope }>({ period: 'week', scope: 'national' });

  // Same query the board itself runs — react-query dedupes, so no extra read.
  const { entries, myEntry, myRank, showingLastWeek } = useLeaderboard(50, 'week');
  const myAvatar = useMyAvatar();

  // "45 XP → rang 8": distance to the entry directly above. Rank 1 celebrates.
  const showMeBar =
    view.period === 'week' && view.scope === 'national' && !showingLastWeek && !!myEntry && !!myRank;
  const above = showMeBar && myRank! > 1 ? entries.find((e: any) => e.rank === myRank! - 1) : null;
  const gap = above ? Math.max(1, (above.xp ?? 0) - ((myEntry as any).xp ?? 0) + 1) : 0;
  const nudge = !showMeBar
    ? ''
    : myRank === 1
      ? t('En tête !', 'Ou an tèt !')
      : above
        ? t(`${gap} XP → rang ${myRank! - 1}`, `${gap} XP → ran ${myRank! - 1}`)
        : '';

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top']}>
      {/* Header — back + title, no band. */}
      <View style={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 12, gap: 4 }}>
        <BackLink label={t('Retour', 'Tounen')} onPress={onClose} />
        <PageTitle>{t('Classement', 'Klasman')}</PageTitle>
      </View>

      <ScrollView
        style={{ flex: 1 }}
        contentContainerStyle={[
          { paddingHorizontal: 16, paddingBottom: isGuest ? BOTTOM_ACTION_HEIGHT_WITH_LINK + Math.max(insets.bottom, 12) + 16 : showMeBar ? 96 + insets.bottom : 40, paddingTop: 4, gap: 28 },
          centerColumn,
        ]}
        showsVerticalScrollIndicator={false}
      >
        <SchoolRace isCreole={language === 'ht'} />
        <Leaderboard compact={false} maxRows={50} onViewChange={setView} tone="night" />
      </ScrollView>

      {/* Sticky "you" bar — your rank never scrolls off screen, and the nudge
          gives a concrete next goal instead of a bare number. */}
      {showMeBar && (
        <View
          accessible
          accessibilityLabel={`${t('Ton rang', 'Ran ou')} ${myRank}. ${nudge}`}
          style={{
            position: 'absolute', left: 0, right: 0, bottom: 0,
            flexDirection: 'row', alignItems: 'center', gap: 12,
            minHeight: 64 + insets.bottom, paddingHorizontal: 16, paddingBottom: insets.bottom,
            // Flat: an opaque page-colour bar, a top hairline, square, no shadow.
            backgroundColor: C.bg, borderTopWidth: 1, borderTopColor: C.hairline,
          }}
        >
          <Text style={[arenaType.num, { width: RANK_COL, fontSize: 15, color: C.ink }]} maxFontSizeMultiplier={1.3}>{myRank}</Text>
          <Avatar seed={(myEntry as any)?.id || ''} config={myAvatar.loading ? (myEntry as any)?.avatar : myAvatar.avatar} size={32} />
          <View style={{ flex: 1 }}>
            <Text style={[arenaType.name, { color: C.ink }]} numberOfLines={1}>
              {(myEntry as any)?.displayName || t('Élève', 'Elèv')}{t(' (toi)', ' (ou)')}
            </Text>
            {nudge ? <Text style={[arenaType.status, { color: C.muted }]} numberOfLines={1} maxFontSizeMultiplier={1.3}>{nudge}</Text> : null}
          </View>
          <Text style={{ fontFamily: fonts.medium, fontSize: 17, lineHeight: 22, color: C.ink, fontVariant: ['tabular-nums'] }} maxFontSizeMultiplier={1.3}>
            {String(Math.round(Number((myEntry as any)?.xp) || 0)).replace(/\B(?=(\d{3})+(?!\d))/g, ' ')} <Text style={{ fontFamily: fonts.regular, fontSize: 15, color: C.muted }}>XP</Text>
          </Text>
        </View>
      )}
      {/* Guests: ranking needs an account — the ask lives at the bottom (round 6). */}
      {isGuest ? (
        <BottomAction tabBar={false}>
          <Button label={t('Créer un compte', 'Kreye yon kont')} onPress={() => openAuth('signup')} fullWidth />
          <Button variant="text" size="sm" label={t('Se connecter', 'Konekte')} onPress={() => openAuth('signin')} fullWidth />
        </BottomAction>
      ) : null}
    </SafeAreaView>
  );
}
