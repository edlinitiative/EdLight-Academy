jest.mock('../../../../shared/fetchWithTimeout', () => ({ fetchWithTimeout: jest.fn() }));
jest.mock('@react-native-async-storage/async-storage', () => require('@react-native-async-storage/async-storage/jest/async-storage-mock'));

import { fetchWithTimeout } from '../../../../shared/fetchWithTimeout';
import { EXAM_ORIGINS, fetchExamJson } from '../examCatalog';

const mocked = fetchWithTimeout as jest.Mock;
const json = (body: any) => ({ ok: true, status: 200, headers: { get: () => 'application/json' }, json: async () => body });
const html = () => ({ ok: true, status: 200, headers: { get: () => 'text/html' }, json: async () => { throw new Error('html'); } });

describe('exam data origins', () => {
  beforeEach(() => mocked.mockReset());

  it('reads from the website first', async () => {
    mocked.mockResolvedValueOnce(json({ exam_id: 'a' }));
    await expect(fetchExamJson('/exams/a.json')).resolves.toEqual({ exam_id: 'a' });
    expect(mocked).toHaveBeenCalledTimes(1);
    expect(mocked.mock.calls[0][0]).toBe('https://academy.edlight.org/exams/a.json');
    expect(EXAM_ORIGINS[0]).toBe('https://academy.edlight.org');
  });

  it('falls back to Firebase when the website fails or answers with a page', async () => {
    mocked.mockRejectedValueOnce(new Error('offline')).mockResolvedValueOnce(json({ ok: 1 }));
    await expect(fetchExamJson('/x.json')).resolves.toEqual({ ok: 1 });
    expect(mocked.mock.calls[1][0]).toBe('https://edlight-academy.web.app/x.json');

    mocked.mockReset();
    mocked.mockResolvedValueOnce(html()).mockResolvedValueOnce(json({ ok: 2 }));
    await expect(fetchExamJson('/y.json')).resolves.toEqual({ ok: 2 });
  });

  it('throws when no origin answers', async () => {
    mocked.mockResolvedValue({ ok: false, status: 404, headers: { get: () => '' } });
    await expect(fetchExamJson('/z.json')).rejects.toThrow('HTTP 404');
  });
});
