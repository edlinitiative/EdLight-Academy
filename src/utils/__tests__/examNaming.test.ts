import { sessionRowName } from '../examNaming';

describe('sessionRowName', () => {
  it('leads a bac paper with its nickname and puts the session underneath', () => {
    const name = sessionRowName({ year: '2025', level: 'baccalaureat', nickname: 'Induction', _session: 'juillet' });
    expect(name.title).toBe('Induction');
    expect(name.subtitle).toMatch(/2025/);
  });

  it('leads a université paper with its school', () => {
    const name = sessionRowName({ year: '2005', level: 'universite', school: 'INAGHEI (UEH)' });
    expect(name.title).toBe('INAGHEI (UEH)');
  });

  it('uses the paper part of an imported "School — Session — Paper" title as subtitle', () => {
    const name = sessionRowName({
      year: '2005', level: 'universite', school: 'Faculté de Médecine et de Pharmacie (UEH)',
      exam_title: "Faculté de Médecine et de Pharmacie (UEH) — Concours d'admission 2005 — Biologie végétale",
    });
    expect(name.subtitle).toBe('Biologie végétale');
  });

  it('keeps the official-paper name when there is no school', () => {
    const name = sessionRowName({ year: '2019', level: 'baccalaureat' });
    expect(name.title).toBe('Épreuve officielle 2019');
  });
});
