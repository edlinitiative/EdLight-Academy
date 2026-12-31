import React, { useEffect, useMemo, useRef, useState } from 'react';
import { Modal, View, Text, ScrollView, StyleSheet, useWindowDimensions, type LayoutChangeEvent, Image } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { ChevronLeft } from 'lucide-react-native';
import useStore from '../contexts/store';
import { updateUserGrade, updateUser } from '../services/firebase';
import { navigateToTab } from '../navigation/AppNavigator';
import { areNotificationsEnabled, scheduleEngagementReminders } from '../services/notificationService';
import { useTheme, touch, CORNER } from '../theme/theme';
import { tapLight, select } from '../utils/haptics';
import { useReduceMotion, modalAnimation } from '../utils/motion';
import {
  startOnboardingRuntime, useOnboardingSurface, completeWelcomeStep, setMissionStatus,
} from '../onboarding/onboardingState';
import NotificationPrePromptSheet from './ui/NotificationPrePromptSheet';
import PressableScale from './ui/PressableScale';
import Button from './ui/Button';
import Icon from './ui/Icon';
import { artFor, type ArtSlotKey } from './illustrations';
import { StepProgress, StepView, OptionCard } from './welcome/WelcomeParts';
import WelcomePhoto, { PHOTO_MAX, Rise, WELCOME_NAVY } from './welcome/WelcomePhoto';
import { StatusBar } from 'expo-status-bar';
import { markWelcomeShownThisSession } from './NavTour';
import { TRACKS, TRACK_LEVEL } from '../config/trackConfig';

/**
 * The first-run welcome, driven by the onboarding coordinator
 * (src/onboarding/coordinator.ts) so it can never share the screen with the
 * navigation help, an invitation, or the sign-in sheet.
 *
 *   1. welcome — ONE QUESTION PER SCREEN (Ted, 2026-12-29: "make the
 *      Bienvenue more premium — one question after the other"):
 *        bienvenue  hero (illustration, "Bienvenue sur EdLight Academy", Commencer /
 *                   J'ai déjà un compte — the latter opens the sign-in sheet;
 *                   the coordinator hides this page while it is up)
 *        langue     Kreyòl / Français (device language preselected, r10)
 *        classe     NS I–IV, 7e–9e, Après le Bac
 *        série      NS IV only, optional (Passer): the Bac série, saved like
 *                   Profil's saveTrack (store + users.track)
 *        résumé     "NS IV / SES", the objective it implies, "C'est parti"
 *      A single tap answers and advances (200ms confirm). Back chevron on
 *      every question; "Passer" on the optional ones. A returning student
 *      reopening it from Profil / Accueil ("Ta classe") gets only classe
 *      (+ série) and the last answer commits.
 *      The class drives adaptive content via gradeProfile / pickHomeSuggestion
 *      and is persisted to the user doc so a reinstall keeps it.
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

const FONDAMENTAL = [
  { code: '7e', label: '7e', ht: '7yèm' },
  { code: '8e', label: '8e', ht: '8yèm' },
  { code: '9e', label: '9e', ht: '9yèm' },
] as const;

/** The Bac séries (PREFAC is not a série). */
const BAC_TRACKS = TRACKS.filter((tr) => TRACK_LEVEL[tr.code] === 'baccalaureat');
const SERIE_ART: Record<string, ArtSlotKey> = {
  SVT: 'bienvenue.serieSVT', SMP: 'bienvenue.serieSMP', SES: 'bienvenue.serieSES',
  LET: 'bienvenue.serieLET', ARTS: 'bienvenue.serieARTS',
};

/** How long a tapped answer shows its check before the next question slides in. */
export const CONFIRM_MS = 200;

export type WelcomeStep = 'bienvenue' | 'langue' | 'classe' | 'serie' | 'resume';

