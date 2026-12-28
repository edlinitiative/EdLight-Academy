import { schoolOf, schoolOptions, paperInSchool, schoolShortName, OTHER_SCHOOLS, ALL_SCHOOLS } from '../examSchools';

const p = (school?: string) => ({ school });

describe('schoolOf', () => {
  it('normalises the live names and alternate spellings to one key', () => {
    expect(schoolOf(p('Faculté de Médecine et de Pharmacie (UEH)'))?.key).toBe('FMP');
    expect(schoolOf(p('FMP'))?.key).toBe('FMP');
    expect(schoolOf(p('Faculte de medecine'))?.key).toBe('FMP');
    expect(schoolOf(p("FDSE / Faculté d'Ethnologie (UEH)"))?.key).toBe('FE');
    expect(schoolOf(p('Faculté de Droit et des Sciences Économiques (UEH)'))?.key).toBe('FDSE');
    expect(schoolOf(p('Faculté des Sciences Humaines (UEH)'))?.key).toBe('FASCH');
    expect(schoolOf(p('Faculté des Sciences (UEH)'))?.key).toBe('FDS');
    expect(schoolOf(p("Examen d'État des infirmières (MSPP)"))).toMatchObject({ key: 'MSPP', short: 'Infirmières' });
    expect(schoolOf(p('UEH (faculté non indiquée)'))?.key).toBe('UEH');
    expect(schoolOf(p('INAGHEI (UEH)'))?.key).toBe('INAGHEI');
    expect(schoolShortName('FMP')).toBe('FMP');
  });
  it('keeps an unknown school as itself and returns null without one', () => {
    expect(schoolOf(p('Université X'))).toMatchObject({ key: 'UNIVERSITÉ X', short: 'Université X' });
    expect(schoolOf(p(''))).toBeNull();
    expect(schoolOf({})).toBeNull();
  });
});

describe('schoolOptions + paperInSchool', () => {
  const papers = [
    ...Array.from({ length: 4 }, () => p('FMP')),
    ...Array.from({ length: 3 }, () => p('INAGHEI (UEH)')),
    p('Transition Préfac (centre de préparation)'),
    p('CTPEA'), p('CTPEA'),
    p(),
  ];
  it('lists schools by paper count and groups the small ones under Autres', () => {
    const { options, others } = schoolOptions(papers);
    expect(options.map((o) => [o.key, o.count])).toEqual([['FMP', 4], ['INAGHEI', 3], [OTHER_SCHOOLS, 3]]);
    expect(others.sort()).toEqual(['CTPEA', 'PREFAC']);
  });
  it('filters by school, by Autres, and keeps everything under all', () => {
    const { others } = schoolOptions(papers);
    expect(papers.filter((e) => paperInSchool(e, 'FMP', others))).toHaveLength(4);
    expect(papers.filter((e) => paperInSchool(e, OTHER_SCHOOLS, others))).toHaveLength(3);
    expect(papers.filter((e) => paperInSchool(e, ALL_SCHOOLS, others))).toHaveLength(papers.length);
    expect(paperInSchool(p(), 'FMP', others)).toBe(false);
  });
});
