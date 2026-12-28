/**
 * Exam catalog helpers — mobile version.
 * Exam data is fetched from the EdLight web app (same Firebase project).
 *
 * The monolithic exam_catalog.json (29 MB) is NOT deployed anymore. Like the
 * PWA, we use the slim exam_catalog_index.json (~280 KB of metadata) for
 * browse lists, and tiny per-exam files (/exams/<exam_id>.json, a few KB) when
 * actually taking an exam. The index is cached in AsyncStorage so the browser
 * renders instantly on repeat visits.
 */

import AsyncStorage from '@react-native-async-storage/async-storage';
// A ceiling on every catalog/exam request: RN fetch never times out on its own.
import { fetchWithTimeout } from '../../../shared/fetchWithTimeout';

/**
 * Where exam data comes from, in order. academy.edlight.org (Vercel) is what
 * every web deploy updates; the Firebase Hosting copy was last deployed in
 * Oct 2026 and stayed at 530 papers while the website moved on (audit
 * corrections, new papers, corrigés). It is kept only as a fallback.
 */
export const EXAM_ORIGINS = ['https://academy.edlight.org', 'https://edlight-academy.web.app'] as const;
// v2: drop the stale Firebase-era index on first launch after the update.
const INDEX_CACHE_KEY = 'edlight:examIndex:v2';

/** GET a JSON file from the first origin that answers with JSON. An SPA
 *  fallback (HTML with status 200) or an error moves on to the next one. */
export async function fetchExamJson(path: string): Promise<any | null> {
  let lastErr: unknown = null;
  for (const origin of EXAM_ORIGINS) {
    try {
      const res = await fetchWithTimeout(`${origin}${path}`);
      if (!res.ok) { lastErr = new Error(`HTTP ${res.status}`); continue; }
      const ct = res.headers.get('content-type') || '';
      if (!ct.includes('json')) { lastErr = new Error('not json'); continue; }
      return await res.json();
    } catch (err) {
      lastErr = err;
    }
  }
  if (lastErr) throw lastErr;
  return null;
}
const INDEX_CACHE_TTL = 24 * 60 * 60 * 1000; // 1 day

export function normalizeExamCatalog(data: any): any[] {
  if (Array.isArray(data)) return data;
  if (!data || typeof data !== 'object') return [];
  if (data.exams && Array.isArray(data.exams)) return data.exams;
  const vals = Object.values(data);
  if (vals.length > 0 && Array.isArray(vals[0])) return (vals[0] as any[]);
  return vals.flat() as any[];
}

export function isNumericId(id: any): boolean {
  return /^\d+$/.test(String(id ?? ''));
}

/**
 * Fetch the slim catalog index (metadata for every exam, no questions).
 * This is what browse/list screens should render from.
 */
let inflightIndexRefresh: Promise<any[]> | null = null;

function refreshCatalogIndex(): Promise<any[]> {
  if (!inflightIndexRefresh) {
    inflightIndexRefresh = (async () => {
      const data = normalizeExamCatalog(await fetchExamJson('/exam_catalog_index.json'));
      if (data.length > 0) {
        AsyncStorage.setItem(INDEX_CACHE_KEY, JSON.stringify({ t: Date.now(), data })).catch(() => {});
      }
      return data;
    })().finally(() => { inflightIndexRefresh = null; });
  }
  return inflightIndexRefresh;
}

export async function fetchCatalogIndex(): Promise<any[]> {
  // Serve from cache first (fresh OR stale) so lists render instantly; an
  // expired copy triggers a background refresh for the next read.
  let cached: { t: number; data: any[] } | null = null;
  try {
    const raw = await AsyncStorage.getItem(INDEX_CACHE_KEY);
    if (raw) cached = JSON.parse(raw);
  } catch { /* ignore */ }

  if (cached?.data?.length) {
    if (Date.now() - (cached.t || 0) >= INDEX_CACHE_TTL) refreshCatalogIndex().catch(() => {});
    return cached.data;
  }

  try {
    return await refreshCatalogIndex();
  } catch (err) {
    console.warn('[examCatalog] Could not fetch catalog index:', err);
    return [];
  }
}

