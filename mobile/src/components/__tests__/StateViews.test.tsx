/**
 * Shared state components: the roles, labels and actions screen readers and
 * students rely on. Snapshot-free on purpose — these assert behaviour.
 */
import React from 'react';
import { AccessibilityInfo } from 'react-native';
import useStore from '../../contexts/store';
import { LoadingState, ListSkeleton, ErrorState, EmptyState, InlineError, SkeletonRows, SkeletonGrid, OfflineBar } from '../StateViews';
import { pulsePlan, Skeleton } from '../states/Skeleton';
import { SafeAreaProvider } from 'react-native-safe-area-context';
const METRICS = { frame: { x: 0, y: 0, width: 390, height: 844 }, insets: { top: 47, left: 0, right: 0, bottom: 34 } };
import { errorCopy } from '../states/ErrorState';
import { offlineBarIcon } from '../states/OfflineBar';
import { __resetReduceMotionForTests } from '../../utils/motion';

jest.mock('@react-native-community/netinfo', () => {
  let state = { isConnected: true, isInternetReachable: true };
  return {
    __setState: (s: any) => { state = s; },
    fetch: jest.fn(() => Promise.resolve(state)),
    addEventListener: jest.fn(() => () => {}),
  };
});
const NetInfo = require('@react-native-community/netinfo');

interface TestNode { type: any; props: Record<string, any>; findAll(p: (n: TestNode) => boolean): TestNode[] }
const renderer: { create(e: React.ReactElement): { root: TestNode; unmount(): void } } = require('react-test-renderer');
const { act }: { act(cb: () => unknown): any } = require('react-test-renderer');

const mounted: { unmount(): void }[] = [];
async function render(el: React.ReactElement) {
  let tree: any;
  await act(async () => { tree = renderer.create(el); });
  mounted.push(tree);
  return tree.root as TestNode;
}
afterEach(() => {
  act(() => { while (mounted.length) mounted.pop()!.unmount(); });
  jest.restoreAllMocks();
});
const byRole = (root: TestNode, role: string) =>
  root.findAll((n) => n.props?.accessibilityRole === role && typeof n.type !== 'string');
const texts = (root: TestNode) =>
  root.findAll((n) => typeof n.props?.children === 'string').map((n) => n.props.children as string);

beforeEach(() => {
  useStore.setState({ language: 'fr', theme: 'light' } as any);
  NetInfo.__setState({ isConnected: true, isInternetReachable: true });
  __resetReduceMotionForTests();
});

describe('LoadingState / ListSkeleton', () => {
  it('announces one busy progressbar with a localized label', async () => {
    const root = await render(<LoadingState />);
    const bar = byRole(root, 'progressbar')[0];
    expect(bar.props.accessibilityLabel).toBe('Chargement…');
    expect(bar.props.accessibilityState).toEqual({ busy: true });
  });

  it('ListSkeleton carries the custom label and hides its blocks', async () => {
    useStore.setState({ language: 'ht' } as any);
    const root = await render(<ListSkeleton rows={2} label="Ap chèche…" />);
    const bar = byRole(root, 'progressbar')[0];
    expect(bar.props.accessibilityLabel).toBe('Ap chèche…');
    const hidden = root.findAll((n) => n.props?.importantForAccessibility === 'no-hide-descendants' && typeof n.type === 'string');
    expect(hidden.length).toBeGreaterThan(0);
  });
});

describe('ErrorState', () => {
  it('is an alert with a labelled Retry and a way back', async () => {
    const retry = jest.fn();
    const back = jest.fn();
    const root = await render(
      <ErrorState title="Cours indisponible" onRetry={retry} secondaryLabel="Retour" onSecondary={back} />,
    );
    const alert = byRole(root, 'alert')[0];
    expect(alert.props.accessibilityLabel).toContain('Cours indisponible');
    const buttons = byRole(root, 'button');
    const retryBtn = buttons.find((b) => b.props.accessibilityLabel === 'Réessayer')!;
    const backBtn = buttons.find((b) => b.props.accessibilityLabel === 'Retour')!;
    expect(retryBtn).toBeTruthy();
    expect(backBtn).toBeTruthy();
    act(() => { retryBtn.props.onPress(); });
    act(() => { backBtn.props.onPress(); });
    expect(retry).toHaveBeenCalledTimes(1);
    expect(back).toHaveBeenCalledTimes(1);
  });

  it('switches to the offline copy when NetInfo reports no connection', async () => {
    NetInfo.__setState({ isConnected: false, isInternetReachable: false });
    const root = await render(<ErrorState title="Cours indisponible" onRetry={() => {}} />);
    expect(texts(root)).toContain('Tu es hors ligne');
    expect(texts(root)).not.toContain('Cours indisponible');
  });

  it('honours screen-specific offline copy in Creole', async () => {
    useStore.setState({ language: 'ht' } as any);
    const root = await render(<ErrorState offline offlineTitle="Pa gen rezo" />);
    expect(texts(root)).toContain('Pa gen rezo');
  });
});

