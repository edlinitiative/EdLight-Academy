/**
 * firestore.rules, phase 1: what older builds still write to the board must
 * pass, and the obvious forgeries must not. Skipped in ordinary unit runs;
 * `npm run test:competition:emulator` runs it against the emulator (Java).
 *
 * @jest-environment node
 */
import { initializeApp, deleteApp, type FirebaseApp } from 'firebase/app';
import {
  connectFirestoreEmulator, doc, getFirestore, increment, serverTimestamp, setDoc, terminate, type Firestore,
} from 'firebase/firestore';

const emulator = process.env.FIRESTORE_EMULATOR_HOST ? describe : describe.skip;

emulator('leaderboard rules (phase 1)', () => {
  const projectId = 'demo-edlight-competition';
  const apps: FirebaseApp[] = [];
  const clients: Firestore[] = [];
  const as = (uid: string) => {
    const app = initializeApp({ projectId, apiKey: 'demo' }, `rules-${uid}-${apps.length}`);
    const db = getFirestore(app);
    const [host, port] = String(process.env.FIRESTORE_EMULATOR_HOST).split(':');
    connectFirestoreEmulator(db, host, Number(port), { mockUserToken: { sub: uid } });
    apps.push(app);
    clients.push(db);
    return db;
  };
  /** The write older builds make: merge + increment. */
  const award = (db: Firestore, uid: string, xp: number, period = '2026-W53') =>
    setDoc(doc(db, 'leaderboards', period, 'entries', uid),
      { uid, xp: increment(xp), displayName: 'Ana B.', updatedAt: serverTimestamp() }, { merge: true });
  const record = (db: Firestore, games: Record<string, unknown>, merge = true) =>
    setDoc(doc(db, 'leaderboards', 'records'), { games, updatedAt: serverTimestamp() }, { merge });

  beforeAll(async () => {
    await fetch(
      `http://${process.env.FIRESTORE_EMULATOR_HOST}/emulator/v1/projects/${projectId}/databases/(default)/documents`,
      { method: 'DELETE' },
    );
  });
  afterAll(async () => {
    await Promise.all(clients.map((db) => terminate(db)));
    await Promise.all(apps.map((app) => deleteApp(app)));
  });

  it('lets older builds create, add to and re-save their entry', async () => {
    const db = as('ana');
    await award(db, 'ana', 0);
    await award(db, 'ana', 135);
    await award(db, 'ana', 575);
    await award(db, 'ana', 0);
  });

  it('refuses a jump, a decrease and someone else’s entry', async () => {
    const db = as('bob');
    await award(db, 'bob', 100);
    await expect(award(db, 'bob', 601)).rejects.toThrow(/PERMISSION_DENIED/i);
    await expect(award(db, 'bob', -1)).rejects.toThrow(/PERMISSION_DENIED/i);
    await expect(award(db, 'ana', 10)).rejects.toThrow(/PERMISSION_DENIED/i);
    await expect(award(as('eve'), 'eve', 50000)).rejects.toThrow(/PERMISSION_DENIED/i);
  });

  it('still accepts a lifetime total on the all-time entry, within its ceiling', async () => {
    const db = as('cat');
    await award(db, 'cat', 42000, 'all-time');
    await expect(award(db, 'cat', 5_000_000, 'all-time')).rejects.toThrow(/PERMISSION_DENIED/i);
  });

  it('allows one record claim at a time and no wipe', async () => {
    const db = as('ana');
    await record(db, { calcul: { score: 10, uid: 'ana', displayName: 'Ana B.' } });
    await record(db, { suites: { score: 5, uid: 'ana', displayName: 'Ana B.' } });
    await record(db, { calcul: { score: 12, uid: 'ana', displayName: 'Ana B.' } });
    await expect(record(db, { a: { score: 1 }, b: { score: 2 } })).rejects.toThrow(/PERMISSION_DENIED/i);
    await expect(record(db, {}, false)).rejects.toThrow(/PERMISSION_DENIED/i);
  });

  it('keeps duel sessions, which hold answers, away from their owner', async () => {
    await expect(setDoc(doc(as('ana'), 'users', 'ana', 'duelSessions', 'x'), { k: 0 })).rejects.toThrow(/PERMISSION_DENIED/i);
  });
});
