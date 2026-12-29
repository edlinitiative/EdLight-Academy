/**
 * P4-R4 guards (Arène + Examens): one radius, the Défi's deadline wording,
 * distinct mode tints, and Examens reading the ONE level / ONE today.
 */
import fs from 'fs';
import path from 'path';
import { dailyLeftLabel, untilMidnight } from '../dailyTime';

const SRC = path.resolve(__dirname, '../../..');
const read = (rel: string) => fs.readFileSync(path.join(SRC, rel), 'utf8');
const walk = (dir: string): string[] => fs.readdirSync(path.join(SRC, dir), { withFileTypes: true }).flatMap((e) => {
  const rel = path.join(dir, e.name);
  if (e.isDirectory()) return e.name === '__tests__' ? [] : walk(rel);
  return /\.tsx?$/.test(e.name) ? [rel] : [];
});

describe('ONE radius in the Arène sub-screens', () => {
  const files = [...walk('components/arena'), ...walk('screens/arena'), 'components/ExamBits.tsx'];
  it.each(files)('%s has no square corner (borderRadius 0)', (rel) => {
    expect(read(rel)).not.toMatch(/borderRadius:\s*0(?![.\d])/);
  });
  it('the Examens checkbox uses CORNER', () => {
    expect(read('components/ExamBits.tsx')).not.toMatch(/width: 20, height: 20, borderRadius: 4\b/);
  });
});

describe('Défi du jour time wording', () => {
  const fr = (a: string) => a;
  it('says the time left today, not a duration', () => {
    const left = untilMidnight(new Date(2026, 11, 29, 23, 39));
    expect(left).toBe('21 min');
    expect(dailyLeftLabel(false, left, fr)).toBe('encore 21 min');
    expect(dailyLeftLabel(true, '3 h 04', fr)).toBe('nouveau dans 3 h 04');
  });
  it('no stopwatch glyph in the Défi meta', () => {
    expect(read('components/arena/ArenaPlaySections.tsx')).not.toMatch(/as=\{Timer\}/);
  });
});

describe('Arène mode tiles and school row', () => {
  const src = read('components/arena/ArenaPlaySections.tsx');
  it('Duel and Quiz express have distinct tints', () => {
    const tone = (id: string) => src.match(new RegExp(`testID="${id}"[^>]*?tone="(\\w+)"`))?.[1];
    expect(tone('mode-duel')).toBeTruthy();
    expect(tone('mode-quick')).toBeTruthy();
    expect(tone('mode-duel')).not.toBe(tone('mode-quick'));
  });
  it('the school row reads the shared schoolStatus wording', () => {
    expect(src).toMatch(/schoolStatus\(groups, schoolName\)/);
    expect(src).toMatch(/schoolStatusText\(status, t\)/);
    expect(src).not.toMatch(/joueurs pour être classée/);
  });
});

describe('Examens: ONE level, ONE today, no Cette semaine', () => {
  const src = read('screens/ExamLandingScreen.tsx');
  it('reads the shared level and never offers a "Mesurer mon niveau" link on the Bac card', () => {
    expect(src).toMatch(/useMyLevel\(standing/);
    expect(src).toMatch(/const measuredLevel = !!myLevel/);
    // P4-R5: the focal card is ExamensKit's ExamFocalCard; neither it nor its call offers a link.
    const kit = read('components/monbac/ExamensKit.tsx');
    const focal = kit.slice(kit.indexOf('export function ExamFocalCard('), kit.indexOf('/* ── Prépare-toi carousel'));
    expect(focal.length).toBeGreaterThan(100);
    expect(focal).not.toMatch(/Mesurer mon niveau/);
    const call = src.slice(src.indexOf('<ExamFocalCard'), src.indexOf('/>', src.indexOf('<ExamFocalCard')));
    expect(call).not.toMatch(/Mesurer mon niveau/);
  });
  it('P4-R5b: the level ring reads the shared level; the objectif is written, not an unlabeled tick', () => {
    expect(src).toMatch(/big: String\(myLevel\.value\)/);
    expect(src).toMatch(/withTarget \? t\(`Objectif \$\{objectif\}`/);
    expect(read('components/monbac/ExamensKit.tsx')).not.toMatch(/<Line\b/);
  });
  it('P4-R5b: no filled chips; the countdown is said ONCE (the focal meta line), not in the compact header', () => {
    expect(src).not.toMatch(/countdownChip|FocalChip|chips=\{/);
    expect(src).toMatch(/dans \$\{standing\.daysLeft\} j/);
    const compact = src.slice(src.indexOf('testID="exam-compact-header"'), src.indexOf('</View>', src.indexOf('testID="exam-compact-header"')));
    expect(compact).not.toMatch(/daysLeft/);
  });
  it('P4-R5b: section titles are the shared SectionTitle', () => {
    expect(src).toMatch(/import SectionTitle from '\.\.\/components\/ui\/SectionTitle'/);
    expect(src).not.toMatch(/ExamSectionTitle/);
  });
  it('P4-R5: Prépare-toi is one carousel keeping every door', () => {
    expect(src).toMatch(/<PrepCarousel cards=\{prepCards\}/);
    for (const id of ['exam-row-quiz', 'exam-row-annales', 'exam-row-blanc', 'exam-row-plan', 'exam-row-revision', 'exam-row-frequent', 'exam-row-offline']) {
      expect(src).toContain(`testID: '${id}'`);
    }
  });
  it('P4-R5: Ta progression shows measured subjects only, hidden when none', () => {
    expect(src).toMatch(/measuredAll\.map\(/);
    expect(src).toMatch(/subjectCards\.length === 0 \?/);
  });
  it('the Bac card has one target (readiness)', () => {
    expect(src).toMatch(/onPress=\{!own \|\| exam\.missing\.includes\('grade'\) \? openSheet : openProgress\}/);
  });
  it("a plan reminder still starts the shared today task", () => {
    expect(src).toMatch(/useTodayTask\(cal/);
    expect(src).toMatch(/today\.start\(navigation, \{ inExamsStack: true \}\)/);
    expect(src).not.toMatch(/cal\.targetFor\(/);
  });
  it('owner (P4-R5b): no "Cette semaine" on Examens — no week strip, no today card; the plan stays a Prépare-toi card', () => {
    expect(src).not.toMatch(/Cette semaine|<WeekPlan|WeekStrip|weekHasPlan/);
    expect(fs.existsSync(path.join(SRC, 'components/monbac/WeekPlan.tsx'))).toBe(false);
    expect(src).toContain("testID: 'exam-row-plan'");
    expect(src).toMatch(/onPress: openPlan/);
  });
  it('the section after the Bac is "Après le Bac", plan meta from the saved plan', () => {
    expect(src).toMatch(/t\('Après le Bac', 'Apre Bak la'\)/);
    expect(src).toMatch(/!cal\.planStart/);
  });
});
