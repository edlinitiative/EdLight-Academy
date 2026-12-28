/**
 * The bundled exam-question chapter tags (questionChapters.json, built by
 * scripts/build-question-chapters.js) against the real papers: the app's flat
 * index of a question must land on the chapter the tagging pass gave it.
 *
 * Ground truth = scripts/data/exam-question-tags.json, keyed by
 * (sectionIdx, questionIdx) in public/exam_catalog.json; the app sees the same
 * question at its flattenQuestions() index. The app id of a chapter may be a
 * course chapter ("PHYS-NSIV:14") or the taxonomy id; either way its taxonomy
 * entry carries the tagged chapter's title, which is what is compared.
 */
import fs from 'fs';
import path from 'path';
import {
  chaptersOfQuestion, chapterInfo, hasChapterTags, QUESTION_CHAPTERS,
  loadQuestionChapters, resetQuestionChapters,
} from '../questionChapters';
import { flattenQuestions } from '../../utils/examUtils';
import { candidatesOfPaper, selectSimilar, type QuestionCandidate } from '../../utils/similarQuestions';
import { chapterRows, skillTitle } from '../../utils/skillProgress';
import { applySkillAnswer, type SkillMap } from '../../utils/skills';

const MOBILE = path.resolve(__dirname, '../../..');
const readJson = (p: string) => JSON.parse(fs.readFileSync(p, 'utf8'));

const SOURCE: Record<string, (string | null)[][]> = readJson(path.join(MOBILE, 'scripts/data/exam-question-tags.json')).exams;
const TAXONOMY = readJson(path.join(MOBILE, 'scripts/data/chapter-taxonomy.json')).chapters as Record<string, { title: string }>;
const BUNDLED = readJson(path.join(MOBILE, 'src/data/questionChapters.json'));

// The full catalog is ~40 MB: read it once, keep only the papers used here.
let PAPERS: Record<string, any> = {};
let SAMPLE: string[] = [];

beforeAll(() => {
  const catalog: any[] = readJson(path.join(MOBILE, '../public/exam_catalog.json'));
  // Papers with several sections whose tags differ between sections: an
  // off-by-a-section flat index would show up there.
  const multi = Object.keys(SOURCE).filter((id) => {
    const secs = SOURCE[id];
    return secs.length >= 3 && new Set(secs.map((s) => s.find(Boolean))).size >= 2;
  }).sort();
  SAMPLE = [multi[0], multi[Math.floor(multi.length / 3)], multi[Math.floor((2 * multi.length) / 3)], multi[multi.length - 1],
    'ex_05ee39cc-1a58-43a9-b5ca-6946f5d869db'];
  const keepSubjects = new Set<string>();
  for (const e of catalog) if (SAMPLE.includes(e.exam_id)) PAPERS[e.exam_id] = e;
  // Same-subject bac papers for the sibling pool.
  for (const e of catalog) {
    if (!e.hidden && e.level === 'baccalaureat' && /physique/i.test(String(e.subject)) && SOURCE[e.exam_id]) keepSubjects.add(e.exam_id);
    if (keepSubjects.size >= 40) break;
  }
  for (const e of catalog) if (keepSubjects.has(e.exam_id)) PAPERS[e.exam_id] = e;
}, 60_000);

afterAll(() => { PAPERS = {}; });
beforeEach(() => resetQuestionChapters());

const titleOf = (ids: string[]) => (ids[0] ? chapterInfo(ids[0])?.title : undefined);

