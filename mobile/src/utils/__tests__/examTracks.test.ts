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
