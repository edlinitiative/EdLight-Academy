import React, { useState } from 'react';
import {
  Modal, View, Text, TouchableOpacity, StyleSheet, Platform, ScrollView, useWindowDimensions,
} from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import useStore from '../contexts/store';
import { useColors, typeScale, fonts, touch, breakpoints } from '../theme/theme';
import { gradeProfile } from '../config/trackConfig';
import TabIcon, { type TabIconName } from '../navigation/TabIcon';
import { useReduceMotion, modalAnimation } from '../utils/motion';
import { tapLight } from '../utils/haptics';
import { useOnboardingSurface } from '../onboarding/onboardingState';
import { chooseTourMode, pointerLayout } from '../onboarding/tourGeometry';
import { CORNER } from '../theme/theme';

type L = { fr: string; ht: string };
type Step = { tab: number; icon: TabIconName; title: L; body: L };

/**
 * Optional navigation help (audit #3 + #10).
 *
 * No longer a tour that fires the moment a grade is chosen: the onboarding
 * coordinator offers it only AFTER the student's first successful activity,
 * only on Home, and only when nothing else (welcome sheet, first mission, an
 * invitation, sign-in) owns the screen. The first card is an offer — "Non
 * merci" is a full answer and never asks again (tourCompleted).
 *
 * Placement is derived from the overlay's measured layout (onLayout) and live
 * window metrics, never module-init Dimensions. On iOS the system tab bar can't
 * be measured from JS (and moves to the top on iPad), so iOS — and any device
 * with very large text or a tablet width — gets a centred card with a
 * miniature bar instead of an arrow pointing at guessed coordinates.
 */
/**
 * One first-run dialog per session (r10): when the welcome page was shown in
 * this app session, the tour offer waits for a later launch. Module state, so
 * it resets on every cold start; WelcomeGradeModal marks it when it opens.
 */
let welcomeShownThisSession = false;
export function markWelcomeShownThisSession() { welcomeShownThisSession = true; }
/** Test hook. */
export function resetWelcomeSessionForTests() { welcomeShownThisSession = false; }

/**
 * r11: true while a first-run dialog (the welcome page, the first-mission
 * sheet or this tour) is on screen, so a tab root can hide its guest bar
 * under it. Mirrors the two components' own visibility rules.
 */
export function useFirstRunDialogVisible(): boolean {
  const surface = useOnboardingSurface();
  return surface === 'welcome' || surface === 'mission' || (NAV_HELP_OFFERED && surface === 'navHelp' && !welcomeShownThisSession);
}

/**
 * Off (Ted, 2026-12-28): the "Un tour rapide de l'app ?" sheet is explainer
 * UI. The code path stays (the coordinator still ranks navHelp lowest, and
 * its tests cover the ordering), but nothing is shown.
 */
export const NAV_HELP_OFFERED = false;

