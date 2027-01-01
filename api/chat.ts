import type { VercelRequest, VercelResponse } from '@vercel/node';
import { FieldValue } from 'firebase-admin/firestore';
import { requireAuth } from './_lib/requireAuth';
import { checkRateLimit } from './_lib/rateLimit';
import { chatText, chatWithTools, embed, resolveLLMConfig, LLMError, type ToolCallRecord } from './_lib/llm';
import {
  buildCanonicalExplainPrompt,
  buildSandraSystemPrompt,
  SANDRA_LIMITS,
  type KbChunk,
  type PageContext,
  type StudentContext,
} from './_lib/sandraPrompt';
import { SANDRA_TOOL_DEFS, createToolExecutor } from './_lib/sandraTools';
import { getDb } from './_lib/firebaseAdmin';
import { sanitizeQuestionContext, type QuestionContext } from '../shared/explainContext';
import { examFetcher, gateQuestionContext } from './_lib/explainGate';
import { findOpenAssessment, LOCK_MESSAGE, type LockKind } from './_lib/assessmentLock';
import {
  explanationKey,
  getExplanation,
  recordExplanationUse,
  storeCandidate,
  type ExplanationDoc,
} from './_lib/explanationCache';

/**
 * POST /api/chat
 *
 * Sandra — the student-facing AI tutor. Grounds every answer in the
 * `sandraKb` knowledge base (Firestore vector search) and persists the full
 * conversation server-side to `chatConversations` (clients have no write
 * access — see firestore.rules).
 *
 * Body: {
 *   conversationId?: string,          // reuse an open conversation (must belong to caller)
 *   message: string,                  // non-empty, ≤ SANDRA_LIMITS.maxMessageChars
 *   lang?: 'fr' | 'ht',               // UI language (default 'fr')
 *   page?: { path?, courseId?, lessonId? },
 *   questionContext?: QuestionContext, // "Explique-moi" on a missed question
 *                                      // (shared/explainContext.ts), sanitized here
 *   clientMessageId?: string,         // retry key (S-2), [A-Za-z0-9_-]{8,64}
 * }
 *
 * Retries (S-2): a client that lost the response resends the same
 * `clientMessageId`. If that message was already answered, the stored reply is
 * returned (`duplicate: true`) and the LLM is not called again, so a retry never
 * duplicates the exchange. For a FIRST message the conversation id is derived
 * from (uid, clientMessageId), so a retry that never learned the id still finds
 * the conversation the first attempt created instead of starting an orphan.
 *
 * 200 → { reply, conversationId, remaining }
 * 200 → { reply, conversationId, remaining, explanation: { id, reviewed: true } }
 *        (an admin-approved explanation answered the first Explique-moi turn,
 *        no LLM call; the client offers "Utile / Pas utile" on that reply)
 * 200 → { conversationFull: true, conversationId, remaining }   (cap reached, LLM not called)
 * 200 → { reply, conversationId, remaining, blocked: 'exam' | 'competition' }
 *        (an exam or a game is open: a short FR/HT notice as the reply, so
 *        older clients show it too; no LLM call, nothing stored, no quota used)
 * 400 / 401 / 403 / 405 / 429 / 502 / 503 on the corresponding failures.
 */

interface ChatBody {
  conversationId?: string;
  message?: string;
  lang?: string;
  page?: { path?: string; courseId?: string; lessonId?: string };
  studentContext?: { grade?: unknown; track?: unknown; level?: unknown };
  questionContext?: unknown;
  clientMessageId?: unknown;
}

interface StoredMessage {
  role: 'user' | 'assistant';
  text: string;
  ts: number;
  /** Present only on assistant messages produced with tool executions. */
  toolCalls?: ToolCallRecord[];
  /**
   * How many KB chunks grounded this answer. Recorded because retrieval
   * degrades silently — see retrieveChunks — so an ungrounded answer is
   * indistinguishable from a grounded one in the admin transcript browser
   * unless we write the count down at the time. 0 with kbError means
   * retrieval broke; 0 without means the KB simply had no match.
   */
  kbHits?: number;
  /** Set only when retrieval threw — the KB index or embedding key is broken. */
  kbError?: true;
  /**
   * On a user message sent from "Explique-moi": where it came from and which
   * question, ids only (the texts are in the message's own system context and
   * not worth duplicating). Lets the admin transcript browser and the success
   * metric join an explanation to the question it was about.
   */
  explain?: { surface: string; questionId?: string; examId?: string; status?: string; gate?: string };
  /** The client's retry key, on user messages (S-2). */
  cid?: string;
  /** On an assistant message answered from an approved explanation (no LLM call). */
  explanationId?: string;
}

