/**
 * friendsService — the app's client for POST /api/friends ("Mes amis").
 * Every write is server-authoritative (api/_lib/friends.ts); the caller's
 * identity is the Firebase ID token, never a field in the body.
 */
import { Share } from 'react-native';
import { friendLink, type BlockedEntry, type FriendsOverview, type FriendSuggestion, type InvitePolicy, type PublicFriendCard, type SendOutcome, type FriendVia } from '../../../shared/friends';
import { auth } from './firebase';
import { trackEvent } from './telemetry';

export const FRIENDS_URL = 'https://academy.edlight.org/api/friends';

export type Relation = 'friend' | 'outgoing' | 'incoming' | 'none';
export type FoundStudent = PublicFriendCard & { relation: Relation; canInvite: boolean; blockedByMe?: true };
export type ContactMatch = PublicFriendCard & { relation: Relation };

export class FriendsRequestError extends Error {
  constructor(public code: string) { super(code); }
}

export async function friendsRequest<T = any>(action: string, payload: Record<string, unknown> = {}): Promise<T> {
  const user = auth.currentUser;
  if (!user) throw new FriendsRequestError('signed_out');
  const token = await user.getIdToken();
  let res: Response;
  try {
    res = await fetch(FRIENDS_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'application/json', Authorization: `Bearer ${token}` },
      body: JSON.stringify({ ...payload, action }),
    });
  } catch {
    throw new FriendsRequestError('offline');
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new FriendsRequestError(typeof data?.error === 'string' ? data.error : `http_${res.status}`);
  return data as T;
}

export const getFriendsOverview = () => friendsRequest<FriendsOverview>('overview');
export const getFriendSuggestions = () => friendsRequest<{ suggestions: FriendSuggestion[] }>('suggestions');
export const findFriendByCode = (code: string) => friendsRequest<{ match: FoundStudent | null; self?: boolean }>('find', { code });
export const sendFriendRequest = (uid: string, via: FriendVia) => friendsRequest<{ outcome: SendOutcome }>('send', { uid, via });
export const answerFriendRequest = (id: string, accept: boolean) => friendsRequest<{ ok: true }>(accept ? 'accept' : 'decline', { id });
export const cancelFriendRequest = (id: string) => friendsRequest<{ ok: true }>('cancel', { id });
export const removeFriend = (uid: string) => friendsRequest<{ ok: true }>('remove', { uid });
export const blockStudent = (uid: string) => friendsRequest<{ ok: true }>('block', { uid });
export const unblockStudent = (uid: string) => friendsRequest<{ ok: true }>('unblock', { uid });
export const getBlockedStudents = () => friendsRequest<{ blocked: BlockedEntry[] }>('blocked');
export const matchContactHashes = (hashes: string[]) => friendsRequest<{ matches: ContactMatch[] }>('contacts', { hashes });
export const saveFriendsSettings = (patch: { whoCanInvite?: InvitePolicy; findableByContact?: boolean }) =>
  friendsRequest<FriendsOverview['settings']>('settings', patch);

/** The invite sentence: the code first (it works even if the link doesn't open the app). */
export function friendInviteMessage(code: string, lang: 'fr' | 'ht'): string {
  return lang === 'ht'
    ? `Ajoute m kòm zanmi sou EdLight Academy ak kòd mwen an : ${code}\n${friendLink(code)}`
    : `Ajoute-moi comme ami sur EdLight Academy avec mon code : ${code}\n${friendLink(code)}`;
}

export async function shareFriendInvite(code: string, lang: 'fr' | 'ht'): Promise<boolean> {
  try {
    const r = await Share.share({ message: friendInviteMessage(code, lang) });
    if (r.action === Share.sharedAction) trackEvent('friends_invite_shared');
    return r.action === Share.sharedAction;
  } catch {
    return false;
  }
}

/** A readable message for an API error code (tu voice). */
export function friendsErrorText(code: string, t: (fr: string, ht: string) => string): string {
  switch (code) {
    case 'not_accepting': return t('Cette personne n’accepte pas d’invitations.', 'Moun sa a pa aksepte envitasyon.');
    case 'limit': return t('Tu as atteint la limite d’invitations. Réessaie plus tard.', 'Ou rive nan limit envitasyon yo. Eseye pita.');
    case 'rate_limit': return t('Trop d’essais. Réessaie dans un moment.', 'Twòp esè. Eseye ankò pita.');
    case 'offline': return t('Pas de connexion. Réessaie quand tu es en ligne.', 'Pa gen koneksyon. Eseye lè w sou entènèt.');
    case 'blocked': return t('Tu as bloqué cette personne. Débloque-la dans Réglages › Confidentialité.', 'Ou bloke moun sa a. Debloke l nan Paramèt › Konfidansyalite.');
    case 'not_found': return t('Introuvable.', 'Nou pa jwenn li.');
    default: return t('Ça n’a pas marché. Réessaie.', 'Sa pa mache. Eseye ankò.');
  }
}