export default function NavTour() {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const window = useWindowDimensions();
  const reduce = useReduceMotion();
  const surface = useOnboardingSurface();
  const setTourCompleted = useStore((s) => s.setTourCompleted);
  const language = useStore((s) => s.language);
  const grade = useStore((s) => s.grade);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const pick = (l: L) => (isCreole ? l.ht : l.fr);
  const quizPrimary = gradeProfile(grade).primaryTab === 'Quiz';

  const steps: Step[] = [
    {
      tab: 0, icon: 'dashboard',
      title: { fr: 'Accueil', ht: 'Akèy' },
      body: { fr: 'Ta prochaine étape t’attend ici, chaque jour.', ht: 'Pwochen etap ou ap tann ou la a, chak jou.' },
    },
    {
      tab: 1, icon: 'courses',
      title: { fr: 'Cours', ht: 'Kou' },
      body: { fr: 'Tes cours en vidéo, par matière et chapitre.', ht: 'Kou videyo w yo, pa matyè ak chapit.' },
    },
    // P4 bar order: Accueil / Cours / Arène / Examens / Mon école. Profil
    // left the bar (header avatar). Quiz-primary grades (7e–8e, NS1–NS3) are
    // told quick practice lives in Examens too.
    {
      tab: 2, icon: 'games',
      title: { fr: 'Arène', ht: 'Arèn' },
      body: { fr: 'Le défi du jour, les duels et des jeux pour gagner des XP.', ht: 'Defi jodi a, defi ak zanmi ak jwèt pou genyen XP.' },
    },
    {
      tab: 3, icon: 'exams',
      title: { fr: 'Examens', ht: 'Egzamen' },
      body: quizPrimary
        ? { fr: 'Les vrais sujets d’examen, et des quiz rapides pour t’entraîner.', ht: 'Vrè sijè egzamen yo, ak ti quiz rapid pou w antrene.' }
        : { fr: 'Entraîne-toi sur les vrais sujets du Bac.', ht: 'Antrene w sou vrè sijè Bak yo.' },
    },
    {
      tab: 4, icon: 'school',
      title: { fr: 'Mon école', ht: 'Lekòl mwen' },
      body: { fr: 'La semaine de ton école, et ton profil depuis ta photo en haut.', ht: 'Semèn lekòl ou, ak pwofil ou nan foto w anwo a.' },
    },
  ];

  // -1 = the offer card; 0..4 = tab steps.
  const [index, setIndex] = useState(-1);
  const [size, setSize] = useState<{ w: number; h: number } | null>(null);

  // navHelp is the coordinator's lowest-priority surface, so holding it back
  // for this session never blocks anything else.
  const visible = NAV_HELP_OFFERED && surface === 'navHelp' && !welcomeShownThisSession;
  const offering = index < 0;
  const step = offering ? null : steps[Math.min(index, steps.length - 1)];
  const isLast = index >= steps.length - 1;

  const finish = () => {
    setTourCompleted(true);
    setIndex(-1);
  };
  const next = () => {
    tapLight();
    if (isLast) finish();
    else setIndex((i) => i + 1);
  };

  const W = size?.w ?? window.width;
  const H = size?.h ?? window.height;
  const mode = chooseTourMode({
    platform: Platform.OS,
    width: W,
    fontScale: window.fontScale,
    tabletWidth: breakpoints.tablet,
  });
  const pointer = !offering && mode === 'pointer' && step
    ? pointerLayout({ width: W, height: H, insetBottom: insets.bottom, index: step.tab })
    : null;

  // Dialog spec (r8): one action row — ink-blue text action on the left,
  // the primary on the right half. No step counter, no dots.
  const secondaryLabel = offering ? t('Non merci', 'Non mèsi') : t('Passer', 'Sote');
  const primaryLabel = offering
    ? t('Montre-moi', 'Montre m')
    : isLast ? t('Terminer', 'Fini') : t('Suivant', 'Swivan');
  const footer = (
    <View style={styles.footer}>
      <View style={{ flex: 1, alignItems: 'flex-start' }}>
        <TouchableOpacity
          onPress={finish}
          style={styles.ghostBtn}
          accessibilityRole="button"
          accessibilityLabel={offering ? secondaryLabel : t('Passer le tour', 'Sote vizit la')}
        >
          <Text style={[typeScale.action, { color: colors.azure }]}>{secondaryLabel}</Text>
        </TouchableOpacity>
      </View>
      <TouchableOpacity
        onPress={next}
        style={[styles.primaryBtn, { backgroundColor: colors.azureFill }]}
        accessibilityRole="button"
        accessibilityLabel={primaryLabel}
      >
        <Text style={[typeScale.action, { color: '#ffffff' }]}>{primaryLabel}</Text>
      </TouchableOpacity>
    </View>
  );

  /** Miniature tab bar — highlights the slot by position, not by coordinates. */
  const miniBar = step ? (
    <View
      style={[styles.miniBar, { backgroundColor: colors.surface }]}
      accessibilityElementsHidden
      importantForAccessibility="no-hide-descendants"
    >
      {steps.map((s) => {
        const on = s.tab === step.tab;
        return (
          <View key={s.tab} style={[styles.miniSlot, on && { backgroundColor: colors.bg }]}>
            <TabIcon name={s.icon} color={on ? colors.azureInk : colors.faint} size={22} focused={on} />
          </View>
        );
      })}
    </View>
  ) : null;

  const body = (
    <>
      <Text
        accessibilityRole="header"
        accessibilityHint={step ? t(`Étape ${step.tab + 1} sur ${steps.length}`, `Etap ${step.tab + 1} sou ${steps.length}`) : undefined}
        style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.35, color: colors.ink, marginBottom: 4 }}
      >
        {offering ? t('Un tour rapide de l’app ?', 'Yon ti vizit rapid nan app la ?') : pick(step!.title)}
      </Text>
      <Text style={[typeScale.body, { color: colors.muted }]}>
        {offering
          ? t('Moins d’une minute.', 'Mwens pase yon minit.')
          : pick(step!.body)}
      </Text>
      {!offering && mode === 'map' ? miniBar : null}
      {footer}
    </>
  );

  return (
    <Modal
      visible={visible}
      transparent
      animationType={modalAnimation(reduce)}
      statusBarTranslucent
      onRequestClose={finish}
      supportedOrientations={['portrait', 'landscape']}
    >
      <View
        style={[styles.backdrop]}
        onLayout={(e) => {
          const { width, height } = e.nativeEvent.layout;
          if (!size || size.w !== width || size.h !== height) setSize({ w: width, h: height });
        }}
      >

        {pointer && step ? (
          <View
            pointerEvents="none"
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={[
              styles.spotlight,
              { backgroundColor: colors.surface, ...pointer.spot },
            ]}
          >
            <TabIcon name={step.icon} color={colors.azure} size={23} focused />
          </View>
        ) : null}

        {pointer ? (
          <View
            accessibilityViewIsModal
            style={[styles.card, { backgroundColor: colors.bg, position: 'absolute', ...pointer.tip }]}
          >
            {body}
            <View style={[styles.arrow, { borderTopColor: colors.bg, left: pointer.arrowLeft }]} />
          </View>
        ) : (
          <View style={styles.center} pointerEvents="box-none">
            <ScrollView
              contentContainerStyle={styles.centerScroll}
              style={{ width: '100%' }}
              bounces={false}
            >
              <View accessibilityViewIsModal style={[styles.card, styles.centerCard, { backgroundColor: colors.bg }]}>
                {body}
              </View>
            </ScrollView>
          </View>
        )}
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  backdrop: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)' },
  spotlight: {
    position: 'absolute',
    borderRadius: 999,
    alignItems: 'center',
    justifyContent: 'center',
  },
  card: { borderRadius: CORNER, padding: 20 },
  center: { ...StyleSheet.absoluteFillObject, justifyContent: 'center' },
  centerScroll: { flexGrow: 1, justifyContent: 'center', alignItems: 'center', padding: 16 },
  centerCard: { width: '100%', maxWidth: 420 },
  footer: { flexDirection: 'row', alignItems: 'center', marginTop: 20, gap: 12 },
  // Same anatomy as the Button primitive: square, 48 tall, right half.
  primaryBtn: {
    flex: 1, borderRadius: CORNER, paddingHorizontal: 16, minHeight: 48,
    alignItems: 'center', justifyContent: 'center',
  },
  ghostBtn: { minHeight: touch.min, alignItems: 'center', justifyContent: 'center' },
  miniBar: {
    flexDirection: 'row', marginTop: 16, borderRadius: CORNER,
    padding: 4, justifyContent: 'space-between',
  },
  miniSlot: { flex: 1, height: 40, borderRadius: CORNER, alignItems: 'center', justifyContent: 'center' },
  arrow: {
    position: 'absolute', bottom: -9, width: 0, height: 0,
    borderLeftWidth: 9, borderRightWidth: 9, borderTopWidth: 10,
    borderLeftColor: 'transparent', borderRightColor: 'transparent',
  },
});
