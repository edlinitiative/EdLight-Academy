/**
 * Vercel serverless function: POST /api/friends — "Mes amis".
 * ────────────────────────────────────────────────────────────
 * One endpoint, an `action` per call (same shape as api/classes.ts). The uid is
 * ALWAYS the verified ID token's; a uid in the body only ever names the OTHER
 * student. Logic and the privacy model: api/_lib/friends.ts + shared/friends.ts.
 *
 *   overview                       → { code, friends, incoming, outgoing, settings }
 *   find        { code }           → { match | null, self? }   exact friend code only
 *   send        { uid, via? }      → { outcome: sent | accepted | already_friends | self }
 *   accept | decline { id }        → { ok }
 *   cancel      { id }             → { ok }
 *   remove      { uid }            → { ok }
 *   suggestions                    → { suggestions }
 *   contacts    { hashes: string[] } → { matches }   hashes never stored
 *   settings    { whoCanInvite?, findableByContact? } → settings
 *   block       { uid, code? }     → { ok }   ends friendship + requests both ways; `code` = the
 *                                            friend code they found the student by (card snapshot)
 *   unblock     { uid }            → { ok }
 *   blocked                        → { blocked }   Réglages › Bloqués
 *
 * send / accept push the other student (api/_lib/friendsNotify.ts).
 *
 * Errors: 400 invalid_input, 404 not_found, 403 not_accepting | blocked, 409 limit,
 * 429 rate_limit, 503 unavailable.
 */
import type { VercelRequest, VercelResponse } from '@vercel/node';
import { getAuthAdmin, getDb } from './_lib/firebaseAdmin';
import { requireAuth } from './_lib/requireAuth';
import { checkRateLimit } from './_lib/rateLimit';
import {
  FriendsError, blockStudent, cancel, findByCode, listBlocked, matchContacts, overview, removeFriend, respond,
  sendRequest, suggestions, unblockStudent, updateSettings,
} from './_lib/friends';
import { friendNotifier } from './_lib/friendsNotify';

const READS = new Set(['overview', 'suggestions', 'blocked']);

function bucket(action: string): string {
  if (READS.has(action)) return 'friends-read';
  if (action === 'find') return 'friends-find';
  if (action === 'contacts') return 'friends-contacts';
  return 'friends-write';
}

export default async function handler(req: VercelRequest, res: VercelResponse) {
  res.setHeader('Cache-Control', 'private, no-store');
  if (req.method !== 'POST') { res.status(405).json({ error: 'method_not_allowed' }); return; }
  const uid = await requireAuth(req, res);
  if (!uid) return;
  try {
    const body = (typeof req.body === 'string' ? JSON.parse(req.body) : req.body) || {};
    const action = typeof body.action === 'string' ? body.action.slice(0, 20) : '';
    if (!(await checkRateLimit(uid, bucket(action))).allowed) {
      res.status(429).json({ error: 'rate_limit' }); return;
    }
    const db = getDb(), now = Date.now();
    let out: unknown;
    switch (action) {
      case 'overview': out = await overview(db, uid, now); break;
      case 'find': out = await findByCode(db, uid, body.code, now); break;
      case 'send': out = await sendRequest(db, uid, body.uid, body.via, now, friendNotifier(db)); break;
      case 'accept': out = await respond(db, uid, body.id, true, now, friendNotifier(db)); break;
      case 'decline': out = await respond(db, uid, body.id, false, now); break;
      case 'cancel': out = await cancel(db, uid, body.id); break;
      case 'remove': out = await removeFriend(db, uid, body.uid); break;
      case 'suggestions': out = await suggestions(db, uid, now); break;
      case 'block': out = await blockStudent(db, uid, body.uid, now, body.code); break;
      case 'unblock': out = await unblockStudent(db, uid, body.uid); break;
      case 'blocked': out = await listBlocked(db, uid); break;
      case 'contacts': out = await matchContacts(db, uid, body.hashes, now); break;
      case 'settings':
        out = await updateSettings(db, uid, body, now, async () => {
          const u = await getAuthAdmin().getUser(uid);
          return { email: u.email ?? null, emailVerified: u.emailVerified === true, phoneNumber: u.phoneNumber ?? null };
        });
        break;
      default: throw new FriendsError('invalid_input');
    }
    res.status(200).json(out);
  } catch (err) {
    if (err instanceof FriendsError) {
      const status = err.code === 'not_found' ? 404 : err.code === 'not_accepting' || err.code === 'forbidden' || err.code === 'blocked' ? 403 : err.code === 'limit' ? 409 : 400;
      res.status(status).json({ error: err.code });
    } else if (err instanceof SyntaxError) res.status(400).json({ error: 'invalid_input' });
    else { console.error('[friends] request failed'); res.status(503).json({ error: 'unavailable' }); }
  }
}
