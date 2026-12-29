jest.mock('react-native-webview', () => ({ WebView: () => null }));
import { withSectionContext, contextOf, sectionContextOf, withContexts, passageReliable, bakedQuestionsOf, practiceTask } from '../questionContext';
import { candidatesOfPaper, buildPracticePaper } from '../similarQuestions';
import { candidatesFromPaper, buildDailyExam } from '../dailyPractice';
import { isStandaloneQuestion } from '../customExam';
import { isAutoGradable, needsLostInstruction } from '../gradable';
import { compactQuestion } from '../savedQuestions';
import { sectionContextParts, passageKey } from '../../components/ExamSectionContext';

const fill = (question: string, correct: string, extra: any = {}) => ({ type: 'fill_blank', question, correct, points: 2, number: 3, ...extra });
const mc = (question: string, extra: any = {}) => ({ type: 'multiple_choice', question, options: { a: 'go', b: 'goes' }, correct: 'b', number: 1, ...extra });

const PASSAGE = 'Many people today are worried about overpopulation. A city is overpopulated when its population becomes larger than its resources can support. '.repeat(3);
const paper = {
  exam_id: 'ang-2024',
  subject: 'Anglais',
  sections: [
    {
      section_title: 'Grammar 2',
      instructions: 'Complete with the correct form of the verb in brackets.',
      questions: [fill('3. She ___ (go) to school every day.', 'goes')],
    },
    {
      section_title: 'Reading Comprehension',
      instructions: 'Read the text carefully, then answer the following questions.',
      passage: PASSAGE,
      questions: [mc('According to the text, why are people worried?', { options: { a: 'overpopulation', b: 'pollution' }, correct: 'a' })],
    },
    {
      section_title: 'Vocabulary',
      instructions: '',
      questions: [mc('Pick the synonym of "big".', { options: { a: 'large', b: 'small' }, correct: 'a' })],
    },
  ],
};

