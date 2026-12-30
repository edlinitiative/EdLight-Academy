import { initializeApp, getApps, getApp } from 'firebase/app';
import {
  initializeAuth,
  getAuth,
  signInWithEmailAndPassword,
  createUserWithEmailAndPassword,
  signOut,
  onAuthStateChanged,
  sendPasswordResetEmail,
  sendEmailVerification,
  updateProfile,
  GoogleAuthProvider,
  OAuthProvider,
  signInWithCredential,
  getAdditionalUserInfo,
} from 'firebase/auth';
import AsyncStorage from '@react-native-async-storage/async-storage';
import {
  getFirestore,
  doc,
  setDoc,
  getDoc,
  deleteDoc,
  serverTimestamp,
  collection,
  addDoc,
  query,
  where,
  orderBy,
  onSnapshot,
  getDocs,
  updateDoc,
  arrayUnion,
  arrayRemove,
  increment,
  writeBatch,
} from 'firebase/firestore';
import { firebaseConfig } from '../config/firebase';
// getReactNativePersistence lives in the RN bundle of firebase/auth (resolved at runtime)
const { getReactNativePersistence } = require('firebase/auth') as { getReactNativePersistence: (s: any) => any };

const app = getApps().length === 0 ? initializeApp(firebaseConfig) : getApp();

function getOrInitAuth() {
  try {
    return initializeAuth(app, { persistence: getReactNativePersistence(AsyncStorage) });
  } catch {
    // initializeAuth already called (e.g. hot reload) — fall back to getAuth
    return getAuth(app);
  }
}
export const auth = getOrInitAuth();

export const db = getFirestore(app);
export const googleProvider = new GoogleAuthProvider();

// ─── Auth ──────────────────────────────────────────────────────────────────

export async function signIn(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email, password);
}

export async function signUp(email: string, password: string, name: string) {
  const cred = await createUserWithEmailAndPassword(auth, email, password);
  if (name) await updateProfile(cred.user, { displayName: name });
  sendEmailVerification(cred.user).catch(console.warn);
  return cred;
}

export async function signInWithGoogleCredential(idToken: string, accessToken?: string) {
  const credential = GoogleAuthProvider.credential(idToken, accessToken);
  const result = await signInWithCredential(auth, credential);
  const additionalInfo = getAdditionalUserInfo(result);
  return { ...result, isNewUser: additionalInfo?.isNewUser ?? false };
}

/**
 * Sign in with Apple (native). `identityToken` comes from
 * expo-apple-authentication and `rawNonce` is the UN-hashed nonce whose SHA-256
 * was passed to Apple — Firebase re-hashes it to verify the token. Apple only
 * returns the user's name on the very first authorization, so `fullName` (when
 * present) seeds the Firebase displayName if it isn't set yet.
 */
export async function signInWithAppleCredential(identityToken: string, rawNonce: string, fullName?: string) {
  const provider = new OAuthProvider('apple.com');
  const credential = provider.credential({ idToken: identityToken, rawNonce });
  const result = await signInWithCredential(auth, credential);
  if (fullName && !result.user.displayName) {
    await updateProfile(result.user, { displayName: fullName }).catch(() => {});
  }
  const additionalInfo = getAdditionalUserInfo(result);
  return { ...result, isNewUser: additionalInfo?.isNewUser ?? false };
}

export async function resetPassword(email: string) {
  return sendPasswordResetEmail(auth, email);
}

export async function logout() {
  return signOut(auth);
}

export function onAuthStateChange(callback: (user: any) => void) {
  return onAuthStateChanged(auth, callback);
}

export function getCurrentUser() {
  return auth.currentUser;
}

export async function getIdToken(): Promise<string | null> {
  const user = auth.currentUser;
  if (!user) return null;
  try { return await user.getIdToken(); } catch { return null; }
}

// ─── User document ────────────────────────────────────────────────────────

