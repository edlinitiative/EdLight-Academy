import React, { useEffect, useState } from 'react';
import { Modal, View, Text, ScrollView, StyleSheet } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import useStore from '../contexts/store';
import { updateUserGrade } from '../services/firebase';
import { navigateToTab } from '../navigation/AppNavigator';
import { areNotificationsEnabled, scheduleEngagementReminders } from '../services/notificationService';
import { useTheme, touch } from '../theme/theme';
import { tapLight, select } from '../utils/haptics';
import { useReduceMotion, modalAnimation } from '../utils/motion';
import {
  startOnboardingRuntime, useOnboardingSurface, completeWelcomeStep, setMissionStatus,
} from '../onboarding/onboardingState';
import NotificationPrePromptSheet from './ui/NotificationPrePromptSheet';
import PressableScale from './ui/PressableScale';
import Button from './ui/Button';
import { markWelcomeShownThisSession } from './NavTour';
import { CORNER } from '../theme/theme';

/**
 * The first-run welcome (Stitch 12d), driven by the onboarding coordinator
 * (src/onboarding/coordinator.ts) so it can never share the screen with the
 * navigation help, an invitation, or the sign-in sheet.
 *
 *   1. welcome — a full page: language tiles (Kreyòl first, the default), then
 *      the class tiles. Picking a class arms "Kòmanse"; the button commits it
 *      (drives adaptive content via gradeProfile / pickHomeSuggestion, persisted
 *      to the user doc so a reinstall keeps it). Also reopened from Profile
 *      (setGradeChosen(false)), where the current class is preselected.
 *   2. mission — brand-new students (no activity yet, not arriving through an
 *      invitation) are offered today's challenge as their first useful action.
 *      The 2026-08 activation analysis found 53% of signups never took a single
 *      action in their first session; this step gives that session one obvious
 *      thing to do.
 *
 * Never blocks — every path sets gradeChosen so it won't ask again.
 *
 * Also hosts the onboarding runtime (link + navigation listeners) and the
 * notification pre-prompt sheet, because this component is always mounted
 * inside the NavigationContainer. Both are singletons, so mounting them again
 * elsewhere later is harmless.
 */

/** NS I…IV stand alone: never mapped to the old class names. */
const NS_TILES = [
  { code: 'NS1', label: 'NS I' },
  { code: 'NS2', label: 'NS II' },
  { code: 'NS3', label: 'NS III' },
  { code: 'NS4', label: 'NS IV' },
] as const;
/**
 * The device's language, when it is one the app speaks (r10: never preselect a
 * language the student didn't choose — follow the phone, else leave both off).
 */
function deviceLanguage(): 'fr' | 'ht' | null {
  try {
    const locale = String(Intl.DateTimeFormat().resolvedOptions().locale || '').toLowerCase();
    if (locale.startsWith('ht')) return 'ht';
    if (locale.startsWith('fr')) return 'fr';
  } catch { /* no Intl — leave both off */ }
  return null;
}

const FONDAMENTAL = [
  { code: '7e', label: '7e', ht: '7yèm' },
  { code: '8e', label: '8e', ht: '8yèm' },
  { code: '9e', label: '9e', ht: '9yèm' },
] as const;