/** The questions, in order, for this student and this class (pure; tested). */
export function welcomeSteps(isFirstRun: boolean, grade: string | null): WelcomeStep[] {
  const steps: WelcomeStep[] = isFirstRun ? ['bienvenue', 'langue', 'classe'] : ['classe'];
  if (grade === 'NS4') steps.push('serie');
  if (isFirstRun) steps.push('resume');
  return steps;
}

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

function gradeLabel(code: string | null, isCreole: boolean): string | null {
  if (!code) return null;
  const ns = NS_TILES.find((g) => g.code === code);
  if (ns) return ns.label;
  const f = FONDAMENTAL.find((g) => g.code === code);
  if (f) return isCreole ? f.ht : f.label;
  if (code === 'POSTBAC') return isCreole ? 'Apre Bak' : 'Après le Bac';
  return code;
}

export default function WelcomeGradeModal() {
  const language = useStore((s) => s.language);
  const user = useStore((s) => s.user);
  const grade = useStore((s) => s.grade);
  const track = useStore((s) => s.track);
  const quizAttempts = useStore((s) => s.quizAttempts);
  const enrolledCourses = useStore((s) => s.enrolledCourses);
  const setGrade = useStore((s) => s.setGrade);
  const setTrack = useStore((s) => s.setTrack);
  const setGradeChosen = useStore((s) => s.setGradeChosen);
  const setLanguage = useStore((s) => s.setLanguage);
  const setShowAuthModal = useStore((s) => s.setShowAuthModal);
  const { colors, fonts, typeScale } = useTheme();
  const reduce = useReduceMotion();
  // Insets come from the app-root provider (context crosses the Modal portal).
  // A native <SafeAreaView> INSIDE this statusBarTranslucent Modal measured 0
  // on device, so the header drew under the status bar (build 63).
  const insets = useSafeAreaInsets();
  const { height: screenH } = useWindowDimensions();
  // The photo ends just above the title, so measure what sits below it.
  const [blockH, setBlockH] = useState(0);
  const [footH, setFootH] = useState(0);
  const onBlock = (e: LayoutChangeEvent) => setBlockH(e.nativeEvent.layout.height);
  const surface = useOnboardingSurface();
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  useEffect(() => { startOnboardingRuntime(); }, []);

  // Brand-new student — nothing attempted yet. Returning users changing their
  // grade from Profile skip straight past the hero and the language.
  const isFirstRun =
    Object.values(quizAttempts as Record<string, any[]>).flat().length === 0 &&
    enrolledCourses.length === 0;

  const visible = surface === 'welcome' || surface === 'mission';
  const showMission = surface === 'mission';

  // Pending answers. Seeded with the stored values each time the page opens,
  // so a student reopening it from Profile sees their own class selected.
  const [picked, setPicked] = useState<string | null>(grade);
  const [seriePicked, setSeriePicked] = useState<string | null>(track);
  const [langPicked, setLangPicked] = useState<'fr' | 'ht' | null>(
    isFirstRun ? deviceLanguage() : (language === 'fr' ? 'fr' : 'ht'),
  );
  const [stepIdx, setStepIdx] = useState(0);
  const [dir, setDir] = useState<1 | -1>(1);
  const advancing = useRef<ReturnType<typeof setTimeout> | null>(null);

  const steps = useMemo(() => welcomeSteps(isFirstRun, picked), [isFirstRun, picked]);
  const step: WelcomeStep = steps[Math.min(stepIdx, steps.length - 1)];

  useEffect(() => () => { if (advancing.current) clearTimeout(advancing.current); }, []);

  useEffect(() => {
    if (surface !== 'welcome') return;
    markWelcomeShownThisSession();
    setPicked(grade);
    setSeriePicked(BAC_TRACKS.some((x) => x.code === track) ? track : null);
    setStepIdx(0);
    setDir(1);
    if (!isFirstRun) { setLangPicked(language === 'fr' ? 'fr' : 'ht'); return; }
    const device = deviceLanguage();
    setLangPicked(device);
    if (device && device !== language) setLanguage(device);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [surface]);

  const goTo = (idx: number, d: 1 | -1) => {
    if (advancing.current) { clearTimeout(advancing.current); advancing.current = null; }
    setDir(d);
    setStepIdx(idx);
  };
  const next = () => goTo(stepIdx + 1, 1);
  const back = () => (stepIdx === 0 ? skip() : goTo(stepIdx - 1, -1));

  /** Show the tapped answer's check, then move on (or commit, on the last question). */
  const confirmThen = (after: () => void) => {
    if (advancing.current) clearTimeout(advancing.current);
    advancing.current = setTimeout(() => { advancing.current = null; after(); }, CONFIRM_MS);
  };

  const chooseLanguage = (nextLang: 'fr' | 'ht') => {
    select();
    setLangPicked(nextLang);
    if (nextLang !== language) {
      setLanguage(nextLang);
      // Scheduled reminders carry copy in the old language — refresh them.
      areNotificationsEnabled()
        .then((on) => { if (on) return scheduleEngagementReminders(); })
        .catch(() => {});
    }
    confirmThen(next);
  };

  const finish = (code: string | null, serie: string | null) => {
    tapLight();
    if (code) {
      setGrade(code);
      // Fire-and-forget — grade selection never waits on the network. Guests
      // have no uid; their grade is backfilled at sign-in (see App.tsx AuthGate).
      if (user?.uid) updateUserGrade(user.uid, code);
    }
    // The série: same writers as Profil's saveTrack (store + users.track).
    if (code === 'NS4' && serie && serie !== track) {
      setTrack(serie);
      if (user?.uid) updateUser(user.uid, { track: serie }).catch(() => {});
    }
    completeWelcomeStep(isFirstRun);
    setGradeChosen(true);
  };

  // Skip keeps any existing grade untouched (a returning user reopening the
  // picker from Profile and tapping "Passer" must not lose their class).
  function skip() {
    if (advancing.current) { clearTimeout(advancing.current); advancing.current = null; }
    completeWelcomeStep(isFirstRun);
    setGradeChosen(true);
  }

  const isLast = (s: WelcomeStep, forGrade: string | null) => {
    const list = welcomeSteps(isFirstRun, forGrade);
    return list.indexOf(s) === list.length - 1;
  };

  const pickGrade = (code: string) => {
    select();
    setPicked(code);
    confirmThen(() => {
      if (isLast('classe', code)) finish(code, seriePicked);
      else goTo(stepIdx + 1, 1);
    });
  };

  const pickSerie = (code: string) => {
    select();
    setSeriePicked(code);
    confirmThen(() => {
      if (isLast('serie', picked)) finish(picked, code);
      else next();
    });
  };

  const startMission = () => {
    tapLight();
    setMissionStatus('done');
    navigateToTab('Trivia', { daily: true });
  };

  const letsGo = () => {
    finish(picked, seriePicked);
    navigateToTab('Dashboard');
  };

  const onPasser = () => {
    if (step === 'classe') { skip(); return; }
    if (step === 'serie' && isLast('serie', picked)) { finish(picked, null); return; }
    next();
  };

  // ── pieces ────────────────────────────────────────────────────────────────

  const questions = steps.filter((s) => s !== 'bienvenue');
  const progress = step === 'bienvenue' ? 0 : (questions.indexOf(step) + 1) / questions.length;
  const optional = step === 'langue' || step === 'classe' || step === 'serie';

  /**
   * One question: the photo holds the top, the words sit where it fades out and
   * the answers at the bottom, under the thumb (Ted, 2026-12-30: "selection
   * are too high up").
   */
  const bottomBlock = (children: React.ReactNode) => (
    <View key={step} style={{ flexGrow: 1, justifyContent: 'flex-end' }}>
      <View onLayout={onBlock}>{children}</View>
    </View>
  );
  const question = (text: string, answers: React.ReactNode) => bottomBlock(
    <>
      <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} style={[typeScale.pageTitle, { color: colors.ink, marginBottom: 20 }]}>
        {text}
      </Text>
      {answers}
    </>,
  );
  const groupLabel = (text: string) => (
    <Text maxFontSizeMultiplier={1.3} style={[typeScale.meta, { color: colors.muted, marginTop: 20, marginBottom: 8 }]}>{text}</Text>
  );

  const renderStep = () => {
    switch (step) {
      case 'bienvenue':
        return bottomBlock(
          <View style={{ alignItems: 'center' }}>
            <Image source={require('../../assets/logo.png')} accessible={false} style={{ width: 64, height: 64, tintColor: '#FFFFFF', marginBottom: 12 }} />
            <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} style={[typeScale.pageTitle, { color: '#FFFFFF', textAlign: 'center' }]}>
              {t('Bienvenue sur\nEdLight Academy', 'Byenvini sou\nEdLight Academy')}
            </Text>
            <Text maxFontSizeMultiplier={1.4} style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: 'rgba(255,255,255,0.72)', marginTop: 10, textAlign: 'center' }}>
              {t('Cours et annales du Bac, en kreyòl ou en français.', 'Kou ak egzamen Bak, an kreyòl oswa an franse.')}
            </Text>
          </View>,
        );
      case 'langue':
        return question(t('Choisis ta langue', 'Chwazi lang ou'), (
            <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
              <Rise index={0}><OptionCard selected={langPicked === 'ht'} onPress={() => chooseLanguage('ht')} label="Kreyòl" art={artFor('bienvenue.kreyol')} a11y="Kreyòl ayisyen" height={64} /></Rise>
              <Rise index={1}><OptionCard selected={langPicked === 'fr'} onPress={() => chooseLanguage('fr')} label="Français" art={artFor('bienvenue.francais')} a11y="Français" height={64} /></Rise>
            </View>
        ));
      case 'classe':
        return question(t('En quelle classe es-tu ?', 'Nan ki klas ou ye ?'), (
            <View accessibilityRole="radiogroup">
              <Rise index={0}>
              {groupLabel(t('Nouveau secondaire', 'Nouvo segondè'))}
              <View style={styles.grid}>
                {[NS_TILES.slice(0, 2), NS_TILES.slice(2)].map((row, i) => (
                  <View key={i} style={styles.row}>
                    {row.map((g) => (
                      <OptionCard key={g.code} center height={56} selected={picked === g.code} onPress={() => pickGrade(g.code)} label={g.label} a11y={`${g.label}, ${t('Nouveau secondaire', 'Nouvo segondè')}`} />
                    ))}
                  </View>
                ))}
              </View>
              </Rise>
              <Rise index={1}>
              {groupLabel(t('Fondamental', 'Fondamantal'))}
              <View style={styles.row}>
                {FONDAMENTAL.map((g) => (
                  <OptionCard
                    key={g.code}
                    center
                    height={56}
                    selected={picked === g.code}
                    onPress={() => pickGrade(g.code)}
                    label={isCreole ? g.ht : g.label}
                    a11y={`${t(`${g.label} année`, `${g.ht} ane`)}, ${t('Fondamental', 'Fondamantal')}`}
                  />
                ))}
              </View>
              </Rise>
              <Rise index={2}>
              {groupLabel(t('Après le Bac', 'Apre Bak'))}
              <OptionCard
                height={56}
                selected={picked === 'POSTBAC'}
                onPress={() => pickGrade('POSTBAC')}
                label={t('Préfac et concours', 'Prefak ak konkou')}
                a11y={t('Après le Bac, préfac et concours', 'Apre Bak, prefak ak konkou')}
              />
              </Rise>
            </View>
        ));
      case 'serie':
        return question(t('Ta série', 'Seri ou'), (
            <View accessibilityRole="radiogroup" style={{ gap: 10 }}>
              {BAC_TRACKS.map((x, i) => (
                <Rise key={x.code} index={i}>
                <OptionCard
                  selected={seriePicked === x.code}
                  onPress={() => pickSerie(x.code)}
                  label={x.shortLabel}
                  meta={x.code === 'LET' ? t('Lettres et langues', 'Lèt ak lang') : x.code === 'ARTS' ? t('Art et musique', 'Atizay ak mizik') : x.label}
                  art={artFor(SERIE_ART[x.code] ?? 'bienvenue.serieSVT')}
                  a11y={`${x.shortLabel}, ${x.label}`}
                />
                </Rise>
              ))}
            </View>
        ));
      case 'resume': {
        const g = gradeLabel(picked, isCreole);
        const s = picked === 'NS4' && seriePicked ? (BAC_TRACKS.find((x) => x.code === seriePicked)?.shortLabel ?? seriePicked) : null;
        const goal = picked === 'NS4' ? t('Objectif Bac', 'Objektif Bak')
          : picked === 'POSTBAC' ? t('Objectif préfac', 'Objektif prefak')
            : t('Objectif progresser', 'Objektif pwogrese');
        return bottomBlock(
          <>
            <Text accessibilityRole="header" maxFontSizeMultiplier={1.3} style={[typeScale.pageTitle, { color: colors.ink }]}>
              {t('Tout est prêt', 'Tout bagay pare')}
            </Text>
            <View testID="welcome-summary" style={{ marginTop: 16, borderRadius: CORNER, backgroundColor: colors.surface, paddingHorizontal: 16, paddingVertical: 14 }}>
              <Text maxFontSizeMultiplier={1.3} style={{ fontFamily: fonts.medium, fontSize: 17, lineHeight: 22, color: colors.ink }}>
                {[g, s].filter(Boolean).join(' / ') || t('Classe à choisir', 'Klas pou chwazi')}
              </Text>
              <Text maxFontSizeMultiplier={1.3} style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.muted, marginTop: 4 }}>
                {[goal, isCreole ? 'Kreyòl' : 'Français'].join(' / ')}
              </Text>
            </View>
          </>,
        );
      }
      default:
        return null;
    }
  };

  let foot: React.ReactNode = null;
  if (step === 'bienvenue') {
    foot = (
      <>
        <PressableScale
          onPress={() => { tapLight(); next(); }}
          accessibilityRole="button"
          accessibilityLabel={t('Commencer', 'Kòmanse')}
          style={{ height: 56, borderRadius: CORNER, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}
        >
          <Text maxFontSizeMultiplier={1.3} style={{ fontFamily: fonts.heading, fontSize: 17, color: WELCOME_NAVY }}>{t('Commencer', 'Kòmanse')}</Text>
        </PressableScale>
        {!user ? (
          <PressableScale
            onPress={() => setShowAuthModal(true)}
            haptic={false}
            accessibilityRole="button"
            accessibilityLabel={t('J’ai déjà un compte', 'Mwen gen yon kont deja')}
            style={{ minHeight: touch.min, marginTop: 4, alignItems: 'center', justifyContent: 'center' }}
          >
            <Text maxFontSizeMultiplier={1.3} style={{ fontFamily: fonts.medium, fontSize: 15, color: '#FFFFFF' }}>{t('J’ai déjà un compte', 'Mwen gen yon kont deja')}</Text>
          </PressableScale>
        ) : null}
      </>
    );
  } else if (step === 'resume') {
    foot = <Button size="lg" fullWidth label={t('C’est parti', 'Ann ale')} onPress={letsGo} />;
  }

  // Never higher than the header, never taller than the photo.
  const head = insets.top + 52;
  const below = insets.bottom + (foot ? footH : 0) + styles.scroll.paddingBottom;
  const photoEnd = Math.round(blockH
    ? Math.max(head + 16, Math.min(screenH * PHOTO_MAX, screenH - below - blockH - 8))
    : screenH * 0.5);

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
        onRequestClose={showMission ? () => setMissionStatus('done') : back}
      >
        {!showMission ? (
        <View style={{ flex: 1, backgroundColor: step === 'bienvenue' ? WELCOME_NAVY : colors.bg, paddingTop: insets.top, paddingBottom: insets.bottom }}>
          {visible ? <StatusBar style="light" /> : null}
          <WelcomePhoto scene={step} end={photoEnd} head={head} measured={blockH > 0} />
          <View style={styles.header}>
            <View style={{ width: touch.min }}>
              {step !== 'bienvenue' ? (
                <PressableScale
                  onPress={back}
                  haptic={false}
                  accessibilityRole="button"
                  accessibilityLabel={stepIdx === 0 ? t('Fermer', 'Fèmen') : t('Retour', 'Retounen')}
                  style={styles.iconBtn}
                >
                  <Icon as={ChevronLeft} size="lg" color="#FFFFFF" />
                </PressableScale>
              ) : null}
            </View>
            <View style={{ flex: 1, paddingHorizontal: 12 }}>
              {step !== 'bienvenue' ? <StepProgress value={progress} onPhoto /> : null}
            </View>
            <View style={{ minWidth: touch.min, alignItems: 'flex-end' }}>
              {optional ? (
                <PressableScale
                  onPress={onPasser}
                  haptic={false}
                  accessibilityRole="button"
                  accessibilityLabel={t('Passer', 'Sote')}
                  style={{ minHeight: touch.min, paddingHorizontal: 8, alignItems: 'center', justifyContent: 'center' }}
                >
                  <Text maxFontSizeMultiplier={1.3} style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: '#FFFFFF' }}>{t('Passer', 'Sote')}</Text>
                </PressableScale>
              ) : null}
            </View>
          </View>

          <ScrollView
            contentContainerStyle={styles.scroll}
            showsVerticalScrollIndicator={false}
          >
            <StepView stepKey={step} dir={dir} style={{ width: '100%', maxWidth: 480, alignSelf: 'center' }}>
              {renderStep()}
            </StepView>
          </ScrollView>

          {foot ? (
            <View style={styles.footer} onLayout={(e) => setFootH(e.nativeEvent.layout.height)}>
              <View style={{ width: '100%', maxWidth: 480, alignSelf: 'center' }}>{foot}</View>
            </View>
          ) : null}
        </View>
        ) : (
        <View style={styles.overlay}>
          {/* Dialog spec (r8): flat, left-aligned; title 22, one short value
              line, one action row (text left, primary right half). */}
          <View style={[styles.card, { backgroundColor: colors.bg }]} accessibilityViewIsModal>
            <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.35, color: colors.ink }}>
              {t('Ton premier quiz t’attend', 'Premye quiz ou ap tann ou')}
            </Text>
            <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.muted, marginTop: 4 }}>
              {t('2 min / +50 XP', '2 min / +50 XP')}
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
    flexDirection: 'row', alignItems: 'center',
    paddingHorizontal: 8, minHeight: 52,
  },
  iconBtn: { minHeight: touch.min, minWidth: touch.min, alignItems: 'center', justifyContent: 'center' },
  scroll: { flexGrow: 1, paddingTop: 16, paddingHorizontal: 20, paddingBottom: 20 },
  grid: { gap: 10 },
  row: { flexDirection: 'row', gap: 10 },
  footer: { paddingHorizontal: 20, paddingTop: 12, paddingBottom: 8 },
  // Opaque scrim (a solid colour at fixed alpha, no blur): the app behind stays
  // legible as context while the sheet is the one thing in focus.
  overlay: { flex: 1, backgroundColor: 'rgba(15,23,42,0.55)', alignItems: 'center', justifyContent: 'center', padding: 20 },
  card: { width: '100%', maxWidth: 420, padding: 20, borderRadius: CORNER },
  actions: { flexDirection: 'row', alignItems: 'center', gap: 12, marginTop: 20 },
});