describe('section context baking', () => {
  it('bakes the consigne, the reading text and the section title onto a copy', () => {
    const q = withSectionContext(paper.sections[0].questions[0], paper.sections[0]);
    expect(q.context).toEqual({ instruction: 'Complete with the correct form of the verb in brackets.', sectionTitle: 'Grammar 2' });
    expect(paper.sections[0].questions[0]).not.toHaveProperty('context'); // the paper is untouched
    const r = withSectionContext(paper.sections[1].questions[0], paper.sections[1]);
    expect(contextOf(r)?.passage).toBe(PASSAGE.trim());
  });

  it('leaves a question alone when its section has nothing to add, or it already carries one', () => {
    const plain = paper.sections[2].questions[0];
    expect(withSectionContext(plain, paper.sections[2])).toBe(plain);
    const own = { ...plain, context: { instruction: 'Mine' } };
    expect(withSectionContext(own, paper.sections[0])).toBe(own);
  });

  it('drops exam-hall rules from the consigne', () => {
    const sec = { instructions: '1. La calculatrice est interdite. 2. Le téléphone portable est interdit. Conjuguer les verbes entre parenthèses au passé composé :', questions: [] };
    expect(sectionContextOf(sec)?.instruction).toBe('Conjuguer les verbes entre parenthèses au passé composé :');
  });

  it('keeps only what tells the student what to do (practiceTask)', () => {
    // Scoring, ranges, paper logistics and part prefixes go; the task stays.
    expect(practiceTask('Recopier et compléter les phrases suivantes (1 à 10). (40 pts / 4 pts par question).')).toBe('');
    expect(practiceTask('(30 pts / 3 pts par question).')).toBe('');
    expect(practiceTask('Répondez aux questions suivantes.')).toBe('');
    expect(practiceTask('Choisissez la bonne réponse.')).toBe('');
    expect(practiceTask('Read the text carefully, and then answer the following questions about it in complete sentences.')).toBe('');
    expect(practiceTask('GÉOLOGIE : 50 POINTS')).toBe('');
    expect(practiceTask('Répondez sur cette Feuille.')).toBe('');
    expect(practiceTask('Complete with the correct form of the verb in brackets. (20 pts)')).toBe('Complete with the correct form of the verb in brackets.');
    expect(practiceTask('(20pts) Choose the word which has the closest meaning to the underlined word.')).toBe('Choose the word which has the closest meaning to the underlined word.');
    expect(practiceTask('PARTIE A.- Donnez le pluriel des mots suivants :')).toBe('Donnez le pluriel des mots suivants :');
    expect(practiceTask('Complète les phrases suivantes pour les questions 6 à 8. Identify and correct the error in each sentence.')).toBe('Identify and correct the error in each sentence.');
    // A section with nothing useful left bakes no context (unless it has a text).
    expect(sectionContextOf({ instructions: 'Choisissez la bonne réponse.', questions: [] })).toBeNull();
  });

  it('flags rebuilt / partial texts as unreliable', () => {
    expect(passageReliable({ passage: 'x' })).toBe(true);
    expect(passageReliable({ passage: 'x', passage_reconstructed: 'True' })).toBe(false);
    expect(passageReliable({ passage: 'x', passage_partial: true })).toBe(false);
  });

  it('candidates of a paper carry their context (similar, mistakes, Au Bac, daily pools)', () => {
    const a = candidatesOfPaper(paper, 'Anglais', 'terminale');
    expect(a.map((c) => contextOf(c.q)?.instruction ?? null)).toEqual([
      'Complete with the correct form of the verb in brackets.',
      null, // "read the text and answer": the text block says it
      null,
    ]);
    expect(a.map((c) => c.index)).toEqual([0, 1, 2]);
    const d = candidatesFromPaper(paper, 'Anglais');
    expect(contextOf(d[1].q)?.passage).toBe(PASSAGE.trim());
  });

  it('a practice paper keeps each copied question\'s context', () => {
    const items = candidatesOfPaper(paper, 'Anglais', 'terminale');
    const built = buildPracticePaper({ items, kind: 'similar', seed: 's', title: 'Questions similaires', level: 'terminale' });
    const qs = built.sections.flatMap((s: any) => s.questions);
    expect(built.sections[0].instructions).toBe(''); // the practice section only names the subject
    expect(qs[0].context.instruction).toBe('Complete with the correct form of the verb in brackets.');
    expect(qs[1].context.passage).toBe(PASSAGE.trim());
  });

  it('the daily keeps it too', () => {
    const pools = { Anglais: candidatesFromPaper(paper, 'Anglais') };
    const exam = buildDailyExam({ pools, reviews: [], plan: { check: [], weak: [], near: [], maintenance: [], mastered: { chapters: new Set(), subjects: new Set() } }, lead: 'Anglais', fallback: [], seed: 'x', examId: 'daily-x', level: 'terminale', count: 3 } as any);
    const qs = exam.sections.flatMap((s: any) => s.questions);
    const grammar = qs.find((q: any) => /She ___/.test(q.question));
    expect(grammar?.context?.instruction).toMatch(/correct form of the verb/);
  });

  it('flat questions (review pile, saved questions) get their section context by index', () => {
    const flat = paper.sections.flatMap((s: any) => s.questions.map((q: any) => ({ ...q, sectionTitle: s.section_title })));
    const out = withContexts(flat, paper);
    expect(out[0].context.instruction).toMatch(/correct form/);
    expect(out[0].sectionTitle).toBe('Grammar 2');
    expect(out[2]).toBe(flat[2]);
    expect(bakedQuestionsOf(paper)).toHaveLength(3);
  });

  it('a saved compact copy keeps the context', () => {
    const q = withSectionContext(paper.sections[0].questions[0], paper.sections[0]);
    expect(compactQuestion(q).context).toEqual(q.context);
  });
});

