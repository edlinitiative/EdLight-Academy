import React, { useEffect, useState } from 'react';
import { View, Text, ScrollView, Alert, AppState, Linking, Pressable } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import * as Notifications from 'expo-notifications';
import { useQueryClient } from '@tanstack/react-query';
import {
  Trophy, Sun, Languages, Vibrate, Info, Bell, Users, Eye, Mail, Presentation, Share2,
  HandHeart, Megaphone, AtSign, UserPlus, SlidersHorizontal,
} from 'lucide-react-native';
import useStore from '../contexts/store';
import { useTheme } from '../theme/theme';
import SubpageHeader from '../components/ui/SubpageHeader';
import { SettingsCard, SettingsRow, SettingsSwitch, SettingsChoice } from '../components/profile/SettingsCard';
import ReleaseLine from '../components/profile/ReleaseLine';
import InviteSheet from '../components/InviteSheet';
import StudyReminderRow from '../components/plan/StudyReminderRow';
import { openInstagram } from '../components/FollowInstagram';
import { useIsAmbassador } from '../hooks/useAmbassadors';
import { useTrivia } from '../hooks/useTrivia';
import { logoutUser, deleteAccount } from '../services/authService';
import { saveNotificationPrefs, getNotificationPrefs } from '../services/firebase';
import { setLeaderboardOptIn } from '../services/triviaService';
import { setBoardVisibility } from '../services/leaderboardService';
import { onBoardVisibilityChanged } from '../services/standingPublisher';
import { queryKeys } from '../lifecycle/queryKeys';
import { usePreference } from '../settings/preferences';
import { select as hapticSelect } from '../utils/haptics';
import { useContentContainerStyle } from '../components/ui/ContentContainer';
import FriendsPrivacySection from '../components/friends/FriendsPrivacySection';
import {
  areNotificationsEnabled,
  setNotificationsEnabled as persistNotificationsEnabled,
  askForNotifications,
  getNotificationPermissionAction,
  openNotificationSettings,
  scheduleEngagementReminders,
} from '../services/notificationService';

const GUTTER = 20;
const GAP = 28;
const ABOUT_URL = 'https://edlight.org';

/**
 * Réglages (Ted, 2026-12-28: "like in Tikra, profile is different from
 * settings"). Pushed from the gear on Profil. Profil shows who the student
 * is; everything here is how the app behaves.
 *
 *   signed in  Préférences (notifications with the narrower ones folded under
 *              "Autres notifications", langue, thème, vibrations), Compte
 *              (classement visibility, classes, sharing), EdLight, then sign
 *              out / delete as quiet text and the version.
 *   guest      Préférences (notifications + rappel d'étude, langue, thème,
 *              vibrations) and À propos.
 */