export async function upsertUserDocument(user: any, isNewUser = false) {
  const userRef = doc(db, 'users', user.uid);
  if (isNewUser) {
    await setDoc(userRef, {
      created_at: serverTimestamp(),
      email: user.email || '',
      enrollment: '',
      track: '',
      full_name: user.displayName || '',
      last_seen: serverTimestamp(),
      onboarding_completed: false,
      profile_picture: user.photoURL || '',
    });
  } else {
    const snap = await getDoc(userRef);
    if (!snap.exists()) {
      await setDoc(userRef, {
        created_at: serverTimestamp(),
        email: user.email || '',
        enrollment: '',
        track: '',
        full_name: user.displayName || '',
        last_seen: serverTimestamp(),
        onboarding_completed: false,
        profile_picture: user.photoURL || '',
      });
    } else {
      await setDoc(userRef, {
        last_seen: serverTimestamp(),
        email: user.email || '',
        full_name: user.displayName || '',
        profile_picture: user.photoURL || '',
      }, { merge: true });
    }
  }
}

/**
 * Persist the student's grade/class on their user doc. Grade previously lived
 * only in device-local zustand state — a reinstall lost it, and the server
 * couldn't segment or personalize pushes/emails by class (a top blocker in the
 * 2026-08 activation analysis). Best-effort: grade selection must never block
 * on the network, so callers fire-and-forget this.
 */
export async function updateUserGrade(uid: string, grade: string | null) {
  if (!uid) return;
  try {
    await setDoc(doc(db, 'users', uid), {
      grade: grade ?? null,
      grade_chosen: true,
      updated_at: serverTimestamp(),
    }, { merge: true });
  } catch (err) {
    console.warn('[firebase] updateUserGrade failed:', err);
  }
}

/**
 * Set the student's real full name.
 *
 * Writes BOTH the Firebase Auth `displayName` and `users/{uid}.full_name`,
 * because the server derives a public alias from the ID TOKEN's name claim
 * (`publicDisplayName` → `defaultAlias`) while the rest of the app reads the
 * Firestore document. One of the two being stale means the board shows a name
 * the profile does not have.
 *
 * The full name never reaches a public surface — see `shared/alias.ts`. It is
 * held because a prize winner has to prove their identity, and "Sandra" is not
 * something anyone can prove.
 */
export async function updateUserFullName(uid: string, fullName: string) {
  const clean = String(fullName || '').trim().slice(0, 80);
  if (!uid || !clean) return;
  try {
    if (auth.currentUser) await updateProfile(auth.currentUser, { displayName: clean });
  } catch (err) {
    console.warn('[firebase] updateProfile(displayName) failed:', err);
  }
  try {
    await setDoc(doc(db, 'users', uid), {
      full_name: clean,
      updated_at: serverTimestamp(),
    }, { merge: true });
  } catch (err) {
    console.warn('[firebase] updateUserFullName failed:', err);
  }
}

export async function updateUserTrack(uid: string, trackCode: string) {
  const userRef = doc(db, 'users', uid);
  await setDoc(userRef, {
    track: trackCode,
    enrollment: trackCode,
    onboarding_completed: true,
    updated_at: serverTimestamp(),
  }, { merge: true });
}

export async function getUserProfile(uid: string) {
  const snap = await getDoc(doc(db, 'users', uid));
  return snap.exists() ? snap.data() : null;
}

/**
 * Server-side notification preferences, at `users/{uid}/settings/notifications`.
 *
 * This is the ONLY thing the backend crons read (api/send-reminders.ts,
 * api/reengagement.ts, api/daily-nudge.ts). The Profile "Notifications" switch
 * used to be purely device-local — Expo permissions plus locally scheduled
 * notifications — so turning it off did not stop server-sent nudges or emails.
 * Both toggles default to ON server-side when the field is absent, so writing
 * `false` here is what actually opts a user out.
 */
export type NotificationPrefs = {
  /** Gates server-sent study nudges entirely (push AND email). */
  studyReminders?: boolean;
  /** Gates only the email channel. */
  emailNotifications?: boolean;
  /** Gates competition/team pushes (api/_lib/competitionNotify.ts); the inbox still records them. */
  competitionUpdates?: boolean;
  /** Gates the championship announced / doors-open pushes (api/arena/_announce.ts). */
  arenaAnnouncements?: boolean;
  /** Gates Mes amis pushes: request received / accepted (api/_lib/friendsNotify.ts). */
  friendUpdates?: boolean;
  /** This phone schedules Mon plan's daily study reminder itself at this hour
   *  (null = the student switched it off). Lets api/daily-nudge.ts skip its
   *  push so the student is not reminded twice. */
  localStudyReminderHour?: number | null;
};