describe('questions on a reading text', () => {
  const sec = paper.sections[1];
  it('may leave the paper now that the text travels with them', () => {
    expect(isStandaloneQuestion(sec.questions[0], sec)).toBe(true);
    // Without the section, the baked copy still stands (selectSimilar's check).
    expect(isStandaloneQuestion(withSectionContext(sec.questions[0], sec))).toBe(true);
    // A raw copy that points at a text it does not carry does not.
    expect(isStandaloneQuestion(sec.questions[0])).toBe(false);
  });
  it('stay on the paper when the text is rebuilt or partial', () => {
    expect(isStandaloneQuestion(sec.questions[0], { ...sec, passage_reconstructed: 'True' })).toBe(false);
  });
  it('never on a table or figure, text or not', () => {
    const q = mc('Using the table above, choose the right answer.');
    expect(isStandaloneQuestion(q, sec)).toBe(false);
  });
});

describe('needsLostInstruction (gradable)', () => {
  it('a numbered English item with a bare blank and no consigne is not auto-gradable', () => {
    const q = fill('3. She ___ to school every day.', 'goes');
    expect(needsLostInstruction(q)).toBe(true);
    expect(isAutoGradable(q)).toBe(false);
  });
  it('the same item with its consigne baked in is', () => {
    const q = withSectionContext(fill('3. She ___ to school every day.', 'goes'), { instructions: 'Complete with the simple present.' });
    expect(needsLostInstruction(q)).toBe(false);
    expect(isAutoGradable(q)).toBe(true);
  });
  it('a verb hint, a task in the prompt or options make it answerable', () => {
    expect(needsLostInstruction(fill('3. She ___ (go) to school every day.', 'goes'))).toBe(false);
    expect(needsLostInstruction(fill('3. Fill in: She ___ to school every day.', 'goes'))).toBe(false);
    expect(needsLostInstruction(fill('Conjugue au présent : nous ___ (finir).', 'finissons'))).toBe(false);
    expect(needsLostInstruction({ ...fill('3. She ___ to school.', 'b'), options: { a: 'go', b: 'goes' } })).toBe(false);
  });
  it('a complete statement with nothing to fill ("correct the error") is not, a question is', () => {
    const err = fill('I have lived at Port-au-Prince since I was 6 years old and I am still here.', 'in');
    expect(needsLostInstruction(err)).toBe(true);
    expect(needsLostInstruction(fill('Quelle est la substance qui s\'accumule dans les amyloplastes ?', 'amidon'))).toBe(false);
    expect(needsLostInstruction(fill('La Joconde est une peinture de', 'Léonard de Vinci'))).toBe(false);
  });
  it('a French or science item with a blank keeps its key', () => {
    expect(needsLostInstruction(fill('3. La fréquence, exprimée en ____, est l\'inverse de la période.', 'hertz'))).toBe(false);
  });
  it('only fill-ins are concerned', () => {
    expect(needsLostInstruction(mc('3. She ___ to school.'))).toBe(false);
  });
});

describe('ExamSectionContext parts', () => {
  it('shows a short consigne inline and folds the reading text', () => {
    const p = sectionContextParts({ title: 'Anglais', instructions: 'Read the text, then answer.', passage: PASSAGE });
    expect(p.instruction).toBe('Read the text, then answer.');
    expect(p.panel).toBe(PASSAGE.trim());
  });
  it('a consigne long enough to hold a text goes in the text block', () => {
    const long = `Lisez le texte suivant. ${'Il était une fois un village au bord de la mer. '.repeat(8)}`;
    const p = sectionContextParts({ title: 'Français', instructions: long });
    expect(p.instruction).toBe('');
    expect(p.panel.startsWith('Lisez le texte suivant.')).toBe(true);
  });
  it('drops a consigne that only repeats the part title', () => {
    expect(sectionContextParts({ title: 'Partie A. Complétion de phrases', instructions: 'Complétion de phrases' }).instruction).toBe('');
  });
  it('one key per text, so questions sharing it share its open state', () => {
    expect(passageKey(PASSAGE)).toBe(passageKey(`${PASSAGE}`));
    expect(passageKey(PASSAGE)).not.toBe(passageKey(`${PASSAGE}!`));
  });
});
