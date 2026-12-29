import { profileLevel } from '../levelValue';

const at = new Date(2026, 11, 28, 10).getTime();
const summary = { estimate20: 11, weighted: true, at };

describe('"Mon niveau" (R20: one unit, % whenever readiness exists)', () => {
  it('result day with readiness: the readiness %, not the /20 estimate', () => {
    const v = profileLevel({ summary, readiness: { hasData: true, overall: 51 }, now: at + 3600e3 });
    expect(v).toEqual({ source: 'readiness', value: '≈ 51\u202F%', spoken: 'environ 51 pour cent' });
  });
  it('result day without readiness: the estimate, undated', () => {
    const v = profileLevel({ summary, readiness: { hasData: false, overall: 0 }, now: at + 3600e3 });
    expect(v).toEqual({ source: 'diagnostic', value: '≈ 11/20', spoken: 'environ 11 sur 20' });
  });
  it('after result day: the readiness %, the same number as Examens', () => {
    const v = profileLevel({ summary, readiness: { hasData: true, overall: 51.4 }, now: at + 2 * 86400e3 });
    expect(v?.source).toBe('readiness');
    expect(v?.value).toBe('≈ 51\u202F%');
  });
  it('after result day without readiness: the estimate, dated', () => {
    const v = profileLevel({ summary, readiness: { hasData: false, overall: 0 }, now: at + 2 * 86400e3 });
    expect(v?.value).toBe('≈ 11/20 / 28 déc.');
    expect(profileLevel({ summary, readiness: null, ht: true, now: at + 2 * 86400e3 })?.value).toBe('≈ 11/20 / 28 des.');
  });
  it('no diagnostic: readiness alone, else nothing', () => {
    expect(profileLevel({ summary: null, readiness: { hasData: true, overall: 40 } })?.value).toBe('≈ 40\u202F%');
    expect(profileLevel({ summary: null, readiness: { hasData: false, overall: 0 } })).toBeNull();
  });
  it('Mon Bac in estimate mode: its /20 everywhere, over the readiness %', () => {
    const standing = { mode: 'estimate', estimate20: 12 };
    const v = profileLevel({ summary, readiness: { hasData: true, overall: 59 }, standing, now: at + 2 * 86400e3 });
    expect(v).toEqual({ source: 'estimate', estimate20: 12, value: '≈ 12/20', spoken: 'environ 12 sur 20' });
    expect(profileLevel({ summary: null, readiness: null, standing, ht: true })?.spoken).toBe('anviwon 12 sou 20');
  });
  it('Mon Bac in readiness mode: the % as before', () => {
    const v = profileLevel({ summary, readiness: { hasData: true, overall: 59 }, standing: { mode: 'readiness' } });
    expect(v?.source).toBe('readiness');
    expect(v?.value).toBe('≈ 59\u202F%');
  });
});
