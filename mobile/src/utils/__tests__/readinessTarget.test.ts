import { readinessTargetOf } from '../readinessTarget';
import { nothingAnswered } from '../sessionEmpty';
import { READINESS_TARGET } from '../examReadiness';

describe('readinessTargetOf', () => {
  it('turns the Note visée /20 into the Objectif %', () => {
    expect(readinessTargetOf(14)).toBe(70);
    expect(readinessTargetOf(10)).toBe(50);
    expect(readinessTargetOf(18)).toBe(90);
  });
  it('falls back to the default without a valid note', () => {
    expect(readinessTargetOf(null)).toBe(READINESS_TARGET);
    expect(readinessTargetOf(undefined)).toBe(READINESS_TARGET);
    expect(readinessTargetOf(4)).toBe(READINESS_TARGET);
    expect(readinessTargetOf(25)).toBe(READINESS_TARGET);
    expect(readinessTargetOf(Number.NaN)).toBe(READINESS_TARGET);
  });
});

describe('nothingAnswered', () => {
  it('is true only when every question is unanswered', () => {
    expect(nothingAnswered({ statuses: ['unanswered', 'unanswered'] })).toBe(true);
    expect(nothingAnswered({ statuses: ['', 'unanswered'] })).toBe(true);
    expect(nothingAnswered({ statuses: ['unanswered', 'incorrect'] })).toBe(false);
    expect(nothingAnswered({ statuses: ['correct'] })).toBe(false);
    expect(nothingAnswered({ statuses: ['ungraded'] })).toBe(false);
  });
  it('is false for an empty run', () => {
    expect(nothingAnswered({ statuses: [] })).toBe(false);
    expect(nothingAnswered(null)).toBe(false);
  });
});
