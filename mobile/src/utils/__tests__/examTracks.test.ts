import { paperInTrack, trackPaperCounts, ALL_TRACKS } from '../examTracks';

const svtSmp = { exam_id: 'a', tracks: ['SMP', 'SVT'] };
const ses = { exam_id: 'b', tracks: ['SES'] };
const common = { exam_id: 'c', tracks: ['ALL'] };
const bare = { exam_id: 'd' };

describe('paperInTrack', () => {
  it('keeps everything under Toutes', () => {
    for (const e of [svtSmp, ses, common, bare]) expect(paperInTrack(e, ALL_TRACKS)).toBe(true);
    expect(paperInTrack(ses, null)).toBe(true);
  });
  it('keeps a série’s own papers and the common ones, drops the others', () => {
    expect([svtSmp, ses, common, bare].filter((e) => paperInTrack(e, 'SVT')).map((e) => e.exam_id)).toEqual(['a', 'c', 'd']);
    expect([svtSmp, ses, common, bare].filter((e) => paperInTrack(e, 'SES')).map((e) => e.exam_id)).toEqual(['b', 'c', 'd']);
  });
  it('is case-insensitive and reads a string list too', () => {
    expect(paperInTrack({ tracks: 'smp, svt' }, 'SVT')).toBe(true);
    expect(paperInTrack({ tracks: ['let'] }, 'LET')).toBe(true);
  });
});

describe('trackPaperCounts', () => {
  it('counts each série’s own papers, not the common ones', () => {
    expect(trackPaperCounts([svtSmp, ses, common, bare, { tracks: ['SVT'] }])).toEqual({ SMP: 1, SVT: 2, SES: 1 });
  });
});

describe('titleSeries (MB2: common papers that name their séries)', () => {
  const { titleSeries } = require('../examTracks');
  it('reads a bracket of série names and the words after "Série(s)"', () => {
    expect(titleSeries("Examens de Fin d'Études Secondaires - Mathématiques (Séries SVT, SMP) - Session Ordinaire Juin 2018").sort()).toEqual(['SMP', 'SVT']);
    expect(titleSeries('EXAMENS DE FIN D’ÉTUDES SECONDAIRES (BAC PERMANENT) - MATHÉMATIQUES (SVT-SMP)').sort()).toEqual(['SMP', 'SVT']);
    expect(titleSeries("MENFP FILIÈRE D'ENSEIGNEMENT GÉNÉRAL EXAMENS DE FIN D'ÉTUDES SECONDAIRES ANGLAIS SÉRIE : (LLA) JUILLET 2022")).toEqual(['LET']);
    expect(titleSeries('TEXTE MODÈLE-2025 SÉRIES : SES, SMP & SVT PHILOSOPHIE').sort()).toEqual(['SES', 'SMP', 'SVT']);
    expect(titleSeries('BACCALAURÉAT RÉGULIER – JUILLET 2025 SÉRIE : SES MATHÉMATIQUES')).toEqual(['SES']);
    expect(titleSeries('Bak pèmanan Mas 2021 — Kreyòl (SES/SMP/SVT)').sort()).toEqual(['SES', 'SMP', 'SVT']);
    expect(titleSeries('SÉRIES: (SVT, SMP, SES, LET/LA/ARTS) BACCALAURÉAT').sort()).toEqual(['ARTS', 'LET', 'SES', 'SMP', 'SVT']);
  });
  it('names none for a subject word or other brackets', () => {
    expect(titleSeries('Baccalauréat permanent, décembre 2023 — SVT — Philo A-C (Biologie) — 2023 (« Vaccin »)')).toEqual([]);
    expect(titleSeries('Épreuve d’Anglais')).toEqual([]);
    expect(titleSeries(undefined)).toEqual([]);
  });
  it('a common paper whose title names other séries leaves the filière', () => {
    const smpMaths = { tracks: ['ALL'], exam_title: 'Mathématiques (Séries SVT, SMP) - Juin 2018' };
    expect(paperInTrack(smpMaths, 'SES')).toBe(false);
    expect(paperInTrack(smpMaths, 'SMP')).toBe(true);
    // A tagged paper keeps its tags whatever the title says.
    expect(paperInTrack({ tracks: ['SES'], exam_title: 'Mathématiques (SVT, SMP)' }, 'SES')).toBe(true);
    expect(trackPaperCounts([smpMaths])).toEqual({ SMP: 1, SVT: 1 });
  });
});
