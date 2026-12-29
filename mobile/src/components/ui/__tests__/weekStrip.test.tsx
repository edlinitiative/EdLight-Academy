/**
 * WeekStrip (P4-R4): ONE week row for Accueil and Examens. States differ by
 * shape and by their spoken word, never colour alone.
 */
import React from 'react';
import useStore from '../../../contexts/store';
import WeekStrip, { weekStripDays, weekHasPlan, weekDates, type WeekStripDay } from '../WeekStrip';

interface TestNode { type: any; props: Record<string, any>; children: any[]; findAll(p: (n: TestNode) => boolean): TestNode[] }
const renderer: { create(e: React.ReactElement): { root: TestNode; unmount(): void } } = require('react-test-renderer');
const { act }: { act(cb: () => unknown): any } = require('react-test-renderer');
function render(el: React.ReactElement) {
  let r: { root: TestNode; unmount(): void } | null = null;
  act(() => { r = renderer.create(el); });
  return r!;
}

// Wednesday 30 Dec 2026.
const NOW = new Date(2026, 11, 30);
const WEEK = weekDates(NOW); // Mon 28 → Sun 3

describe('weekDates', () => {
  it('is Monday → Sunday of the week holding now', () => {
    expect(WEEK[0]).toBe('2026-12-28');
    expect(WEEK[6]).toBe('2027-01-03');
    expect(WEEK).toContain('2026-12-30');
  });
});

describe('weekStripDays', () => {
  it('without a plan: active days done, today open, other days blank', () => {
    const d = weekStripDays({ now: NOW, active: ['2026-12-28'] });
    expect(d.map((x) => x.state)).toEqual(['done', 'off', 'today', 'off', 'off', 'off', 'off']);
  });
  it('today with activity is todayDone', () => {
    expect(weekStripDays({ now: NOW, active: ['2026-12-30'] })[2].state).toBe('todayDone');
  });
  it('keeps the plan states and lets real activity win', () => {
    const plan = WEEK.map((date, i) => ({ date, state: (['missed', 'missed', 'today', 'planned', 'planned', 'planned', 'rest'] as const)[i] }));
    const d = weekStripDays({ now: NOW, plan, active: ['2026-12-29'] });
    expect(d.map((x) => x.state)).toEqual(['missed', 'done', 'today', 'planned', 'planned', 'planned', 'rest']);
  });
  it('never calls a day before the plan began "missed"', () => {
    const plan = WEEK.map((date, i) => ({ date, state: (['missed', 'missed', 'today', 'planned', 'planned', 'planned', 'rest'] as const)[i] }));
    const d = weekStripDays({ now: NOW, plan, planStart: '2026-12-30' });
    expect(d.slice(0, 2).map((x) => x.state)).toEqual(['off', 'off']);
  });
});

describe('weekHasPlan (Examens hides the strip until a day is planned)', () => {
  it('is false for a blank week and true once something is planned', () => {
    expect(weekHasPlan(weekStripDays({ now: NOW }).map((d) => (d.state === 'today' ? { ...d, state: 'off' as const } : d)))).toBe(false);
    expect(weekHasPlan([{ date: WEEK[3], state: 'planned' }])).toBe(true);
    expect(weekHasPlan([{ date: WEEK[0], state: 'rest' }])).toBe(false);
  });
});

describe('WeekStrip rendering', () => {
  beforeAll(() => { act(() => { (useStore as any).setState({ language: 'fr' }); }); });
  const days: WeekStripDay[] = WEEK.map((date, i) => ({ date, state: (['done', 'missed', 'today', 'planned', 'planned', 'off', 'rest'] as const)[i] }));
  it('draws a distinct marker per state and speaks each day', () => {
    const r = render(<WeekStrip days={days} today={WEEK[2]} />);
    const ids = (id: string) => r.root.findAll((n) => n.props?.testID === id && typeof n.type === 'string').length;
    expect(ids('week-strip-done')).toBe(1);
    expect(ids('week-strip-missed')).toBe(1);
    expect(ids('week-strip-today')).toBe(1);
    expect(ids('week-strip-planned')).toBe(2);
    const labels = r.root.findAll((n) => typeof n.props?.accessibilityLabel === 'string' && /^\w+ \d+/.test(n.props.accessibilityLabel)).map((n) => n.props.accessibilityLabel);
    expect(labels).toEqual(expect.arrayContaining(['lundi 28, fait', 'mardi 29, pas fait', 'mercredi 30, aujourd’hui, séance à faire', 'jeudi 31, séance prévue', 'dimanche 3, repos']));
  });
  it('is a tablist when selectable and reports the tapped day', () => {
    const onSelect = jest.fn();
    const r = render(<WeekStrip days={days} today={WEEK[2]} selected={WEEK[2]} onSelect={onSelect} />);
    const tabs = r.root.findAll((n) => n.props?.accessibilityRole === 'tab' && typeof n.props?.onPress === 'function');
    expect(tabs.length).toBeGreaterThanOrEqual(7);
    const thu = tabs.find((n) => /^jeudi 31/.test(n.props.accessibilityLabel))!;
    act(() => { thu.props.onPress(); });
    expect(onSelect).toHaveBeenCalledWith(WEEK[3]);
  });
});