const CLIENT_MESSAGE_ID_RE = /^[A-Za-z0-9_-]{8,64}$/;

/**
 * The stored reply to the user message carrying `cid`, if that exchange was
 * already persisted (both turns are written by one update, user then assistant).
 */
export function findAnsweredExchange(history: StoredMessage[], cid: string): string | null {
  for (let i = 0; i < history.length - 1; i += 1) {
    if (history[i]?.role === 'user' && history[i]?.cid === cid && history[i + 1]?.role === 'assistant') {
      return history[i + 1].text;
    }
  }
  return null;
}

const CHAT_LIMIT_MAX = 30; // mirrors LIMITS['chat'] in _lib/rateLimit.ts

/*
  Trusted origin for server-side fetches of our own public files (the exam
  catalog). Derived from configured env — NEVER from req.headers.host, which is
  client-controlled and would let a caller point Sandra's tools at any host.

  This used to fall back to VERCEL_URL and that was BROKEN in production.
  VERCEL_URL is the per-deployment hostname, and every deployment URL on this
  project sits behind Vercel Authentication: fetching
  https://<deployment>/exam_catalog_index.json answers 302 to a Vercel SSO
  page, while the same path on academy.edlight.org answers 200 with the JSON.
  Since no PUBLIC_ORIGIN is configured, fetchCatalog was hitting the auth wall,
  so every question that needed the exam catalog failed with "Catalogue
  d'examens indisponible" — a whole tool quietly dead, and invisible because
  Sandra just answered without it.

  Shared with the health monitor rather than duplicated, so the two cannot
  drift and the choice of host is tested in one place.
*/
import { resolveOrigin } from './_lib/sandraProbes';

function sanitizePage(raw: ChatBody['page']): PageContext | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const page: PageContext = {};
  if (typeof raw.path === 'string' && raw.path) page.path = raw.path.slice(0, 200);
  if (typeof raw.courseId === 'string' && raw.courseId) page.courseId = raw.courseId.slice(0, 100);
  if (typeof raw.lessonId === 'string' && raw.lessonId) page.lessonId = raw.lessonId.slice(0, 100);
  return page.path || page.courseId || page.lessonId ? page : undefined;
}

/**
 * Sanitize the client-supplied learner profile. Untrusted input: cap the free
 * text and only accept a finite numeric level. Returns undefined when nothing
 * usable is present so the prompt builder simply omits the section.
 */
function sanitizeStudent(raw: ChatBody['studentContext']): StudentContext | undefined {
  if (!raw || typeof raw !== 'object') return undefined;
  const student: StudentContext = {};
  if (typeof raw.grade === 'string' && raw.grade.trim()) student.grade = raw.grade.trim().slice(0, 40);
  if (typeof raw.track === 'string' && raw.track.trim()) student.track = raw.track.trim().slice(0, 40);
  if (typeof raw.level === 'number' && Number.isFinite(raw.level)) student.level = raw.level;
  return student.grade || student.track || student.level != null ? student : undefined;
}

/**
 * Retrieve the top-K KB chunks for the question. Prefers same-course chunks
 * when the student is on a course page; falls back to an unfiltered query
 * when the filtered one returns fewer than 3 hits. Any failure (missing
 * index, embedding error…) degrades to no grounding — Sandra still answers.
 */
async function retrieveChunks(
  db: FirebaseFirestore.Firestore,
  message: string,
  page: PageContext | undefined,
): Promise<{ chunks: KbChunk[]; failed: boolean }> {
  try {
    const [qVec] = await embed([message.slice(0, 2000)]);
    const queryVector = FieldValue.vector(qVec);
    const base = db.collection('sandraKb');

    const nearest = (query: FirebaseFirestore.Query) =>
      query
        .findNearest({
          vectorField: 'embedding',
          queryVector,
          limit: SANDRA_LIMITS.topK,
          distanceMeasure: 'COSINE',
        })
        .get();

    let snap = page?.courseId
      ? await nearest(base.where('courseId', '==', page.courseId))
      : await nearest(base);
    if (page?.courseId && snap.docs.length < 3) {
      snap = await nearest(base); // too few same-course hits — widen to the whole KB
    }

    // Annotated because the result is no longer returned directly: without a
    // contextual type, `type` widens from KbChunk's literal union to string.
    const chunks: KbChunk[] = snap.docs.map((doc) => {
      const data = doc.data() as Partial<KbChunk>;
      return {
        text: data.text || '',
        courseId: data.courseId || '',
        level: data.level || '',
        subject: data.subject || '',
        type: data.type === 'quiz' || data.type === 'exam' ? data.type : 'lesson',
        sourceId: data.sourceId || '',
      };
    });
    return { chunks, failed: false };
  } catch (error) {
    console.error('chat: KB retrieval failed, answering ungrounded:', error instanceof Error ? error.message : error);
    return { chunks: [], failed: true };
  }
}