/**
 * Back-compat alias: browse screens only need metadata, so the "full catalog"
 * is now the slim index. Questions are loaded per exam via fetchSingleExam.
 */
export async function fetchFullCatalog(): Promise<any[]> {
  return fetchCatalogIndex();
}

// Exam content is static — memoize per session so e.g. the results screen
// doesn't re-download the exam the take screen just fetched.
const examMemo = new Map<string, any>();

// Custom exams ("Créer un examen", utils/customExam.ts) exist only on this
// phone: kept in memory and in AsyncStorage so a resumed draft, the results
// screen and Mes résultats can reopen them after the app restarts. The last
// CUSTOM_KEEP are kept; older ones fall back to the index miss (null).
const CUSTOM_KEY = (id: string) => `edlight:customExam:${id}`;
const CUSTOM_LIST_KEY = 'edlight:customExams';
const CUSTOM_KEEP = 30;

/** Make a generated exam openable by id through fetchSingleExam. */
export async function registerLocalExam(exam: any): Promise<void> {
  const id = String(exam?.exam_id ?? '');
  if (!id) return;
  examMemo.set(id, exam);
  try {
    await AsyncStorage.setItem(CUSTOM_KEY(id), JSON.stringify(exam));
    const raw = await AsyncStorage.getItem(CUSTOM_LIST_KEY);
    const list: string[] = [id, ...((raw ? JSON.parse(raw) : []) as string[]).filter((x) => x !== id)];
    const drop = list.slice(CUSTOM_KEEP);
    await AsyncStorage.setItem(CUSTOM_LIST_KEY, JSON.stringify(list.slice(0, CUSTOM_KEEP)));
    if (drop.length) await AsyncStorage.multiRemove(drop.map(CUSTOM_KEY));
  } catch { /* memory copy still serves this session */ }
}

/** Fetch a single exam (with questions) by ID. */
export async function fetchSingleExam(examIdParam: string | number): Promise<any | null> {
  let id = String(examIdParam ?? '').trim();
  if (!id) return null;

  // Legacy numeric route → resolve to a stable exam_id via the index.
  // The index has no numeric key, so a number can only map by position; but the
  // raw index order is server-controlled and shifts when exams are added or
  // re-sorted, which silently opened the WRONG exam over time. Sort by the
  // stable exam_id first so a given legacy number always resolves to the same
  // exam, and bounds-check.
  if (isNumericId(id)) {
    const index = await fetchCatalogIndex();
    const n = parseInt(id, 10);
    const sorted = [...index].sort((a, b) =>
      String(a?.exam_id ?? a?.id ?? '').localeCompare(String(b?.exam_id ?? b?.id ?? '')));
    id = (n >= 0 && n < sorted.length ? sorted[n]?.exam_id : '') ?? '';
    if (!id) return null;
  }

  if (examMemo.has(id)) return examMemo.get(id);

  if (id.startsWith('custom-')) {
    try {
      const raw = await AsyncStorage.getItem(CUSTOM_KEY(id));
      const exam = raw ? JSON.parse(raw) : null;
      if (exam) examMemo.set(id, exam);
      return exam;
    } catch {
      return null;
    }
  }

  // A downloaded revision pack holds this paper: open it from the phone, with
  // or without a connection (no data spent). A corrected paper reaches the
  // pack as "Mise à jour disponible" on the Hors ligne screen.
  try {
    const { findPackedExam } = require('../services/offlinePacks') as typeof import('../services/offlinePacks');
    const packed = await findPackedExam(id);
    if (packed) {
      examMemo.set(id, packed);
      return packed;
    }
  } catch { /* packs unavailable: the network path below */ }

  try {
    const exam = await fetchExamJson(`/exams/${encodeURIComponent(id)}.json`).catch(() => null);
    if (exam) {
      examMemo.set(id, exam);
      return exam;
    }
    // Last resort: the slim index entry (metadata only, no questions).
    const catalog = await fetchCatalogIndex();
    return catalog.find((e) => String(e.exam_id ?? e.id) === id) ?? null;
  } catch (err) {
    console.warn('[examCatalog] fetchSingleExam error:', err);
    return null;
  }
}
