jest.mock('../../../theme/theme', () => ({ useTheme: () => ({ colors: {}, isDark: false }), fonts: {} }));
jest.mock('../../bd', () => ({ metaLine: (...p: any[]) => p.filter((x) => x !== null && x !== undefined && x !== false && String(x).trim() !== '').join('  /  '), quietGrey: () => '#999' }));
jest.mock('lucide-react-native', () => ({}));
jest.mock('../../../utils/subjectIcon', () => ({ subjectIcon: () => null }));

import { minutesLabel, msLabel, paperTitle, withoutLabel, ptsLabel } from '../format';
import { paperMeta } from '../PaperRow';
import type { PaperView } from '../types';

// Meta parts keep their own spaces unbreakable; compare on plain spaces.
const plain = (x: string) => x.replace(/\u00A0/g, ' ');

const fr = (f: string) => f;
const ht = (_f: string, h: string) => h;

describe('Bac blanc format', () => {
  it('durations read 3 h / 2 h 41 / 45 min, and è in Kreyòl', () => {
    expect(minutesLabel(180, fr)).toBe('3 h');
    expect(minutesLabel(161, fr)).toBe('2 h 41');
    expect(minutesLabel(125, fr)).toBe('2 h 05');
    expect(minutesLabel(45, fr)).toBe('45 min');
    expect(minutesLabel(161, ht)).toBe('2 è 41');
    expect(minutesLabel(null, fr)).toBe('');
    expect(minutesLabel(0, fr)).toBe('');
  });

  it('time left rounds up and never says 0 while running', () => {
    expect(msLabel(72 * 60000 - 1000, fr, true)).toBe('1 h 12');
    expect(msLabel(10_000, fr, true)).toBe('1 min');
    expect(msLabel(161 * 60000 + 20_000, fr)).toBe('2 h 41');
  });

  it('titles, points and the sans line', () => {
    expect(paperTitle('Mathématiques', 2024)).toBe('Mathématiques 2024');
    expect(paperTitle('Français', null)).toBe('Français');
    expect(ptsLabel(100, ht)).toBe('100 pwen');
    expect(withoutLabel(['Français'], fr)).toBe('sans Français');
    expect(withoutLabel(['Français'], ht)).toBe('san Fransè');
    expect(withoutLabel([], fr)).toBe('');
  });
});

describe('paperMeta', () => {
  const base: PaperView = { subject: 'Chimie', examId: 'x', year: 2023, coef: 3, minutes: 180, points: 100, state: 'todo' };
  const now = 1_000_000_000_000;

  it('to do: coef / duration / points; untimed says sans chrono', () => {
    expect(plain(paperMeta(base, fr, now))).toBe('coef 3  /  3 h  /  100 pts');
    expect(plain(paperMeta({ ...base, minutes: null, points: null }, fr, now))).toBe('coef 3  /  sans chrono');
  });

  it('running: time left from the wall-clock deadline', () => {
    expect(plain(paperMeta({ ...base, state: 'running', deadlineMs: now + 72 * 60000 }, fr, now))).toBe('coef 3  /  reste 1 h 12');
    expect(plain(paperMeta({ ...base, state: 'running', deadlineMs: now + 72 * 60000 }, ht, now))).toBe('koef 3  /  rete 1 è 12');
  });

  it('handed in: time used, coverage only when partial, clock hand-in named', () => {
    expect(plain(paperMeta({ ...base, state: 'done', usedMs: 161 * 60000 }, fr, now))).toBe('coef 3  /  2 h 41 sur 3 h');
    expect(plain(paperMeta({ ...base, state: 'done', usedMs: 161 * 60000, coverage: { marked: 62, available: 100 } }, fr, now)))
      .toBe('coef 3  /  2 h 41 sur 3 h  /  corrigé 62 / 100 pts');
    expect(plain(paperMeta({ ...base, state: 'done', usedMs: 161 * 60000, coverage: { marked: 100, available: 100 } }, fr, now)))
      .toBe('coef 3  /  2 h 41 sur 3 h');
    expect(plain(paperMeta({ ...base, state: 'done', usedMs: 180 * 60000, autoHandIn: true }, fr, now))).toBe('coef 3  /  Remise à la fin du temps');
  });

  it('pending and the quiet states', () => {
    expect(plain(paperMeta({ ...base, state: 'pending' }, fr, now))).toBe('coef 3  /  correction en cours');
    expect(plain(paperMeta({ ...base, state: 'noPaper' }, fr, now))).toBe('coef 3');
  });
});