export default function WelcomeGradeModal() {
  const language = useStore((s) => s.language);
  const user = useStore((s) => s.user);
  const grade = useStore((s) => s.grade);
  const quizAttempts = useStore((s) => s.quizAttempts);
  const enrolledCourses = useStore((s) => s.enrolledCourses);
  const setGrade = useStore((s) => s.setGrade);
  const setGradeChosen = useStore((s) => s.setGradeChosen);
  const setLanguage = useStore((s) => s.setLanguage);
  const { colors, fonts, typeScale } = useTheme();
  const reduce = useReduceMotion();
  // Insets come from the app-root provider (context crosses the Modal portal).
  // A native <SafeAreaView> INSIDE this statusBarTranslucent Modal measured 0
  // on device, so the wordmark and "Passer" drew under the status bar (build 63).
  const insets = useSafeAreaInsets();
  const surface = useOnboardingSurface();
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  useEffect(() => { startOnboardingRuntime(); }, []);

  // Brand-new student — nothing attempted yet. Returning users changing their
  // grade from Profile skip straight past the pitch.
  const isFirstRun =
    Object.values(quizAttempts as Record<string, any[]>).flat().length === 0 &&
    enrolledCourses.length === 0;

  const visible = surface === 'welcome' || surface === 'mission';
  const showMission = surface === 'mission';

  // The pending pick. Seeded with the stored class each time the page opens,
  // so a student reopening it from Profile sees their own class selected.
  const [picked, setPicked] = useState<string | null>(grade);
  // The language tile shown as chosen. A returning student sees their own; a
  // first run follows the device locale (fr → Français, ht → Kreyòl), else
  // neither is marked until tapped (r10).
  const [langPicked, setLangPicked] = useState<'fr' | 'ht' | null>(
    isFirstRun ? deviceLanguage() : (language === 'fr' ? 'fr' : 'ht'),
  );
  useEffect(() => {
    if (surface !== 'welcome') return;
    markWelcomeShownThisSession();
    setPicked(grade);
    if (!isFirstRun) { setLangPicked(language === 'fr' ? 'fr' : 'ht'); return; }
    const device = deviceLanguage();
    setLangPicked(device);
    if (device && device !== language) setLanguage(device);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [surface]);

  const chooseLanguage = (next: 'fr' | 'ht') => {
    if (next === langPicked && next === language) return;
    select();
    setLangPicked(next);
    if (next === language) return;
    setLanguage(next);
    // Scheduled reminders carry copy in the old language — refresh them.
    areNotificationsEnabled()
      .then((on) => { if (on) return scheduleEngagementReminders(); })
      .catch(() => {});
  };

  const pick = (code: string) => {
    if (code === picked) return;
    select();
    setPicked(code);
  };

  const finish = (code: string) => {
    tapLight();
    setGrade(code);
    completeWelcomeStep(isFirstRun);
    setGradeChosen(true);
    // Fire-and-forget — grade selection never waits on the network. Guests
    // have no uid; their grade is backfilled at sign-in (see App.tsx AuthGate).
    if (user?.uid) updateUserGrade(user.uid, code);
  };

  // Skip keeps any existing grade untouched (a returning user reopening the
  // picker from Profile and tapping "Passer" must not lose their class).
  const skip = () => {
    completeWelcomeStep(isFirstRun);
    setGradeChosen(true);
  };

  const startMission = () => {
    tapLight();
    setMissionStatus('done');
    navigateToTab('Trivia', { daily: true });
  };

  // ── pieces ────────────────────────────────────────────────────────────────

  /**
   * One tile for every choice on this page (TestFlight build 63, "size
   * formatting and all look weird"): the same height, the same title size per
   * row, no 26–44pt display numerals in tall cards. Selection is the filled
   * azure ground (white label) instead of a 28pt disc, so a 4-up row of ~80pt
   * tiles keeps its whole width for the label. Titles are one line and shrink
   * rather than wrap, so large text never breaks a word ("Fondamenta / l").
   * Round 8: selected = the tonal azureSoft wash with an ink label (never a
   * solid ink tile); flat surface fill otherwise, no shadow.
   * Round 10: one size per row — language 17, all eight classes 15 (so
   * "Après Bac" fits at the same size as "NS I"), Source Sans semibold.
   */
  const Tile = ({
    selected, onPress, title, a11y, titleSize = 17,
  }: {
    selected: boolean; onPress: () => void; title: string;
    a11y: string; titleSize?: number;
  }) => (
    <PressableScale
      onPress={onPress}
      haptic={false}
      pressedScale={0.97}
      accessibilityRole="radio"
      accessibilityState={{ selected, checked: selected }}
      accessibilityLabel={a11y}
      style={[styles.tile, { backgroundColor: selected ? colors.azureSoft : colors.surface }]}
    >
      <Text
        numberOfLines={1}
        adjustsFontSizeToFit
        minimumFontScale={0.6}
        maxFontSizeMultiplier={1.3}
        style={{ fontFamily: fonts.medium, fontSize: titleSize, lineHeight: Math.round(titleSize * 1.25), textAlign: 'center', color: selected ? colors.azureInk : colors.ink }}
      >
        {title}
      </Text>
    </PressableScale>
  );

  const SectionLabel = ({ ht, fr }: { ht: string; fr: string }) => (
    <Text accessibilityRole="header" style={[typeScale.meta, { color: colors.muted, marginTop: 24, marginBottom: 12 }]}>
      <Text style={{ fontFamily: fonts.bold, color: colors.ink }}>{ht}</Text>
      {' · '}
      {fr}
    </Text>
  );

  const nsMeta = t('Nouveau secondaire', 'Nouvo segondè');

  return (
    <>
      {/* ONE modal for both steps (two would race on iOS: presenting the second
          while the first is still dismissing fails). The welcome fills it with
          an opaque page; the mission is a short sheet over a scrim. */}
      <Modal
        visible={visible}
        transparent
        animationType={modalAnimation(reduce)}
        statusBarTranslucent
        onRequestClose={showMission ? () => setMissionStatus('done') : skip}
      >
        {!showMission ? (
        <View style={{ flex: 1, backgroundColor: colors.bg, paddingTop: insets.top, paddingBottom: insets.bottom }}>
          <View style={styles.header}>
            <Text maxFontSizeMultiplier={1.2} style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 24, letterSpacing: -0.6, color: colors.azureInk }}>EdLight Academy</Text>
            <View style={{ flexDirection: 'row', alignItems: 'center' }}>
              <PressableScale
                onPress={skip}
                haptic={false}
                accessibilityRole="button"
                accessibilityLabel={t('Passer', 'Sote')}
                style={{ minHeight: touch.min, minWidth: touch.min, paddingHorizontal: 10, alignItems: 'center', justifyContent: 'center' }}
              >
                <Text style={{ fontFamily: fonts.medium, fontSize: 17, lineHeight: 22, color: colors.azure }}>{t('Passer', 'Sote')}</Text>
              </PressableScale>
            </View>
          </View>

          {/* r11: the block sits top-aligned 32pt under the header row (no
              centred band above it); the CTA stays pinned in thumb reach. */}
          <ScrollView contentContainerStyle={{ flexGrow: 1, paddingTop: 32, paddingHorizontal: 16, paddingBottom: 20 }} showsVerticalScrollIndicator={false}>
            <View style={{ width: '100%', maxWidth: 520, alignSelf: 'center' }}>
              <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} style={[typeScale.pageTitle, { fontSize: 22, lineHeight: 30, color: colors.ink }]}>
                {isFirstRun ? t('Bienvenue', 'Byenvini') : t('Ta classe', 'Klas ou')}
              </Text>

              {/* Language first — the rest of the page re-renders in it. */}
              <SectionLabel ht="Chwazi lang ou" fr="Choisis ta langue" />
              <View accessibilityRole="radiogroup" style={styles.row}>
                <Tile selected={langPicked === 'ht'} onPress={() => chooseLanguage('ht')} title="Kreyòl" a11y="Kreyòl ayisyen" />
                <Tile selected={langPicked === 'fr'} onPress={() => chooseLanguage('fr')} title="Français" a11y="Français" />
              </View>

              <SectionLabel ht="Ki klas ou ye ?" fr="Quelle classe ?" />
              {/* One 4-column grid: NS I–IV, then 7e · 8e · 9e · Apre Bak. */}
              <View accessibilityRole="radiogroup" style={{ gap: 12 }}>
                <View style={styles.row}>
                  {NS_TILES.map((g) => (
                    <Tile key={g.code} selected={picked === g.code} onPress={() => pick(g.code)} title={g.label} titleSize={15} a11y={`${g.label}, ${nsMeta}`} />
                  ))}
                </View>
                <View style={styles.row}>
                  {FONDAMENTAL.map((g) => {
                    const label = isCreole ? g.ht : g.label;
                    return (
                      <Tile key={g.code} selected={picked === g.code} onPress={() => pick(g.code)} title={label} titleSize={15} a11y={`${t(`${g.label} année`, `${g.ht} ane`)}, ${t('Fondamental', 'Fondamantal')}`} />
                    );
                  })}
                  <Tile
                    selected={picked === 'POSTBAC'}
                    onPress={() => pick('POSTBAC')}
                    title={t('Après Bac', 'Apre Bak')}
                    titleSize={15}
                    a11y={t('Après le Bac, préfac et concours', 'Apre Bak, prefak ak konkou')}
                  />
                </View>
              </View>
            </View>
          </ScrollView>

          {/* Pinned commit. Disabled until a class is picked. */}
          <View style={[styles.footer, { backgroundColor: colors.bg }]}>
            <View style={{ width: '100%', maxWidth: 520, alignSelf: 'center' }}>
              <Button
                size="lg"
                fullWidth
                disabled={!picked}
                label={t('Commencer', 'Kòmanse')}
                onPress={() => picked && finish(picked)}
              />
            </View>
          </View>
        </View>
        ) : (
        <View style={styles.overlay}>
          {/* Dialog spec (r8): white, square, flat, left-aligned; title 22,
              one short value line, one action row (text left, primary right half). */}
          <View style={[styles.card, { backgroundColor: colors.bg }]} accessibilityViewIsModal>
            <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.35, color: colors.ink }}>
              {t('Ton premier quiz t’attend', 'Premye quiz ou ap tann ou')}
            </Text>
            <Text style={[typeScale.body, { color: colors.muted, marginTop: 4 }]}>
              {t('2 min · +50 XP', '2 min · +50 XP')}
            </Text>
            <View style={styles.actions}>
              <View style={{ flex: 1, alignItems: 'flex-start' }}>
                <Button
                  variant="text"
                  label={t('Plus tard', 'Pita')}
                  onPress={() => setMissionStatus('done')}
                  style={{ paddingHorizontal: 0 }}
                />
              </View>
              <View style={{ flex: 1 }}>
                <Button
                  fullWidth
                  label={t('Commencer', 'Kòmanse')}
                  accessibilityLabel={t('Commencer le quiz', 'Kòmanse quiz la')}
                  onPress={startMission}
                />
              </View>
            </View>
          </View>
        </View>
        )}
      </Modal>
      <NotificationPrePromptSheet />
    </>
  );
}

const styles = StyleSheet.create({
  header: {
    flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between',
    paddingLeft: 16, paddingRight: 10, minHeight: 52,
  },
  // r11: one 12pt gap everywhere between tiles and between rows.
  row: { flexDirection: 'row', gap: 12 },
  // Same height everywhere on the page; grows (never clips) with large text.
  tile: { flex: 1, minHeight: 52, borderRadius: CORNER, paddingHorizontal: 4, paddingVertical: 10, alignItems: 'center', justifyContent: 'center' },
  footer: { paddingHorizontal: 16, paddingTop: 12, paddingBottom: 8 },
  // Opaque scrim (a solid colour at fixed alpha, no blur): the app behind stays
  // legible as context while the sheet is the one thing in focus.
  overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 420, padding: 20, borderRadius: CORNER },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 20 },
});
