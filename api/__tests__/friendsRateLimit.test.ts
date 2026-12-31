/** The contact lookup's limiter fails closed; the other friends buckets don't. */
jest.mock('../_lib/firebaseAdmin', () => ({
  isAdminConfigured: () => true,
  getDb: () => { throw new Error('firestore down'); },
}));
import { checkRateLimit } from '../_lib/rateLimit';

it('denies contact matching when the limiter is down', async () => {
  jest.spyOn(console, 'warn').mockImplementation(() => undefined);
  expect((await checkRateLimit('u', 'friends-contacts')).allowed).toBe(false);
  expect((await checkRateLimit('u', 'friends-read')).allowed).toBe(true);
});
