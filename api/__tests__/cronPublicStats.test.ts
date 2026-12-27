jest.mock('../_lib/firebaseAdmin', () => ({ getAuthAdmin: jest.fn(), getDb: jest.fn() }));
import { countExams } from '../cron-public-stats';

describe('cron-public-stats countExams', () => {
  it('counts only browsable papers and sums their questions', () => {
    expect(countExams([
      { _questionCount: 20 },
      { _questionCount: 15, hidden: true },
      { _questionCount: 5 },
      {},
    ])).toEqual({ exams: 3, questions: 25 });
  });
});
