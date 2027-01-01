import React, { useCallback, useEffect, useState } from 'react';
import { ArrowLeft, MessageCircle } from '../../components/icons';
import {
  collection, getDocs, query, orderBy, limit as fbLimit, startAfter,
  type QueryDocumentSnapshot, type DocumentData, type QueryConstraint,
} from 'firebase/firestore';
import { auth, db } from '../../services/firebase';
import InstructionRenderer from '../../components/InstructionRenderer';

/**
 * AdminSandra — read-only browser for Sandra chatbot conversations.
 *
 * Lists `chatConversations` docs (most recent activity first, cursor-paginated
 * 25 per page) and shows a selected conversation as an in-page transcript with
 * chat bubbles (Sandra left, student right). Renders inside AdminLayout's
 * <Outlet> (no chrome of its own). French hardcoded like the other admin pages.
 */

const PAGE_SIZE = 25;

interface ChatMessage {
  role?: string; // 'user' | 'assistant'
  text?: string;
  ts?: any;
  /** Written by api/chat.ts. Absent on messages predating that change. */
  kbHits?: number;
  kbError?: boolean;
  /** Server-side tools Sandra ran for this reply. `error` only when ok is false. */
  toolCalls?: Array<{ name?: string; ok?: boolean; error?: string }>;
}

interface ChatConversation {
  id: string;
  uid?: string;
  studentName?: string;
  studentEmail?: string;
  startedAt?: any;
  lastMessageAt?: any;
  messageCount?: number;
  lang?: string;
  firstPage?: string;
  messages?: ChatMessage[];
  [k: string]: any;
}

/** Coerce a Firestore Timestamp | ISO string | ms number into a Date. */
function toDate(value: any): Date | null {
  if (value == null || value === '') return null;
  let date: Date | null = null;
  if (typeof value?.toDate === 'function') {
    date = value.toDate();
  } else if (typeof value === 'object' && typeof value.seconds === 'number') {
    date = new Date(value.seconds * 1000);
  } else if (typeof value === 'number') {
    date = new Date(value);
  } else if (typeof value === 'string') {
    const parsed = new Date(value);
    date = Number.isNaN(parsed.getTime()) ? null : parsed;
  }
  return date && !Number.isNaN(date.getTime()) ? date : null;
}

function formatDate(value: any): string {
  const date = toDate(value);
  return date ? date.toLocaleDateString('fr-FR') : '—';
}

function formatDateTime(value: any): string {
  const date = toDate(value);
  return date
    ? date.toLocaleString('fr-FR', { dateStyle: 'short', timeStyle: 'short' })
    : '—';
}

function langLabel(lang?: string): string {
  if (lang === 'ht') return 'Créole';
  if (lang === 'fr') return 'Français';
  return lang || '—';
}

interface SandraReport {
  id: string;
  uid?: string;
  replyText?: string;
  prompt?: string;
  verified?: boolean;
  createdAt?: number | null;
}

/** Replies students flagged with "Signaler" (api/sandra-safety, admin GET). */
function SandraReports() {
  const [reports, setReports] = useState<SandraReport[] | null>(null);
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        const token = await auth.currentUser?.getIdToken();
        const res = await fetch('/api/sandra-safety', { headers: { Authorization: `Bearer ${token}` } });
        if (!res.ok) throw new Error(String(res.status));
        const data = await res.json();
        if (alive) setReports(Array.isArray(data?.reports) ? data.reports : []);
      } catch {
        if (alive) setFailed(true);
      }
    })();
    return () => { alive = false; };
  }, []);

  return (
    <div className="admin-card" style={{ padding: 20, marginBottom: 16 }}>
      <h2 style={{ fontSize: 16, margin: '0 0 8px' }}>
        Réponses signalées{reports ? ` (${reports.length})` : ''}
      </h2>
      {failed ? (
        <div className="admin-empty">Impossible de charger les signalements.</div>
      ) : !reports ? (
        <div className="admin-empty">Chargement…</div>
      ) : reports.length === 0 ? (
        <div className="admin-empty">Aucun signalement.</div>
      ) : (
        reports.map((r) => (
          <details key={r.id} style={{ borderTop: '1px solid var(--asb-line)', padding: '8px 0' }}>
            <summary>
              {formatDateTime(r.createdAt)} · {(r.replyText || '').slice(0, 80)}
            </summary>
            <div style={{ fontSize: 13, marginTop: 8, whiteSpace: 'pre-wrap', overflowWrap: 'anywhere' }}>
              <p>Élève : {r.uid}</p>
              {r.prompt ? <p>Question : {r.prompt}</p> : null}
              <p>Réponse : {r.replyText}</p>
              {r.verified ? null : <p>Texte envoyé par l'appareil, non retrouvé dans la conversation.</p>}
            </div>
          </details>
        ))
      )}
    </div>
  );
}

