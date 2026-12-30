/**
 * Bienvenue, one question per screen (Ted, 2026-12-29: "make the Bienvenue
 * more premium — one question after the other"). Pins the sequence (hero →
 * langue → classe → série for NS IV → résumé), the single-tap auto-advance,
 * the same writes as before (grade, gradeChosen, completeWelcomeStep,
 * language, + the série through users.track), and the option-card shape:
 * one-line 15pt labels that shrink instead of wrapping, 56pt+ targets.
 */
import React from 'react';
import { Text, StyleSheet } from 'react-native';

interface TestNode {
  props: Record<string, any>;
  findAll(predicate: (node: TestNode) => boolean): TestNode[];
  findAllByType(type: unknown): TestNode[];
}
const renderer: { create(el: React.ReactElement): { root: TestNode; unmount(): void } } = require('react-test-renderer');
const { act }: { act(cb: () => unknown): any } = require('react-test-renderer');

jest.mock('react-native-reanimated', () => require('react-native-reanimated/mock'));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 47, bottom: 34, left: 0, right: 0 }) }));
jest.mock('expo-haptics', () => ({
  impactAsync: jest.fn(() => Promise.resolve()),
  selectionAsync: jest.fn(() => Promise.resolve()),
  notificationAsync: jest.fn(() => Promise.resolve()),
  ImpactFeedbackStyle: { Light: 'light', Medium: 'medium', Heavy: 'heavy' },
  NotificationFeedbackType: { Success: 'success', Warning: 'warning', Error: 'error' },
}));
jest.mock('../../services/firebase', () => ({ updateUserGrade: jest.fn(), updateUser: jest.fn(() => Promise.resolve()) }));
jest.mock('../../navigation/AppNavigator', () => ({ navigateToTab: jest.fn() }));
jest.mock('../../services/notificationService', () => ({
  areNotificationsEnabled: () => Promise.resolve(false),
  scheduleEngagementReminders: () => Promise.resolve(),
}));
jest.mock('../../onboarding/onboardingState', () => ({
  startOnboardingRuntime: jest.fn(),
  useOnboardingSurface: () => 'welcome',
  completeWelcomeStep: jest.fn(),
  setMissionStatus: jest.fn(),
}));
jest.mock('../ui/NotificationPrePromptSheet', () => () => null);
jest.mock('../arena/art', () => ({ Avatar: () => null }));
jest.mock('../../hooks/useMyAvatar', () => ({ useMyAvatar: () => ({ avatar: null }) }));

const useStore = require('../../contexts/store').default;
const { default: WelcomeGradeModal, welcomeSteps, CONFIRM_MS } = require('../WelcomeGradeModal');
const { completeWelcomeStep } = require('../../onboarding/onboardingState');
const { navigateToTab } = require('../../navigation/AppNavigator');

const CLASS_TITLES_FR = ['NS I', 'NS II', 'NS III', 'NS IV', '7e', '8e', '9e', 'Préfac et concours'];
const CLASS_TITLES_HT = ['NS I', 'NS II', 'NS III', 'NS IV', '7yèm', '8yèm', '9yèm', 'Prefak ak konkou'];

beforeEach(() => { jest.useFakeTimers(); jest.clearAllMocks(); });
afterEach(() => { jest.useRealTimers(); });

function render(language: 'fr' | 'ht', grade: string | null = null, firstRun = false) {
  useStore.setState({
    language, grade, track: null, gradeChosen: false, user: null,
    quizAttempts: firstRun ? {} : { a: [{}] }, enrolledCourses: [],
  });
  let r: any;
  act(() => { r = renderer.create(<WelcomeGradeModal />); });
  return { root: r.root as TestNode, unmount: () => act(() => r.unmount()) };
}

const dedupe = (nodes: TestNode[]) =>
  // PressableScale renders an inner pressable with the same props; keep the outer one.
  nodes.filter((n, i, all) => all.findIndex((m) => m.props.accessibilityLabel === n.props.accessibilityLabel) === i);

const radios = (root: TestNode) =>
  dedupe(root.findAll((n) => n.props.accessibilityRole === 'radio' && typeof n.props.onPress === 'function'
    && n.props.accessibilityState && n.props.style !== undefined));

const pressable = (root: TestNode, label: string) =>
  root.findAll((n) => n.props.accessibilityLabel === label && typeof n.props.onPress === 'function')[0];

const titleOf = (tile: TestNode) => {
  const t = tile.findAllByType(Text)[0];
  return { text: [].concat(t.props.children).join(''), props: t.props };
};
const texts = (root: TestNode) => root.findAllByType(Text).map((n) => [].concat(n.props.children).join(''));

const tap = (node: TestNode) => { act(() => node.props.onPress()); act(() => { jest.advanceTimersByTime(CONFIRM_MS + 10); }); };

describe('welcomeSteps', () => {
  it('first run: hero, langue, classe, résumé; NS IV adds the série', () => {
    expect(welcomeSteps(true, null)).toEqual(['bienvenue', 'langue', 'classe', 'resume']);
    expect(welcomeSteps(true, 'NS4')).toEqual(['bienvenue', 'langue', 'classe', 'serie', 'resume']);
  });
  it('reopened from Profil: classe only (+ série)', () => {
    expect(welcomeSteps(false, 'NS2')).toEqual(['classe']);
    expect(welcomeSteps(false, 'NS4')).toEqual(['classe', 'serie']);
  });
});

