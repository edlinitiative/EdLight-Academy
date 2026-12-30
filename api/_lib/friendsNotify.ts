/**
 * Mes amis pushes: "X veut être ton ami" when a request arrives and
 * "X a accepté ta demande" when one is accepted. Owner decision (Ted,
 * 2026-12-29): yes, notify the recipient.
 *
 *  - Native only (Expo tokens, users/{uid}.expoPushTokens via expoPush.ts):
 *    the web app has no Mes amis page to open.
 *  - Opt-out like every other server sender: users/{uid}/settings/notifications
 *    .friendUpdates === false skips it; absent means on. There are no quiet
 *    hours anywhere in the app today, so none are applied here.
 *  - Copy in tu, FR or Kreyòl from the recipient's language.
 *  - Tap → edlight://amis (App.tsx's notification handler opens `data.url`).
 *  - At most one push per sender → recipient per kind per 24 h
 *    (friendPushLog/{from_to_kind}, server only), so send / cancel / send
 *    again cannot flood anyone.
 * Never throws: the request already succeeded.
 */
import type { Firestore } from 'firebase-admin/firestore';
import { sendExpoPushToUser, type ExpoPushMessage } from './expoPush';
import { cardSources, type FriendEvent, type FriendNotifier } from './friends';

export const FRIEND_PUSH_WINDOW_MS = 24 * 60 * 60 * 1000;
export const FRIENDS_DEEP_LINK = 'edlight://amis';

export function friendPushCopy(kind: FriendEvent['kind'], alias: string | null, ht: boolean): { title: string; body: string } {
  const who = alias || (ht ? 'Yon elèv' : 'Un élève');
  if (kind === 'request') {
    return ht
      ? { title: 'Nouvo demann zanmi', body: `${who} vle vin zanmi ou sou EdLight.` }
      : { title: 'Nouvelle demande d’ami', body: `${who} veut être ton ami sur EdLight.` };
  }
  return ht
    ? { title: `${who} aksepte demann ou`, body: 'Nou se zanmi kounye a. Voye yon defi ba li.' }
    : { title: `${who} a accepté ta demande`, body: 'Vous êtes amis maintenant. Lance-lui un défi.' };
}

type Sender = (uid: string, message: ExpoPushMessage) => Promise<unknown>;

export function friendNotifier(db: Firestore, now: () => number = Date.now, send: Sender = sendExpoPushToUser): FriendNotifier {
  return async (e: FriendEvent) => {
    try {
      const logRef = db.doc(`friendPushLog/${e.from}_${e.to}_${e.kind}`);
      const [user, prefs, log] = await db.getAll(
        db.doc(`users/${e.to}`),
        db.doc(`users/${e.to}/settings/notifications`),
        logRef,
      );
      const settings = (prefs.exists ? prefs.data() : null) ?? {};
      if (settings.friendUpdates === false) return;
      const t = now();
      if (log.exists && t - (Number(log.data()?.at) || 0) < FRIEND_PUSH_WINDOW_MS) return;
      const u = user.data() ?? {};
      const tokens = Array.isArray(u.expoPushTokens) ? u.expoPushTokens : [];
      if (!tokens.length) return;
      const ht = (settings.language || u.prefs?.language || u.language) === 'ht';
      const alias = (await cardSources(db, [e.from])).get(e.from)?.card.alias ?? null;
      // Log first: a slow or failed send still counts toward the daily cap.
      await logRef.set({ from: e.from, to: e.to, kind: e.kind, at: t });
      await send(e.to, { ...friendPushCopy(e.kind, alias, ht), data: { type: 'friends', event: e.kind, url: FRIENDS_DEEP_LINK } });
    } catch (err) {
      console.warn('[friends] push failed', (err as Error)?.name ?? 'Error');
    }
  };
}