describe('EmptyState', () => {
  it('has a header and an actionable CTA button', async () => {
    const go = jest.fn();
    const root = await render(<EmptyState title="Aucun cours" ctaLabel="Voir les cours" onCta={go} />);
    expect(byRole(root, 'header').length).toBeGreaterThan(0);
    const cta = byRole(root, 'button').find((b) => b.props.accessibilityLabel === 'Voir les cours')!;
    act(() => { cta.props.onPress(); });
    expect(go).toHaveBeenCalled();
  });
});

describe('InlineError', () => {
  it('keeps the section small: an alert line plus Retry', async () => {
    const retry = jest.fn();
    const root = await render(<InlineError message="Le classement n’a pas pu être chargé." onRetry={retry} />);
    expect(byRole(root, 'alert')[0].props.accessibilityLabel).toBe('Le classement n’a pas pu être chargé.');
    const btn = byRole(root, 'button').find((b) => b.props.accessibilityLabel === 'Réessayer')!;
    act(() => { btn.props.onPress(); });
    expect(retry).toHaveBeenCalled();
  });
});

describe('Skeleton pulse', () => {
  it('pulses opacity 1 → 0.5 normally and holds still under Reduce Motion', () => {
    expect(pulsePlan(false)).toEqual({ from: 1, to: 0.5, halfPeriodMs: 900 });
    expect(pulsePlan(true)).toBeNull();
  });

  it('renders decorative blocks inside one announced group, no gradient sweep', async () => {
    jest.spyOn(AccessibilityInfo, 'isReduceMotionEnabled').mockResolvedValue(false);
    const root = await render(<SkeletonRows rows={3} value />);
    expect(byRole(root, 'progressbar')).toHaveLength(1);
    expect(root.findAll((n) => n.props?.testID === 'skeleton-block' && typeof n.type !== 'string').length).toBeGreaterThan(6);
    expect(root.findAll((n) => Array.isArray(n.props?.colors)).length).toBe(0);
  });

  it('the Cours grid skeleton draws one still per tile', async () => {
    const root = await render(<SkeletonGrid tiles={4} />);
    const stills = root.findAll((n) => n.type === Skeleton && n.props.aspectRatio === 16 / 9);
    expect(stills).toHaveLength(4);
  });
});

describe('errorCopy', () => {
  it('offline wins over the screen title', () => {
    expect(errorCopy({ offline: true, lang: 'fr', title: 'X' }).heading).toBe('Tu es hors ligne');
    expect(errorCopy({ offline: true, lang: 'ht' }).heading).toBe('Ou pa sou entènèt');
  });
  it('online: the title, one line, no default paragraph', () => {
    expect(errorCopy({ offline: false, lang: 'fr', title: 'Cours indisponible' })).toEqual({ heading: 'Cours indisponible', sub: null });
    expect(errorCopy({ offline: false, lang: 'ht' }).heading).toBe('Chajman an pa mache');
  });
});

describe('OfflineBar', () => {
  it('maps tones to glyphs', () => {
    expect(offlineBarIcon('offline')).toBe('offline');
    expect(offlineBarIcon('synced')).toBe('done');
    expect(offlineBarIcon('syncing')).toBe('sync');
    expect(offlineBarIcon('refreshing')).toBe('sync');
  });

  it('shows the shared copy and drops the trailing check character', async () => {
    const root = await render(<SafeAreaProvider initialMetrics={METRICS}><OfflineBar message={{ tone: 'synced', text: 'Tout est synchronisé ✓' }} /></SafeAreaProvider>);
    expect(texts(root)).toContain('Tout est synchronisé');
  });

  it('says "Hors ligne" when offline and renders nothing without a message', async () => {
    const on = await render(<SafeAreaProvider initialMetrics={METRICS}><OfflineBar message={{ tone: 'offline', text: 'Hors ligne' }} /></SafeAreaProvider>);
    expect(texts(on)).toContain('Hors ligne');
    const off = await render(<SafeAreaProvider initialMetrics={METRICS}><OfflineBar message={null} /></SafeAreaProvider>);
    expect(off.findAll((n) => n.props?.testID === 'offline-bar')).toHaveLength(0);
  });
});

describe('EmptyState inline', () => {
  it('takes a Lucide component and keeps to one line', async () => {
    const { Search } = require('lucide-react-native');
    const root = await render(<EmptyState inline Icon={Search} title="Aucun résultat" />);
    expect([...new Set(texts(root))]).toEqual(['Aucun résultat']);
  });
});