describe.each([['fr', CLASS_TITLES_FR], ['ht', CLASS_TITLES_HT]] as const)('Ta classe (%s)', (language, classTitles) => {
  it('one question: the 8 classes, nothing else to choose on this screen', () => {
    const { root, unmount } = render(language);
    expect(radios(root).map((n) => titleOf(n).text)).toEqual(classTitles);
    unmount();
  });

  it('every option is a 56pt+ card with a one-line, shrink-to-fit 15pt label', () => {
    const { root, unmount } = render(language);
    for (const tile of radios(root)) {
      const style = StyleSheet.flatten(tile.props.style);
      expect(style.minHeight).toBeGreaterThanOrEqual(56);
      expect(style.borderRadius).toBe(10);
      const { props } = titleOf(tile);
      expect(props.numberOfLines).toBe(1);
      expect(props.adjustsFontSizeToFit).toBe(true);
      expect(props.maxFontSizeMultiplier).toBeLessThanOrEqual(1.3);
      expect(StyleSheet.flatten(props.style).fontSize).toBe(15);
    }
    // The group still reaches screen readers.
    expect(radios(root)[0].props.accessibilityLabel).toContain(language === 'ht' ? 'Nouvo segondè' : 'Nouveau secondaire');
    unmount();
  });

  it('the stored class is preselected; one tap commits it after the short confirm', () => {
    const { root, unmount } = render(language, 'NS1');
    const sel = () => radios(root).filter((n) => n.props.accessibilityState.selected).map((n) => titleOf(n).text);
    expect(sel()).toEqual(['NS I']);
    const ns2 = radios(root).find((n) => titleOf(n).text === 'NS II')!;
    act(() => ns2.props.onPress());
    expect(sel()).toEqual(['NS II']);
    expect(useStore.getState().gradeChosen).toBe(false);
    act(() => { jest.advanceTimersByTime(CONFIRM_MS + 10); });
    expect(useStore.getState().grade).toBe('NS2');
    expect(useStore.getState().gradeChosen).toBe(true);
    expect(completeWelcomeStep).toHaveBeenCalledWith(false);
    unmount();
  });

  it('NS IV asks the série next; the série is saved with the class', () => {
    const { root, unmount } = render(language, null);
    tap(radios(root).find((n) => titleOf(n).text === 'NS IV')!);
    expect(useStore.getState().gradeChosen).toBe(false);
    const series = radios(root).map((n) => titleOf(n).text);
    expect(series).toEqual(['SVT', 'SMP', 'SES', 'Lettres', 'Arts']);
    tap(radios(root).find((n) => titleOf(n).text === 'SES')!);
    expect(useStore.getState()).toMatchObject({ grade: 'NS4', track: 'SES', gradeChosen: true });
    unmount();
  });

  it('Passer on the class keeps the stored class', () => {
    const { root, unmount } = render(language, 'NS3');
    act(() => pressable(root, language === 'ht' ? 'Sote' : 'Passer').props.onPress());
    expect(useStore.getState()).toMatchObject({ grade: 'NS3', gradeChosen: true });
    unmount();
  });
});

describe('first run, step by step', () => {
  it('Bienvenue → langue → classe → série → résumé → C’est parti', () => {
    const { root, unmount } = render('fr', null, true);
    expect(texts(root)).toContain('Bienvenue sur\nEdLight Academy');
    expect(radios(root)).toHaveLength(0);
    expect(pressable(root, 'J’ai déjà un compte')).toBeTruthy();

    act(() => pressable(root, 'Commencer').props.onPress());
    expect(radios(root).map((n) => titleOf(n).text)).toEqual(['Kreyòl', 'Français']);

    tap(radios(root).find((n) => titleOf(n).text === 'Kreyòl')!);
    expect(useStore.getState().language).toBe('ht');
    expect(texts(root)).toContain('Nan ki klas ou ye ?');

    // Back returns to the language, forward again.
    act(() => pressable(root, 'Retounen').props.onPress());
    expect(radios(root).map((n) => titleOf(n).text)).toEqual(['Kreyòl', 'Français']);
    tap(radios(root).find((n) => titleOf(n).text === 'Kreyòl')!);

    tap(radios(root).find((n) => titleOf(n).text === 'NS IV')!);
    tap(radios(root).find((n) => titleOf(n).text === 'SES')!);
    expect(useStore.getState().gradeChosen).toBe(false);
    expect(texts(root)).toContain('NS IV / SES');
    expect(texts(root)).toContain('Objektif Bak / Kreyòl');

    act(() => pressable(root, 'Ann ale').props.onPress());
    expect(useStore.getState()).toMatchObject({ grade: 'NS4', track: 'SES', gradeChosen: true });
    expect(completeWelcomeStep).toHaveBeenCalledWith(true);
    expect(navigateToTab).toHaveBeenCalledWith('Dashboard');
    unmount();
  });

  it('J’ai déjà un compte opens the sign-in sheet', () => {
    const { root, unmount } = render('fr', null, true);
    act(() => pressable(root, 'J’ai déjà un compte').props.onPress());
    expect(useStore.getState().showAuthModal).toBe(true);
    useStore.setState({ showAuthModal: false });
    unmount();
  });
});