export default function SettingsScreen() {
  const { colors, fonts, isDark } = useTheme();
  const navigation = useNavigation<any>();
  const queryClient = useQueryClient();
  const centerColumn = useContentContainerStyle('readable');
  const dangerInk = isDark ? colors.danger : '#B91C1C';
  const { user, isAuthenticated, language, setLanguage, theme, setTheme, logout } = useStore();
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const signedIn = isAuthenticated && !!user;

  const { profile } = useTrivia();
  const isAmbassador = useIsAmbassador(user?.uid);
  const [hapticsEnabled, setHapticsEnabled] = usePreference('hapticsEnabled');
  const [notificationsEnabled, setNotificationsEnabled] = useState(false);
  // Refused at the OS level: the switch can't fix it, only the system settings can.
  const [notificationsBlocked, setNotificationsBlocked] = useState(false);
  const [emailRemindersEnabled, setEmailRemindersEnabled] = useState(true);
  const [competitionUpdatesEnabled, setCompetitionUpdatesEnabled] = useState(true);
  const [arenaAnnouncementsEnabled, setArenaAnnouncementsEnabled] = useState(true);
  const [friendUpdatesEnabled, setFriendUpdatesEnabled] = useState(true);
  const [moreNotifs, setMoreNotifs] = useState(false);
  const [inviteOpen, setInviteOpen] = useState(false);
  const [scrolled, setScrolled] = useState(false);

  // Public-board visibility. Everyone appears by default (auto-alias); this
  // switch is the opt-out. Local override for instant feedback.
  const [boardVisibleOverride, setBoardVisibleOverride] = useState<boolean | null>(null);
  const boardVisible = boardVisibleOverride ?? (profile?.leaderboard?.optedIn !== false);
  const handleBoardVisibilityToggle = async (next: boolean) => {
    setBoardVisibleOverride(next);
    if (!user?.uid) return;
    await Promise.all([
      setLeaderboardOptIn(user.uid, { optedIn: next }),
      setBoardVisibility(user.uid, next),
      onBoardVisibilityChanged(user.uid, next), // off: no longer counted in Top X % either
    ]);
    queryClient.invalidateQueries({ queryKey: ['leaderboard-weekly'] });
    queryClient.invalidateQueries({ queryKey: queryKeys.triviaProfile(user.uid) });
  };

  // Read on mount and every time the app comes back to the foreground — the
  // student may have just changed the permission in the system settings.
  useEffect(() => {
    const refresh = () => {
      areNotificationsEnabled().then(setNotificationsEnabled).catch(() => {});
      getNotificationPermissionAction()
        .then((a) => setNotificationsBlocked(a === 'settings'))
        .catch(() => {});
    };
    refresh();
    const sub = AppState.addEventListener('change', (st) => { if (st === 'active') refresh(); });
    return () => sub.remove();
  }, []);

  // Server-side prefs: the backend crons read only Firestore.
  useEffect(() => {
    if (!user?.uid) return;
    getNotificationPrefs(user.uid)
      .then((p) => {
        setEmailRemindersEnabled(p.emailNotifications !== false);
        setCompetitionUpdatesEnabled(p.competitionUpdates !== false);
        setArenaAnnouncementsEnabled(p.arenaAnnouncements !== false);
        setFriendUpdatesEnabled(p.friendUpdates !== false);
      })
      .catch(() => {});
  }, [user?.uid]);

  async function savePref(key: 'emailNotifications' | 'competitionUpdates' | 'arenaAnnouncements' | 'friendUpdates', value: boolean, set: (v: boolean) => void) {
    set(value);
    if (!user?.uid) return;
    try {
      await saveNotificationPrefs(user.uid, { [key]: value });
    } catch {
      set(!value); // put the switch back if the write failed
    }
  }

  async function handleNotificationToggle(value: boolean) {
    if (value) {
      // Explicit opt-in: explain → OS dialog (at most once) → or the settings
      // path after an earlier refusal. Never a silent re-prompt.
      setNotificationsEnabled(true);
      const result = await askForNotifications('profile');
      if (result !== 'granted') {
        setNotificationsEnabled(false);
        await persistNotificationsEnabled(false);
        setNotificationsBlocked(result === 'blocked' || result === 'denied');
        return;
      }
      setNotificationsBlocked(false);
      await persistNotificationsEnabled(true);
      // Also record it server-side, or the backend keeps sending nudges.
      if (user?.uid) saveNotificationPrefs(user.uid, { studyReminders: true }).catch(() => {});
      await scheduleEngagementReminders();
    } else {
      setNotificationsEnabled(false);
      await persistNotificationsEnabled(false);
      if (user?.uid) saveNotificationPrefs(user.uid, { studyReminders: false }).catch(() => {});
      await Notifications.cancelAllScheduledNotificationsAsync();
    }
  }

  function handleHapticsToggle(value: boolean) {
    setHapticsEnabled(value);
    // Confirm "on" with the very feedback it enables (the setter is synchronous).
    if (value) hapticSelect();
  }

  function handleLanguageChange(next: string) {
    if (next === language) return;
    setLanguage(next);
    areNotificationsEnabled()
      .then((enabled) => { if (enabled) return scheduleEngagementReminders(); })
      .catch(() => {});
  }

  function handleLogout() {
    Alert.alert(
      t('Déconnexion', 'Dekoneksyon'),
      t('Tu veux vraiment te déconnecter ?', 'Ou vle dekonekte?'),
      [
        { text: t('Annuler', 'Anile'), style: 'cancel' },
        {
          text: t('Se déconnecter', 'Dekonekte'),
          style: 'destructive',
          onPress: async () => {
            try { await logoutUser(); } catch { /* ignore */ }
            logout();
            navigation.goBack();
          },
        },
      ],
    );
  }

  function handleDeleteAccount() {
    Alert.alert(
      t('Supprimer le compte', 'Efase kont lan'),
      t(
        'Cette action est définitive. Ton compte et tes données personnelles (progression, XP, scores) seront supprimés. Dans les compétitions déjà jouées, tes résultats restent dans les classements sous le nom « Compte supprimé », sans ton nom ni ta photo. Impossible de revenir en arrière.',
        'Aksyon sa a definitif. Kont ou ak done pèsonèl ou yo (pwogrè, XP, nòt) ap efase. Nan konpetisyon ki deja jwe yo, rezilta ou rete nan klasman an sou non « Kont efase », san non ou ni foto ou. Ou pa ka defè sa.',
      ),
      [
        { text: t('Annuler', 'Anile'), style: 'cancel' },
        {
          text: t('Supprimer', 'Efase'),
          style: 'destructive',
          onPress: () =>
            Alert.alert(
              t('Confirmer la suppression', 'Konfime efasman an'),
              t('Dernière étape : supprimer ton compte pour de bon ?', 'Dènye etap : efase kont ou nèt ?'),
              [
                { text: t('Annuler', 'Anile'), style: 'cancel' },
                {
                  text: t('Supprimer définitivement', 'Efase nèt'),
                  style: 'destructive',
                  onPress: async () => {
                    try {
                      await deleteAccount();
                      logout();
                      navigation.goBack();
                    } catch (e: any) {
                      Alert.alert(
                        t('Erreur', 'Erè'),
                        e?.message || t('Suppression impossible. Réessaie.', 'Efasman echwe. Eseye ankò.'),
                      );
                    }
                  },
                },
              ],
            ),
        },
      ],
    );
  }

  const languageControl = (
    <SettingsChoice
      accessibilityLabel={t('Langue', 'Lang')}
      options={[{ key: 'ht', label: 'Kreyòl' }, { key: 'fr', label: 'Français' }]}
      value={isCreole ? 'ht' : 'fr'}
      onChange={handleLanguageChange}
    />
  );
  const themeControl = (
    <SettingsChoice
      accessibilityLabel={t('Thème', 'Tèm')}
      options={[{ key: 'light', label: t('Jour', 'Jou') }, { key: 'dark', label: t('Nuit', 'Nwit') }]}
      value={theme === 'dark' ? 'dark' : 'light'}
      onChange={(k) => setTheme(k as 'light' | 'dark')}
    />
  );
  const hapticsRow = (
    <SettingsRow
      icon={Vibrate}
      label={t('Vibrations', 'Vibrasyon')}
      accessory={<SettingsSwitch value={hapticsEnabled} onValueChange={handleHapticsToggle} accessibilityLabel={t('Vibrations', 'Vibrasyon')} />}
    />
  );
  const aboutRow = (
    <SettingsRow icon={Info} label={t('À propos d’EdLight', 'Konsènan EdLight')} onPress={() => Linking.openURL(ABOUT_URL).catch(() => {})} />
  );

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      {/* Sweep 12-29: the pushed-screen header (back arrow + compact title 22). */}
      <SubpageHeader title={t('Réglages', 'Paramèt')} backLabel={t('Profil', 'Pwofil')} rule={scrolled} />
      <ScrollView alwaysBounceVertical={false} contentContainerStyle={[{ paddingBottom: 80 }, centerColumn]} showsVerticalScrollIndicator={false}
        onScroll={(e) => { const next = e.nativeEvent.contentOffset.y > 4; if (next !== scrolled) setScrolled(next); }} scrollEventThrottle={16}>
        <View style={{ paddingHorizontal: GUTTER, marginTop: 8 }}>
          <SettingsCard title={t('Préférences', 'Preferans')}>
            {/* Notifications + the daily study reminder's hour: for guests
                too (Mon plan's reminders are scheduled on the phone). */}
            {notificationsBlocked ? (
                // Refused at the OS level: offer the system settings, never re-prompt.
                <SettingsRow
                  icon={Bell}
                  label={t('Notifications', 'Notifikasyon')}
                  sublabel={t('Désactivées dans les réglages du téléphone', 'Dezaktive nan paramèt telefòn nan')}
                  sublabelTone="status"
                  value={t('Réglages', 'Paramèt')}
                  onPress={openNotificationSettings}
                />
              ) : (
                <SettingsRow
                  icon={Bell}
                  label={t('Notifications', 'Notifikasyon')}
                  accessory={<SettingsSwitch value={notificationsEnabled} onValueChange={handleNotificationToggle} accessibilityLabel={t('Notifications', 'Notifikasyon')} />}
                />
              )}
            {notificationsEnabled && !notificationsBlocked ? <StudyReminderRow /> : null}
            {signedIn ? (
              <SettingsRow
                icon={SlidersHorizontal}
                label={t('Autres notifications', 'Lòt notifikasyon')}
                expanded={moreNotifs}
                onPress={() => setMoreNotifs((v) => !v)}
              />
            ) : null}
            {signedIn && moreNotifs ? (
              <>
                <SettingsRow
                  icon={Mail}
                  label={t('Emails de rappel', 'Imèl rapèl')}
                  accessory={<SettingsSwitch value={emailRemindersEnabled} onValueChange={(v) => savePref('emailNotifications', v, setEmailRemindersEnabled)} accessibilityLabel={t('Emails de rappel', 'Imèl rapèl')} />}
                />
                {/* Server-side: api/_lib/competitionNotify.ts skips the push when false. */}
                <SettingsRow
                  icon={Users}
                  label={t('Compétitions et équipes', 'Konpetisyon ak ekip')}
                  accessory={<SettingsSwitch value={competitionUpdatesEnabled} onValueChange={(v) => savePref('competitionUpdates', v, setCompetitionUpdatesEnabled)} accessibilityLabel={t('Compétitions et équipes', 'Konpetisyon ak ekip')} />}
                />
                {/* Server-side: api/arena/_announce.ts skips this student when false. */}
                <SettingsRow
                  icon={Trophy}
                  label={t('Championnats de l’Arène', 'Chanpyona Arèn nan')}
                  accessory={<SettingsSwitch value={arenaAnnouncementsEnabled} onValueChange={(v) => savePref('arenaAnnouncements', v, setArenaAnnouncementsEnabled)} accessibilityLabel={t('Championnats de l’Arène', 'Chanpyona Arèn nan')} />}
                />
                {/* Server-side: api/_lib/friendsNotify.ts skips request / accepted pushes when false. */}
                <SettingsRow
                  icon={UserPlus}
                  label={t('Demandes d’amis', 'Demann zanmi')}
                  accessory={<SettingsSwitch value={friendUpdatesEnabled} onValueChange={(v) => savePref('friendUpdates', v, setFriendUpdatesEnabled)} accessibilityLabel={t('Demandes d’amis', 'Demann zanmi')} />}
                />
              </>
            ) : null}
            <SettingsRow icon={Languages} label={t('Langue', 'Lang')} accessory={languageControl} />
            <SettingsRow icon={Sun} label={t('Thème', 'Tèm')} accessory={themeControl} />
            {hapticsRow}
          </SettingsCard>
        </View>

        {signedIn ? (
          <View style={{ paddingHorizontal: GUTTER, marginTop: GAP }}>
            <SettingsCard title={t('Compte', 'Kont')}>
              <SettingsRow icon={Presentation} label={t('Mes classes', 'Klas mwen yo')} onPress={() => navigation.navigate('Classes')} />
              <SettingsRow icon={Share2} label={t('Partager mon suivi', 'Pataje swivi mwen')} onPress={() => navigation.navigate('ProgressShare')} />
            </SettingsCard>
          </View>
        ) : null}

        {/* Mes amis: contact opt-in + who may invite me (server-side, api/friends). */}
        {signedIn ? (
          <View style={{ paddingHorizontal: GUTTER }}>
            {/* R7: both "Apparaître…" switches live together in Confidentialité. */}
            <FriendsPrivacySection
              style={{ marginTop: GAP }}
              leading={(
                <SettingsRow
                  icon={Eye}
                  label={t('Apparaître dans le classement', 'Parèt nan klasman an')}
                  sublabel={t('Classement et Top %', 'Klasman ak Top %')}
                  accessory={<SettingsSwitch value={boardVisible} onValueChange={handleBoardVisibilityToggle} accessibilityLabel={t('Apparaître dans le classement et le Top %', 'Parèt nan klasman an ak Top %')} />}
                />
              )}
            />
          </View>
        ) : null}

        <View style={{ paddingHorizontal: GUTTER, marginTop: GAP }}>
          <SettingsCard title="EdLight">
            {signedIn ? (
              <>
                <SettingsRow icon={UserPlus} label={t('Inviter des amis', 'Envite zanmi')} onPress={() => setInviteOpen(true)} />
                <SettingsRow icon={HandHeart} label={t('Devenir enseignant bénévole', 'Vin yon pwofesè volontè')} onPress={() => navigation.navigate('Teach')} />
                <SettingsRow icon={Megaphone} label={isAmbassador ? t('Tableau ambassadeur', 'Tablo anbasadè') : t('Devenir ambassadeur', 'Vin anbasadè')} onPress={() => navigation.navigate('Ambassador')} />
              </>
            ) : null}
            {/* Following EdLight: a quiet row for everyone (no Home prompt). */}
            <SettingsRow icon={AtSign} label="Instagram" value="@edlightacademy" onPress={openInstagram} />
            {aboutRow}
          </SettingsCard>
        </View>

        {/* Sign out and delete: the very bottom, quiet text, no icons. */}
        {signedIn ? (
          <View style={{ paddingHorizontal: GUTTER, marginTop: GAP, alignItems: 'flex-start' }}>
            <Pressable onPress={handleLogout} accessibilityRole="button" hitSlop={6} style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: colors.ink }}>{t('Se déconnecter', 'Dekonekte')}</Text>
            </Pressable>
            <Pressable onPress={handleDeleteAccount} accessibilityRole="button" hitSlop={6} style={{ minHeight: 44, justifyContent: 'center' }}>
              <Text style={{ fontFamily: fonts.regular, fontSize: 15, color: dangerInk }}>{t('Supprimer mon compte', 'Efase kont mwen')}</Text>
            </Pressable>
          </View>
        ) : null}
        <ReleaseLine lang={isCreole ? 'ht' : 'fr'} style={{ paddingHorizontal: GUTTER, marginTop: signedIn ? 4 : 20 }} />
      </ScrollView>

      <InviteSheet visible={inviteOpen} onClose={() => setInviteOpen(false)} lang={isCreole ? 'ht' : 'fr'} />
    </SafeAreaView>
  );
}