export default async function handler(req: VercelRequest, res: VercelResponse): Promise<void> {
  if (req.method !== 'POST') {
    res.status(405).json({ error: 'Method Not Allowed' });
    return;
  }

  const uid = await requireAuth(req, res);
  if (!uid) return;

  // Before the rate limit: a refusal costs the student nothing. A read failure
  // refuses too (retryable), never answers blind.
  let lock: LockKind | null;
  try {
    lock = await findOpenAssessment(getDb(), uid);
  } catch (error) {
    console.error('chat: assessment check failed:', error instanceof Error ? error.message : error);
    res.status(503).json({ error: 'unavailable', message: 'Sandra est momentanément indisponible. Réessayez dans un instant.' });
    return;
  }
  if (lock) {
    const conversationId = typeof req.body?.conversationId === 'string' ? req.body.conversationId : '';
    res.status(200).json({
      reply: LOCK_MESSAGE[lock][req.body?.lang === 'ht' ? 'ht' : 'fr'],
      conversationId,
      remaining: CHAT_LIMIT_MAX,
      blocked: lock,
    });
    return;
  }

  const { allowed, remaining, resetAt } = await checkRateLimit(uid, 'chat');
  if (!allowed) {
    res.setHeader('X-RateLimit-Limit', String(CHAT_LIMIT_MAX));
    res.setHeader('X-RateLimit-Remaining', '0');
    res.setHeader('Retry-After', String(Math.max(1, Math.ceil((resetAt - Date.now()) / 1000))));
    res.status(429).json({
      error: 'rate_limit_exceeded',
      message: 'Trop de messages envoyés. Réessayez dans une heure.',
    });
    return;
  }
  res.setHeader('X-RateLimit-Remaining', String(remaining));

  const body: ChatBody = req.body || {};
  const message = typeof body.message === 'string' ? body.message.trim() : '';
  if (!message || message.length > SANDRA_LIMITS.maxMessageChars) {
    res.status(400).json({
      error: 'invalid_message',
      message: `Le message doit contenir entre 1 et ${SANDRA_LIMITS.maxMessageChars} caractères.`,
    });
    return;
  }
  const lang: 'fr' | 'ht' = body.lang === 'ht' ? 'ht' : 'fr';
  const clientMessageId =
    typeof body.clientMessageId === 'string' && CLIENT_MESSAGE_ID_RE.test(body.clientMessageId)
      ? body.clientMessageId
      : null;
  const page = sanitizePage(body.page);
  const student = sanitizeStudent(body.studentContext);
  const questionContext: QuestionContext | undefined = sanitizeQuestionContext(body.questionContext);

  try {
    const db = getDb();
    const conversations = db.collection('chatConversations');

    // ── Load or create the conversation (server-side only writes) ──────────
    let convRef: FirebaseFirestore.DocumentReference | null = null;
    let history: StoredMessage[] = [];
    let messageCount = 0;

    if (typeof body.conversationId === 'string' && body.conversationId) {
      const ref = conversations.doc(body.conversationId);
      const snap = await ref.get();
      if (snap.exists) {
        const data = snap.data() || {};
        if (data.uid !== uid) {
          res.status(403).json({
            error: 'forbidden',
            message: 'Cette conversation ne vous appartient pas.',
          });
          return;
        }
        convRef = ref;
        history = Array.isArray(data.messages) ? (data.messages as StoredMessage[]) : [];
        messageCount = typeof data.messageCount === 'number' ? data.messageCount : history.length;
      }
      // Unknown id (e.g. stale sessionStorage) — fall through and start fresh.
    }

    // A first message with a retry key: its conversation id is derived, so a
    // retry that never received the id finds the conversation the first
    // attempt created (no orphan, no second LLM call).
    if (!convRef && clientMessageId) {
      const ref = conversations.doc(`${uid}_${clientMessageId}`);
      const snap = await ref.get();
      if (snap.exists && (snap.data() || {}).uid === uid) {
        const data = snap.data() || {};
        convRef = ref;
        history = Array.isArray(data.messages) ? (data.messages as StoredMessage[]) : [];
        messageCount = typeof data.messageCount === 'number' ? data.messageCount : history.length;
      }
    }

    // Retry of an exchange already answered: return the stored reply.
    if (convRef && clientMessageId) {
      const stored = findAnsweredExchange(history, clientMessageId);
      if (stored !== null) {
        res.status(200).json({ reply: stored, conversationId: convRef.id, remaining, duplicate: true });
        return;
      }
    }

    // Conversation cap reached: tell the widget to start a new one. No LLM call.
    if (convRef && messageCount >= SANDRA_LIMITS.conversationCap) {
      res.status(200).json({ conversationFull: true, conversationId: convRef.id, remaining });
      return;
    }

    // ── Retrieval + generation ──────────────────────────────────────────────
    // NOTE: for a first message, the conversation doc is deliberately NOT
    // created yet — if the LLM call below fails, nothing is persisted, so no
    // empty 0-message shells pollute the admin transcript browser.
    // "Explique-moi I don't get it" says nothing about the topic: search the
    // knowledge base on the question itself instead. The context is
    // client-asserted, so explainGate decides whether the never-reveal rule
    // may be lifted (verified + server copy) or this is hint-only tutoring.
    const gate = questionContext
      ? await gateQuestionContext(questionContext, uid, { db, fetchExam: examFetcher(resolveOrigin()) })
      : undefined;

    // Reviewed explanation cache (api/_lib/explanationCache.ts). ONLY a request
    // the gate verified carries a cacheRef, and only the first turn of an
    // Explique-moi conversation is answered from it: follow-ups go to the LLM,
    // which sees the approved text in the history and continues from it.
    const cacheKey = gate?.verified && gate.cacheRef && gate.explain && history.length === 0
      ? explanationKey(gate.cacheRef, lang)
      : null;
    let cachedDoc: ExplanationDoc | null = null;
    if (cacheKey) {
      try {
        cachedDoc = await getExplanation(db, cacheKey);
      } catch (error) {
        console.warn('chat: explanation cache read failed:', error instanceof Error ? error.message : error);
      }
    }
    const approvedText = cachedDoc?.status === 'approved' && typeof cachedDoc.text === 'string' ? cachedDoc.text.trim() : '';

    let chunks: KbChunk[] = [];
    let kbFailed = false;
    let reply: string;
    let toolCalls: ToolCallRecord[] = [];
    let candidate: Promise<unknown> | null = null;

    if (approvedText) {
      reply = approvedText;
    } else {
      const retrievalQuery = gate ? gate.retrievalQuery : message;
      ({ chunks, failed: kbFailed } = await retrieveChunks(db, retrievalQuery, page));
      const system = buildSandraSystemPrompt({
        lang, page, chunks, student, questionContext: gate?.explain, tutorQuestion: gate?.tutor,
      });
      const llmMessages = [
        ...history.slice(-SANDRA_LIMITS.historyTurns).map((m) => ({
          role: m.role === 'assistant' ? ('assistant' as const) : ('user' as const),
          content: m.text,
        })),
        { role: 'user' as const, content: message },
      ];

      // No doc yet for this verified question × language: write the canonical
      // candidate IN PARALLEL with the student's own reply (no added wait), from
      // the server's copy only. Its failure never affects the student's answer.
      if (cacheKey && !cachedDoc && gate?.explain && gate.cacheRef) {
        const explain = gate.explain;
        const ref = gate.cacheRef;
        const llmConfig = resolveLLMConfig();
        const canonical = buildCanonicalExplainPrompt({ lang, chunks, question: explain });
        candidate = chatText({
          system: canonical.system,
          messages: [{ role: 'user', content: canonical.user }],
          temperature: 0.2,
          maxTokens: 1800,
          config: llmConfig,
        })
          .then((text) => storeCandidate(db, { key: cacheKey, ref, lang, explain, text, model: llmConfig?.label || 'unknown' }))
          .catch((error) => {
            console.warn('chat: explanation candidate failed:', error instanceof Error ? error.message : error);
          });
      }

      try {
        // 900-token default truncates detailed explanations mid-formula; give
        // tutoring answers room to conclude properly. Tools are scoped to the
        // authenticated uid — the model never chooses whose data it reads.
        ({ reply, toolCalls } = await chatWithTools({
          system,
          messages: llmMessages,
          tools: SANDRA_TOOL_DEFS,
          // grade flows through so save_study_plan can build the plan from the
          // student's own exam level instead of defaulting to Terminale papers.
          executeTool: createToolExecutor({ uid, origin: resolveOrigin(), lang, grade: student?.grade }),
          maxTokens: 1800,
          config: resolveLLMConfig(),
        }));
      } catch (error) {
        const detail = error instanceof LLMError ? `${error.provider} ${error.status}` : 'unknown';
        console.error('chat: LLM failed:', detail, error instanceof Error ? error.message : error);
        if (candidate) await candidate;
        res.status(502).json({
          error: 'llm_failed',
          message: 'Sandra est momentanément indisponible. Réessayez dans un instant.',
        });
        return;
      }
      if (candidate) await candidate;
    }

    if (!convRef) {
      // First message and the LLM succeeded: create the shell doc now,
      // denormalizing the student's identity for the admin transcript
      // browser (tolerate a missing users doc).
      let studentName = '';
      let studentEmail = '';
      try {
        const userSnap = await db.collection('users').doc(uid).get();
        const userData = userSnap.exists ? userSnap.data() || {} : {};
        studentName = typeof userData.full_name === 'string' ? userData.full_name : '';
        studentEmail = typeof userData.email === 'string' ? userData.email : '';
      } catch (error) {
        console.warn('chat: could not read users doc for', uid, error instanceof Error ? error.message : error);
      }

      convRef = clientMessageId ? conversations.doc(`${uid}_${clientMessageId}`) : conversations.doc();
      await convRef.set({
        uid,
        studentName,
        studentEmail,
        startedAt: FieldValue.serverTimestamp(),
        lastMessageAt: FieldValue.serverTimestamp(),
        messageCount: 0,
        lang,
        firstPage: page?.path || '',
        // A conversation opened from "Explique-moi" says so at the top level,
        // so the success metric can find them without scanning messages.
        ...(questionContext ? { explainSurface: questionContext.surface } : {}),
        messages: [],
      });
    }

    // ── Persist both turns atomically (one update) ──────────────────────────
    const now = Date.now();
    const userMsg: StoredMessage = { role: 'user', text: message, ts: now, ...(clientMessageId ? { cid: clientMessageId } : {}) };
    if (questionContext) {
      const explain: NonNullable<StoredMessage['explain']> = { surface: questionContext.surface };
      if (questionContext.questionId) explain.questionId = questionContext.questionId;
      if (questionContext.examId) explain.examId = questionContext.examId;
      if (questionContext.status) explain.status = questionContext.status;
      if (gate) explain.gate = gate.reason;
      userMsg.explain = explain;
    }
    const assistantMsg: StoredMessage = {
      role: 'assistant',
      text: reply,
      ts: now + 1,
      kbHits: chunks.length,
    };
    // Firestore rejects undefined fields — only attach the key when tools ran.
    if (toolCalls.length > 0) assistantMsg.toolCalls = toolCalls;
    if (kbFailed) assistantMsg.kbError = true;
    if (approvedText && cacheKey) assistantMsg.explanationId = cacheKey;
    await convRef.update({
      messages: FieldValue.arrayUnion(userMsg, assistantMsg),
      messageCount: FieldValue.increment(2),
      lastMessageAt: FieldValue.serverTimestamp(),
    });

    // A doc that already existed counts this request (a fresh candidate starts at 1).
    if (cacheKey && cachedDoc) await recordExplanationUse(db, cacheKey, !!approvedText);

    res.status(200).json({
      reply,
      conversationId: convRef.id,
      remaining,
      ...(approvedText && cacheKey ? { explanation: { id: cacheKey, reviewed: true } } : {}),
    });
  } catch (error) {
    console.error('chat: unexpected failure:', error instanceof Error ? error.message : error);
    res.status(500).json({
      error: 'internal',
      message: 'Une erreur est survenue. Réessayez dans un instant.',
    });
  }
}