export async function saveNotificationPrefs(uid: string, prefs: NotificationPrefs) {
  const ref = doc(db, 'users', uid, 'settings', 'notifications');
  await setDoc(ref, { ...prefs, updated_at: serverTimestamp() }, { merge: true });
}

export async function getNotificationPrefs(uid: string): Promise<NotificationPrefs> {
  const snap = await getDoc(doc(db, 'users', uid, 'settings', 'notifications'));
  const d = snap.exists() ? (snap.data() as NotificationPrefs) : {};
  // Absent means ON — mirror the server defaults so the UI can't misreport.
  return {
    studyReminders: d.studyReminders !== false,
    emailNotifications: d.emailNotifications !== false,
    competitionUpdates: d.competitionUpdates !== false,
    arenaAnnouncements: d.arenaAnnouncements !== false,
    friendUpdates: d.friendUpdates !== false,
  };
}

export async function updateUser(userId: string, userData: any) {
  const userRef = doc(db, 'users', userId);
  await setDoc(userRef, { ...userData, updated_at: serverTimestamp() }, { merge: true });
  return { success: true };
}

// ─── Comments ─────────────────────────────────────────────────────────────

export async function addComment(threadKey: string, text: string, user: any) {
  const commentsRef = collection(db, 'comments');
  const data = {
    threadKey,
    text: text.trim(),
    authorId: user.uid,
    authorName: user.displayName || user.email?.split('@')[0] || 'Élève',
    authorEmail: user.email,
    created_at: serverTimestamp(),
    updated_at: serverTimestamp(),
    replyCount: 0,
    likes: 0,
  };
  const ref = await addDoc(commentsRef, data);
  return { id: ref.id, ...data, created_at: Date.now(), updated_at: Date.now() };
}

export function subscribeToComments(threadKey: string, callback: (c: any[]) => void) {
  const q = query(
    collection(db, 'comments'),
    where('threadKey', '==', threadKey),
    orderBy('created_at', 'desc'),
  );
  return onSnapshot(q, (snap) => {
    const comments: any[] = [];
    snap.forEach((d) => comments.push({ id: d.id, ...d.data() }));
    callback(comments);
  }, () => callback([]));
}

/** Delete a comment (and its replies). Author or admin only (enforced by rules). */
export async function deleteComment(commentId: string) {
  const repliesRef = collection(db, 'comments', commentId, 'replies');
  const repliesSnap = await getDocs(repliesRef);
  await Promise.all(repliesSnap.docs.map((d) => deleteDoc(d.ref)));
  await deleteDoc(doc(db, 'comments', commentId));
  return { success: true };
}

// ─── Comment moderation (UGC policy) ────────────────────────────────────────

/** Report a comment for moderation — writes to the top-level `commentReports`. */
export async function reportComment(commentId: string, threadKey: string, reason: string, user: any) {
  const reportsRef = collection(db, 'commentReports');
  await addDoc(reportsRef, {
    commentId,
    threadKey,
    reporterId: user.uid,
    reason: reason || 'inappropriate',
    created_at: serverTimestamp(),
  });
  return { success: true };
}

/** Block a user: add their id to the current user's `blockedUsers` array. */
export async function blockUser(currentUid: string, blockedId: string) {
  await setDoc(doc(db, 'users', currentUid), {
    blockedUsers: arrayUnion(blockedId),
    updated_at: serverTimestamp(),
  }, { merge: true });
  return { success: true };
}

/** Unblock a user: remove their id from the current user's `blockedUsers` array. */
export async function unblockUser(currentUid: string, blockedId: string) {
  await setDoc(doc(db, 'users', currentUid), {
    blockedUsers: arrayRemove(blockedId),
    updated_at: serverTimestamp(),
  }, { merge: true });
  return { success: true };
}