export default function AdminSandra() {
  const [conversations, setConversations] = useState<ChatConversation[]>([]);
  const [loading, setLoading] = useState(true);
  const [loadingMore, setLoadingMore] = useState(false);
  const [hasMore, setHasMore] = useState(false);
  const [cursor, setCursor] = useState<QueryDocumentSnapshot<DocumentData> | null>(null);
  const [selected, setSelected] = useState<ChatConversation | null>(null);

  const loadPage = useCallback(
    async (after: QueryDocumentSnapshot<DocumentData> | null) => {
      const ref = collection(db, 'chatConversations');
      const constraints: QueryConstraint[] = [orderBy('lastMessageAt', 'desc')];
      if (after) constraints.push(startAfter(after));
      constraints.push(fbLimit(PAGE_SIZE));
      let snap;
      try {
        snap = await getDocs(query(ref, ...constraints));
      } catch {
        // Some docs may lack lastMessageAt → fall back to an unordered read.
        snap = await getDocs(
          query(ref, ...(after ? [startAfter(after)] : []), fbLimit(PAGE_SIZE)),
        );
      }
      const rows = snap.docs
        .map((d) => ({ id: d.id, ...d.data() } as ChatConversation))
        // Belt-and-braces: hide legacy empty shells (a failed first LLM call
        // used to leave a 0-message conversation doc behind). A row survives
        // only if its effective message count — messageCount, falling back to
        // messages.length when the field is missing — is > 0.
        .filter((c) => {
          const count = typeof c.messageCount === 'number' ? c.messageCount : (c.messages?.length ?? 0);
          return count > 0;
        });
      setConversations((prev) => (after ? [...prev, ...rows] : rows));
      setCursor(snap.docs.length > 0 ? snap.docs[snap.docs.length - 1] : null);
      setHasMore(snap.docs.length === PAGE_SIZE);
    },
    [],
  );

  useEffect(() => {
    let alive = true;
    (async () => {
      try {
        await loadPage(null);
      } catch (err) {
        console.error('[AdminSandra] Failed to load conversations:', err);
      } finally {
        if (alive) setLoading(false);
      }
    })();
    return () => {
      alive = false;
    };
  }, [loadPage]);

  async function handleLoadMore() {
    if (!cursor || loadingMore) return;
    setLoadingMore(true);
    try {
      await loadPage(cursor);
    } catch (err) {
      console.error('[AdminSandra] Failed to load more conversations:', err);
    } finally {
      setLoadingMore(false);
    }
  }

  // ---- Transcript view (in-page; the loaded list stays mounted in state) ----
  if (selected) {
    const messages = Array.isArray(selected.messages) ? selected.messages : [];
    return (
      <div>
        <div className="admin-page__head">
          <div className="admin-page__eyebrow">
            <MessageCircle size={13} aria-hidden="true" /> SANDRA
          </div>
          <h1 className="admin-page__title">
            {selected.studentName || selected.studentEmail || selected.uid || 'Élève'}
          </h1>
          <p className="admin-page__subtitle">
            {selected.studentEmail ? `${selected.studentEmail} · ` : ''}
            {langLabel(selected.lang)} · Début&nbsp;: {formatDateTime(selected.startedAt)} ·{' '}
            {selected.messageCount ?? messages.length} message
            {(selected.messageCount ?? messages.length) > 1 ? 's' : ''}
          </p>
        </div>

        <div style={{ marginBottom: 16 }}>
          <button
            type="button"
            className="admin-btn admin-btn--ghost"
            onClick={() => setSelected(null)}
          >
            <ArrowLeft size={14} aria-hidden="true" style={{ verticalAlign: -2, marginRight: 6 }} />
            Retour aux conversations
          </button>
        </div>

        <div className="admin-card" style={{ padding: 20 }}>
          {messages.length === 0 ? (
            <div className="admin-empty">Aucun message dans cette conversation.</div>
          ) : (
            <div style={{ display: 'flex', flexDirection: 'column', gap: 14 }}>
              {messages.map((m, i) => {
                const isStudent = m.role === 'user';
                return (
                  <div
                    key={i}
                    style={{
                      display: 'flex',
                      flexDirection: 'column',
                      alignItems: isStudent ? 'flex-end' : 'flex-start',
                    }}
                  >
                    <div
                      style={{
                        maxWidth: 'min(72%, 560px)',
                        padding: '10px 14px',
                        borderRadius: isStudent ? '16px 16px 4px 16px' : '16px 16px 16px 4px',
                        fontSize: 14,
                        lineHeight: 1.5,
                        // Students' own text stays plain; Sandra's is markdown.
                        whiteSpace: isStudent ? 'pre-wrap' : 'normal',
                        overflowWrap: 'anywhere',
                        border: '1px solid var(--asb-line)',
                        background: isStudent
                          ? 'color-mix(in srgb, var(--asb-accent) 10%, transparent)'
                          : 'var(--asb-bg)',
                      }}
                    >
                      {/* Sandra is INSTRUCTED to write markdown — sandraPrompt.ts
                          tells her to emit links as [Titre](/exams/...) because
                          "ils sont cliquables dans le chat". That is true in the
                          student widget, which renders through InstructionRenderer,
                          but this admin view showed the raw source: literal
                          asterisks, hashes and bracketed link syntax. Reviewing
                          Sandra's answers meant reading them in a format no
                          student ever sees. Same renderer as the widget, so what
                          is reviewed here is what was delivered. */}
                      {isStudent ? (m.text || '') : <InstructionRenderer text={m.text || ''} />}
                    </div>
                    {/* Tool activity was stored but never shown, so a reply that
                        apologised for a "souci technique" looked identical to one
                        that simply chatted — the failure was only visible by
                        reading Firestore directly. */}
                    {!isStudent && (m.toolCalls || []).length > 0 && (
                      <div style={{ marginTop: 6, display: 'flex', flexWrap: 'wrap', gap: 6 }}>
                        {(m.toolCalls || []).map((tc, ti) => (
                          <span
                            key={ti}
                            title={tc.error || (tc.ok ? 'Exécuté avec succès.' : 'Échec, sans détail enregistré.')}
                            style={{
                              fontSize: 11,
                              padding: '2px 7px',
                              borderRadius: 999,
                              border: '1px solid var(--asb-line)',
                              color: tc.ok ? 'var(--asb-muted)' : '#b91c1c',
                              background: tc.ok ? 'transparent' : 'rgba(185, 28, 28, 0.08)',
                            }}
                          >
                            {tc.ok ? '⚙' : '⚠'} {tc.name}
                            {tc.error ? ` — ${tc.error}` : ''}
                          </span>
                        ))}
                      </div>
                    )}
                    <div
                      style={{
                        marginTop: 4,
                        fontSize: 11,
                        color: 'var(--asb-muted)',
                      }}
                    >
                      {isStudent ? 'Élève' : 'Sandra'}
                      {toDate(m.ts) ? ` · ${formatDateTime(m.ts)}` : ''}
                      {/* Whether the answer was grounded in the knowledge base.
                          Retrieval degrades silently server-side, so without
                          this an answer Sandra improvised reads exactly like
                          one she sourced. Older messages have no kbHits field
                          at all — show nothing rather than a misleading zero. */}
                      {!isStudent && typeof m.kbHits === 'number' && (
                        <span
                          style={{ marginLeft: 6, color: m.kbHits > 0 ? undefined : 'var(--asb-warn, #b45309)' }}
                          title={
                            m.kbError
                              ? "La recherche dans la base de connaissances a échoué — réponse non sourcée."
                              : m.kbHits > 0
                                ? `${m.kbHits} extrait(s) du programme ont servi de source.`
                                : "Aucun extrait du programme ne correspondait — réponse de culture générale."
                          }
                        >
                          · {m.kbError ? 'KB en erreur' : `${m.kbHits} source${m.kbHits === 1 ? '' : 's'}`}
                        </span>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      </div>
    );
  }

  // ---- List view ----
  return (
    <div>
      <div className="admin-page__head">
        <div className="admin-page__eyebrow">
          <MessageCircle size={13} aria-hidden="true" /> SANDRA
        </div>
        <h1 className="admin-page__title">Conversations Sandra</h1>
        <p className="admin-page__subtitle">
          {loading
            ? 'Chargement…'
            : `${conversations.length} conversation${conversations.length > 1 ? 's' : ''} chargée${conversations.length > 1 ? 's' : ''}${hasMore ? ' (plus disponibles)' : ''}`}
        </p>
      </div>

      <SandraReports />

      <div className="admin-card">
        {loading ? (
          <div className="admin-empty">Chargement des conversations…</div>
        ) : conversations.length === 0 ? (
          <div className="admin-empty">Aucune conversation pour l'instant.</div>
        ) : (
          <div className="admin-table__scroll">
            <table className="admin-table">
              <thead>
                <tr>
                  <th>Élève</th>
                  <th>Début</th>
                  <th>Dernière activité</th>
                  <th>Messages</th>
                  <th>Langue</th>
                </tr>
              </thead>
              <tbody>
                {conversations.map((c) => (
                  <tr
                    key={c.id}
                    onClick={() => setSelected(c)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter' || e.key === ' ') {
                        e.preventDefault();
                        setSelected(c);
                      }
                    }}
                    tabIndex={0}
                    role="button"
                    aria-label={`Voir la conversation de ${c.studentName || c.studentEmail || c.uid || 'élève inconnu'}`}
                    style={{ cursor: 'pointer' }}
                  >
                    <td>
                      <div style={{ fontWeight: 600 }}>{c.studentName || '—'}</div>
                      {c.studentEmail && (
                        <div style={{ fontSize: 12, color: 'var(--asb-muted)' }}>{c.studentEmail}</div>
                      )}
                    </td>
                    <td>{formatDate(c.startedAt)}</td>
                    <td>{formatDateTime(c.lastMessageAt)}</td>
                    <td>{typeof c.messageCount === 'number' ? c.messageCount : (c.messages?.length ?? '—')}</td>
                    <td>
                      <span className="admin-role-pill">{langLabel(c.lang)}</span>
                    </td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {!loading && hasMore && (
        <div style={{ marginTop: 16, textAlign: 'center' }}>
          <button
            type="button"
            className="admin-btn admin-btn--ghost"
            onClick={handleLoadMore}
            disabled={loadingMore}
          >
            {loadingMore ? 'Chargement…' : 'Charger plus'}
          </button>
        </div>
      )}
    </div>
  );
}
