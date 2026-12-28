import { buildPlanReminders, reviewDueByDay, clampHour, planReminderId } from '../planReminders';
import { generateCalendar } from '../studyCalendar';

const SUBJ = ['Physique', 'Mathématiques', 'Chimie'];
const items = generateCalendar({ today: '2026-12-28', examDate: '2027-06-28', subjects: SUBJ, readySubjects: ['Chimie'] });
const base = {
  hour: 18, items, isDone: () => false, subjectName: (s: string) => s,
  examKind: 'bac' as const, examDate: '2027-06-28', ht: false,
};
const at = (iso: string, h: number) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d, h); };

describe('buildPlanReminders', () => {
  it('one specific reminder a day at the chosen hour, 14 days ahead, none on rest days', () => {
    const r = buildPlanReminders({ ...base, now: at('2026-12-28', 9) });
    const today = r.filter((x) => x.data.type === 'plan-today');
    expect(today[0]).toMatchObject({ id: 'plan:today:2026-12-28', title: 'Entraînement du jour', body: '10 questions de Physique · 15 min' });
    expect(today[0].at).toEqual(at('2026-12-28', 18));
    // 14 days = 2 Sundays off; the first Saturday is Chimie's mock (ready).
    expect(today).toHaveLength(12);
    expect(today.some((x) => x.data.date === '2027-01-03')).toBe(false);
    expect(r.find((x) => x.id === 'plan:today:2027-01-02')).toMatchObject({ title: 'Examen blanc aujourd’hui', body: 'Chimie · 2 h' });
    for (const x of r) expect(`${x.title}${x.body}`).not.toMatch(/\p{Extended_Pictographic}|—/u);
  });

  it('skips today once its item is done, or once the hour has passed', () => {
    const done = buildPlanReminders({ ...base, now: at('2026-12-28', 9), isDone: (d) => d === '2026-12-28' });
    expect(done.some((x) => x.data.date === '2026-12-28' && x.data.type === 'plan-today')).toBe(false);
    const late = buildPlanReminders({ ...base, now: at('2026-12-28', 19) });
    expect(late[0].data.date).not.toBe('2026-12-28');
  });

  it('mock-day alert the evening before, and the J-100 / J-30 / J-7 milestones', () => {
    const r = buildPlanReminders({ ...base, now: at('2026-12-28', 9), readiness: 58 });
    expect(r.find((x) => x.id === planReminderId('plan-mock', '2027-01-02'))).toMatchObject({ title: 'Demain : examen blanc', body: 'Chimie · 2 h', at: at('2027-01-01', 20) });
    const ms = r.filter((x) => x.data.type === 'plan-milestone');
    expect(ms.map((x) => x.title)).toEqual(['Bac dans 100 jours', 'Bac dans 30 jours', 'Bac dans 7 jours']);
    expect(ms[0]).toMatchObject({ body: 'Prêt à 58 % · objectif 80', at: at('2027-03-20', 9) });
  });

  it('due reviews ride on the plan reminder, or alert alone on a rest day', () => {
    const r = buildPlanReminders({ ...base, now: at('2026-12-28', 9), reviewsByDay: { '2026-12-28': 3, '2027-01-03': 1 } });
    expect(r.find((x) => x.id === 'plan:today:2026-12-28')!.body).toBe('10 questions de Physique · 15 min · 3 erreurs à revoir');
    expect(r.find((x) => x.id === 'plan:review:2027-01-03')).toMatchObject({ title: 'Erreurs à revoir', body: '1 question · 5 min' });
  });

  it('Kreyòl copy, and hours kept out of the night', () => {
    const r = buildPlanReminders({ ...base, ht: true, hour: 23, now: at('2026-12-28', 9) });
    expect(r[0]).toMatchObject({ title: 'Antrènman jodi a', body: '10 kesyon Physique · 15 min' });
    expect(r[0].at.getHours()).toBe(21);
    expect(clampHour(5)).toBe(7);
  });
});

describe('reviewDueByDay', () => {
  it('overdue counts today; spaced returns land on their day', () => {
    const now = at('2026-12-28', 9);
    const map: any = {
      a: { missedAt: now.getTime() - 3_600_000 }, // missed: due now
      b: { missedAt: now.getTime() - 5 * 86_400_000, correctAt: now.getTime(), step: 1 }, // back tomorrow
      c: { missedAt: 1, correctAt: 2 }, // resolved
    };
    const out = reviewDueByDay(map, now);
    expect(out['2026-12-28']).toBe(1);
    expect(out['2026-12-29']).toBe(1);
    expect(Object.values(out).reduce((n, v) => n + v, 0)).toBe(2);
  });
});