describe('bundled questionChapters.json', () => {
  it('is compact and loads lazily', () => {
    expect(fs.statSync(path.join(MOBILE, 'src/data/questionChapters.json')).size).toBeLessThan(1.5 * 1024 * 1024);
    expect(BUNDLED.version).toBe(2);
    jest.isolateModules(() => {
      let parsed = 0;
      jest.doMock('../questionChapters.json', () => { parsed += 1; return { version: 2, ids: ['A:1'], exams: { e: [1] }, stems: {}, taxonomy: {} }; });
      const m = require('../questionChapters');
      expect(parsed).toBe(0);
      expect(m.hasChapterTags()).toBe(true);
      expect(m.QUESTION_CHAPTERS.get('e#0')).toEqual(['A:1']);
      expect(parsed).toBe(1);
      jest.dontMock('../questionChapters.json');
    });
  });

  it('uses course chapter ids where a course unit exists, taxonomy ids otherwise, never ".autre"', () => {
    const ids: string[] = BUNDLED.ids;
    for (const id of ids) {
      expect(id).toMatch(/^[A-Z]+-NS[IV]+:\d+$|^[a-z0-9]+\.[a-z0-9-]+$/);
      expect(id.endsWith('.autre')).toBe(false);
      expect(BUNDLED.taxonomy[id]).toMatchObject({ subject: expect.any(String), title: expect.any(String) });
      if (!/:/.test(id)) expect(TAXONOMY[id]).toBeTruthy();
    }
    expect(ids).toContain('PHYS-NSIV:14');
    expect(ids).toContain('MATH-NSIII:3');
    expect(ids.filter((id) => /:/.test(id)).length).toBeGreaterThan(40);
  });

  it("the app's flat index of every question in sample papers maps to its tagged chapter", () => {
    expect(hasChapterTags()).toBe(true);
    let checked = 0;
    for (const examId of SAMPLE) {
      const paper = PAPERS[examId];
      expect(paper).toBeTruthy();
      const flat = flattenQuestions(paper) as any[];
      let i = 0;
      paper.sections.forEach((sec: any, si: number) => {
        (sec.questions ?? []).forEach((_q: any, qi: number) => {
          const tag = SOURCE[examId][si]?.[qi];
          const byPos = QUESTION_CHAPTERS.get(`${examId}#${i}`);
          // By position only (a stem-less question can't use the stem map).
          const byCtx = chaptersOfQuestion({ question: '' }, { examId, index: i });
          if (!tag || tag.endsWith('.autre')) {
            expect(byPos).toBeUndefined();
            expect(byCtx).toEqual([]);
          } else {
            expect(titleOf(byPos ?? [])).toBe(TAXONOMY[tag].title);
            expect(byCtx).toEqual(byPos);
            // The real question object (stem map first) agrees wherever its stem is unambiguous.
            const real = chaptersOfQuestion(flat[i], { examId, index: i });
            expect(titleOf(real)).toBe(TAXONOMY[tag].title);
            checked += 1;
          }
          i += 1;
        });
      });
      expect(i).toBe(flat.length);
    }
    expect(checked).toBeGreaterThan(50);
  });

  it('resolves a known question by stem alone (as copied into a practice paper)', () => {
    const paper = PAPERS['ex_05ee39cc-1a58-43a9-b5ca-6946f5d869db'];
    const q = (flattenQuestions(paper) as any[])[2];
    expect(String(q.question)).toMatch(/période d'un courant alternatif/);
    expect(chaptersOfQuestion(q, { examId: 'ex_05ee39cc-1a58-43a9-b5ca-6946f5d869db', index: 2 })).toEqual(['PHYS-NSIV:14']);
    // A daily / sibling paper keeps the question but loses its position.
    expect(chaptersOfQuestion({ ...q, _source: { exam_id: 'ex_05ee39cc-1a58-43a9-b5ca-6946f5d869db' } }, { examId: 'custom-daily-x' })).toEqual(['PHYS-NSIV:14']);
    expect(chapterInfo('PHYS-NSIV:14')).toMatchObject({ subject: 'Physique', title: TAXONOMY['phys.alternatif'].title, level: 'terminale' });
  });

  it('the selector serves same-chapter siblings from other papers', () => {
    const pool: QuestionCandidate[] = Object.values(PAPERS)
      .filter((p: any) => /physique/i.test(String(p.subject)) && p.level === 'baccalaureat')
      .flatMap((p: any) => candidatesOfPaper(p, 'Physique', 'terminale'));
    const chap = (c: QuestionCandidate) => chaptersOfQuestion(c.q, { examId: c.examId, index: c.index })[0];
    const byChapter: Record<string, QuestionCandidate[]> = {};
    for (const c of pool) { const ch = chap(c); if (ch) (byChapter[ch] ??= []).push(c); }
    const [chapterId, members] = Object.entries(byChapter).sort((a, b) => b[1].length - a[1].length)[0];
    expect(members.length).toBeGreaterThan(5);
    const target = members[0];
    const picks = selectSimilar(target, pool, { n: 4, seed: 't' });
    expect(picks).toHaveLength(4);
    for (const p of picks) {
      expect(chap(p)).toBe(chapterId);
      expect(p.q).not.toBe(target.q);
    }
  });

  it('skill titles come from the taxonomy', () => {
    let rec: any;
    for (let i = 0; i < 3; i++) rec = applySkillAnswer(rec, { qid: `q${i}`, correct: false, at: 1_000 + i, context: 'exam' } as any);
    const taxOnly = (BUNDLED.ids as string[]).find((id) => !id.includes(':'))!;
    const map: SkillMap = {
      'PHYS-NSIV:14': { ...rec, chapterId: 'PHYS-NSIV:14' },
      [taxOnly]: { ...rec, chapterId: taxOnly },
    };
    // The course catalogue has a (poor) title for the unit; the taxonomy wins.
    const index = { 'PHYS-NSIV:14': { id: 'PHYS-NSIV:14', title: 'Unité Overview: This unit…', subject: 'Physique' } };
    const rows = chapterRows(map, index, { now: 2_000 });
    const byId = Object.fromEntries(rows.map((r) => [r.chapterId, r]));
    expect(byId['PHYS-NSIV:14']).toMatchObject({ title: TAXONOMY['phys.alternatif'].title, subject: 'Physique' });
    expect(byId[taxOnly]).toMatchObject({ title: TAXONOMY[taxOnly].title, subject: BUNDLED.taxonomy[taxOnly].subject });
    expect(skillTitle({ skillId: 'MATH-NSIII:3' }, {})).toBe(TAXONOMY['math.suites'].title);
  });

  it('a runtime file replaces the bundled one, and reset brings it back', () => {
    loadQuestionChapters({ chapters: { 'bac-1#3': 'B:2' } });
    expect(QUESTION_CHAPTERS.get('bac-1#3')).toEqual(['B:2']);
    expect(chapterInfo('PHYS-NSIV:14')).toBeUndefined();
    resetQuestionChapters();
    expect(chapterInfo('PHYS-NSIV:14')?.subject).toBe('Physique');
  });
});
