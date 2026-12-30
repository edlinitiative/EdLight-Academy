/**
 * What the student is asked to DO, when the declared `type` does not say it.
 *
 * The catalogue types a "Reorder the following sentences" item as an essay, a
 * word scramble as a fill-in, a two-column table as free text. This module
 * reads the task from the question and its authored key, so it gets the
 * interaction that fits it and is marked exactly. It never invents a key: when
 * the authored one cannot be matched to the items, `order` / `key` is null and
 * the answer goes where it went before (AI grader or review).
 *
 * Answers are stored as PLAIN TEXT (lines, a sentence, a word), so the web, the
 * results screen and the AI grader all read them as they are.
 *
 * Pure. No imports from examUtils (the grader imports this file).
 */

export type ReorderTask = {
  kind: 'reorder';
  unit: 'sentences' | 'words' | 'ranking';
  /** As printed, in printed order. */
  items: string[];
  /** Indices of `items` in the right order; null when the key can't be read. */
  order: number[] | null;
  /** The instruction without the listed items. */
  prompt: string;
  /** The authored sentence (words only). */
  keyText?: string;
};

export type PairTask = {
  kind: 'pairs';
  left: string[];
  choices: string[];
  /** Index into `choices` for each left item. */
  key: number[];
};

export type ChoiceTask = { kind: 'choice'; options: string[]; answer: number };
export type BoolTask = { kind: 'bool'; answer: boolean; labels: [string, string] };
export type Task = ReorderTask | PairTask | ChoiceTask | BoolTask;

const str = (v: unknown) => (typeof v === 'string' || typeof v === 'number' ? String(v).trim() : '');

/** Accent-, case- and punctuation-blind form. */
export function fold(v: unknown): string {
  return String(v ?? '')
    .normalize('NFD').replace(/[\u0300-\u036f]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, ' ')
    .trim();
}

/** Every authored key string, most structured first. */
function keyCandidates(q: any): { lists: string[][]; singles: string[] } {
  const listOf = (rows: unknown) => (Array.isArray(rows) ? rows.map((p: any) => str(p?.answer)).filter(Boolean) : []);
  const lists = [listOf(q?.answer_parts), listOf(q?.scaffold_blanks)].filter((l) => l.length > 0);
  const singles = [str(q?.correct), str(q?.final_answer), ...lists.filter((l) => l.length === 1).map((l) => l[0])].filter(Boolean);
  return { lists, singles };
}

// ── Reorder ─────────────────────────────────────────────────────────────────

const REORDER_ASK = /re-?order\b|rearrange|unscramble|(?:correct|right|logical) order|put (?:the|these)[^.\n]{0,60}\border\b|remett(?:re|ez|s)\b[^.\n]{0,60}\bordre|remets\b[^.\n]{0,60}\bordre|dans le bon ordre|mots? en désordre|ordonne[rz]\b|ordenar\b|ordene\b|nan l[òo]d\b|class(?:ez|er|e)\b[^\n]{0,90}\bordre|class(?:ez|er|e)\b[^\n]{0,60}(?:chronologi|croissant)/i;
const NOT_REORDER = /tableau|cat[ée]gorie|colonne|column|selon qu/i;

const STOP = new Set(['le', 'la', 'les', 'l', 'de', 'du', 'des', 'd', 'et', 'a', 'the']);
const tokensOf = (s: string) => {
  const all = fold(s.replace(/\([^)]*\)/g, ' ')).split(' ').filter(Boolean);
  const kept = all.filter((w) => !STOP.has(w)).map((w) => (w.length > 3 ? w.replace(/s$/, '') : w));
  return kept.length ? kept : all;
};

/** How much of the shorter of two labels is found in the other. */
function likeness(a: string, b: string): number {
  if (fold(a) === fold(b)) return 2;
  const x = new Set(tokensOf(a));
  const y = new Set(tokensOf(b));
  if (!x.size || !y.size) return 0;
  let common = 0;
  x.forEach((w) => { if (y.has(w)) common++; });
  return common / Math.min(x.size, y.size) + common / (10 * Math.max(x.size, y.size));
}

/** Pair each key piece with one item (best likeness first); null unless all pair. */
function alignToItems(pieces: string[], items: string[]): number[] | null {
  if (pieces.length !== items.length) return null;
  const scored: [number, number, number][] = [];
  pieces.forEach((p, i) => items.forEach((it, j) => {
    const s = likeness(p, it);
    if (s > 0.55) scored.push([s, i, j]);
  }));
  scored.sort((a, b) => b[0] - a[0]);
  const out: number[] = new Array(pieces.length).fill(-1);
  const used = new Set<number>();
  for (const [, i, j] of scored) {
    if (out[i] >= 0 || used.has(j)) continue;
    out[i] = j;
    used.add(j);
  }
  return out.every((j) => j >= 0) ? out : null;
}

/** "2, 3, 4, 1, 5" or "e – d – b – c – a" → indices, when a full permutation. */
function indexList(key: string, n: number): number[] | null {
  const parts = key.trim().replace(/\.$/, '').split(/\s*(?:[,;>→–—-]|\bpuis\b)\s*/).filter(Boolean);
  if (parts.length !== n) return null;
  const idx = parts.map((p) => (/^\d{1,2}$/.test(p) ? Number(p) - 1 : /^[a-j]$/i.test(p) ? p.toLowerCase().charCodeAt(0) - 97 : -1));
  return idx.every((i) => i >= 0 && i < n) && new Set(idx).size === n ? idx : null;
}

function orderFromKey(q: any, items: string[]): number[] | null {
  const n = items.length;
  const { lists, singles } = keyCandidates(q);
  for (const s of singles) { const o = indexList(s, n); if (o) return o; }
  for (const l of lists) { if (l.length === n) { const o = alignToItems(l, items); if (o) return o; } }
  for (const s of singles) {
    for (const sep of [/\s*(?:>|<|→)\s*/, /\s*;\s*/, /\s+[–—-]\s+/, /\s*,\s*/]) {
      const pieces = s.replace(/\.$/, '').split(sep).filter(Boolean);
      const o = alignToItems(pieces, items);
      if (o) return /\s<\s/.test(s) && /d[ée]croissant/i.test(str(q?.question)) ? o.slice().reverse() : o;
    }
  }
  return null;
}

function editDistanceAtMost1(a: string, b: string): boolean {
  if (a === b) return true;
  if (Math.min(a.length, b.length) < 3 || Math.abs(a.length - b.length) > 1) return false;
  let i = 0;
  while (i < a.length && i < b.length && a[i] === b[i]) i++;
  return a.slice(i + 1) === b.slice(i + 1) || a.slice(i + 1) === b.slice(i) || a.slice(i) === b.slice(i + 1);
}

/** The tiles in the order the authored sentence uses them, or null. */
function orderTiles(sentence: string, tiles: string[]): number[] | null {
  const words = fold(sentence).split(' ').filter(Boolean);
  const tileWords = tiles.map((t) => fold(t).split(' ').filter(Boolean));
  // One stray tile the sentence doesn't use is tolerated; a missing word is not.
  const spare = tileWords.reduce((n, w) => n + w.length, 0) - words.length;
  if (spare < 0 || spare > 1) return null;
  const used = new Set<number>();
  const out: number[] = [];
  let p = 0;
  while (p < words.length) {
    const fits = (i: number, same: (a: string, b: string) => boolean) =>
      !used.has(i) && tileWords[i].length > 0 && tileWords[i].every((w, k) => same(w, words[p + k] ?? ''));
    let hit = tiles.findIndex((_, i) => fits(i, (a, b) => a === b));
    if (hit < 0) hit = tiles.findIndex((_, i) => fits(i, editDistanceAtMost1));
    if (hit < 0) return null;
    used.add(hit);
    out.push(hit);
    p += tileWords[hit].length;
  }
  return out;
}

const cleanItem = (s: string) => s.trim().replace(/^(?:[*•-]|\(?[a-j1-9]\)|[a-j]-)\s+/i, '').replace(/\s+/g, ' ')
  .replace(/^(?:\p{L} ){3,}\p{L}$/u, (w) => w.replace(/ /g, '')).trim();

function listedSentences(text: string): { prompt: string; items: string[] } | null {
  const lines = text.split('\n').map((l) => l.trim()).filter(Boolean);
  const MARK = /^(?:[*•-]|\(?[a-j1-9]\))\s+/i;
  const marked = lines.filter((l) => MARK.test(l));
  // Numbered headings ("1. Ordenar…") are part of the instruction, not items.
  if (marked.length >= 3) {
    return { prompt: lines.filter((l) => !MARK.test(l)).join('\n'), items: marked.map(cleanItem) };
  }
  const inline = text.split(/(?:^|\s)[•-]\s+(?=[A-ZÀ-Þ¿«"])/);
  if (inline.length >= 4) {
    return { prompt: inline[0].replace(/\b(?:sentences|phrases)\s*:\s*$/i, '').trim(), items: inline.slice(1).map(cleanItem) };
  }
  return null;
}

export function reorderTaskOf(q: any): ReorderTask | null {
  const text = String(q?.question ?? '').replace(/\r/g, '').trim();
  if (!text || !REORDER_ASK.test(text) || NOT_REORDER.test(text)) return null;
  if (['multiple_choice', 'multiple_select', 'qcm', 'true_false'].includes(String(q?.type))) return null;
  if (/\[(?:Figure|Table)/i.test(text)) return null; // the items are in a picture

  // 1. Words separated by slashes.
  const slash = text.indexOf('/');
  if (slash > 0 && text.slice(slash).split('/').length >= 3) {
    const head = text.slice(0, slash);
    const cut = Math.max(head.lastIndexOf('. '), head.lastIndexOf(': '), head.lastIndexOf('\n'), head.lastIndexOf(') '));
    const items = text.slice(cut + 1).split('\n')[0].split('/').map((w) => cleanItem(w).replace(/^\)\s*/, '').replace(/[.?!]+$/, '').trim()).filter(Boolean);
    const prompt = text.slice(0, cut + 1).replace(/\s*\(?[a-j]\)?$/i, '').trim();
    if (items.length >= 3 && items.length <= 14 && items.every((w) => w.length <= 30 && !/[()]/.test(w))) return wordsTask(q, prompt, items);
  }

  // 2. A Kreyòl scramble: "… (4 pts) a) manje Mari a manje epi…".
  if (/nan l[òo]d/i.test(text)) {
    const m = text.match(/^([\s\S]*?)(?:^|\s)\(?[a-j]\)\s+([^\n]+)$/);
    const items = m ? m[2].replace(/[.?!]+$/, '').split(/\s+/).filter(Boolean) : [];
    if (m && items.length >= 3 && items.length <= 16) return wordsTask(q, m[1].trim(), items);
  }

  // 3. A ranking: names after the instruction.
  if (/class|ordre de grandeur|chronologi/i.test(text)) {
    const cut = text.search(/(?::|\.\s|\n)/);
    if (cut > 0) {
      const tail = text.slice(cut + 1).trim().replace(/\.$/, '');
      const items = (/\s[–—-]\s/.test(tail) ? tail.split(/\s+[–—-]\s+/) : tail.split(/\s*,\s*/))
        .map((s) => s.trim()).filter(Boolean);
      if (items.length >= 3 && items.length <= 10 && items.every((s) => s.length <= 40 && !/[.:?]/.test(s))) {
        return { kind: 'reorder', unit: 'ranking', items, order: orderFromKey(q, items), prompt: text.slice(0, cut + 1).replace(/:$/, '').trim() };
      }
    }
  }

  // 4. Sentences listed one by one. A paper that asks for rewritten
  //    sentences in parentheses groups ("(a / b / c)") is writing, not sorting.
  const listed = listedSentences(text);
  if (listed && listed.items.length >= 3 && listed.items.length <= 10 && !listed.items.some((i) => /\([^)]*\/[^)]*\)/.test(i))) {
    return { kind: 'reorder', unit: 'sentences', items: listed.items, order: orderFromKey(q, listed.items), prompt: listed.prompt };
  }
  return null;
}

function wordsTask(q: any, prompt: string, items: string[]): ReorderTask {
  const { singles } = keyCandidates(q);
  for (const s of singles) {
    const order = orderTiles(s, items);
    if (order) return { kind: 'reorder', unit: 'words', items, order, prompt, keyText: s };
  }
  return { kind: 'reorder', unit: 'words', items, order: null, prompt };
}

export const reorderAnswer = (task: ReorderTask, order: number[]) =>
  order.map((i) => task.items[i]).join(task.unit === 'words' ? ' ' : '\n');

/**
 * A stored answer → the item indices it lists, in order. Exact lines (or
 * tiles) only: anything else is someone's free text and returns null.
 */
export function parseReorderAnswer(task: ReorderTask, answer: unknown): number[] | null {
  const raw = str(answer);
  if (!raw) return null;
  const used = new Set<number>();
  const take = (match: (item: string, i: number) => boolean) => {
    const i = task.items.findIndex((item, k) => !used.has(k) && match(item, k));
    if (i >= 0) used.add(i);
    return i;
  };
  if (task.unit === 'words') {
    const words = raw.split(/\s+/);
    const out: number[] = [];
    for (let p = 0; p < words.length;) {
      const i = take((item) => item.split(/\s+/).every((w, k) => w === words[p + k]));
      if (i < 0) return null;
      out.push(i);
      p += task.items[i].split(/\s+/).length;
    }
    return out;
  }
  const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean);
  if (lines.length === 1) return indexList(lines[0], task.items.length);
  if (lines.length !== task.items.length) return null;
  const out = lines.map((line) => take((item) => item === line));
  return out.every((i) => i >= 0) ? out : null;
}

// ── Pairs: two columns, or sorting into categories ──────────────────────────

export const PAIR_ARROW = ' → ';

function pairRows(q: any): [string, string][] {
  const parts = Array.isArray(q?.answer_parts) ? q.answer_parts : [];
  const rows: [string, string][] = parts.map((p: any) => [str(p?.label), str(p?.answer)]);
  if (rows.length >= 2) return rows;
  const key = str(q?.correct);
  if (!/→| : /.test(key)) return [];
  return key.split(/\s*[;\n]\s*/).filter(Boolean).map((seg): [string, string] => {
    const m = seg.match(/^(.+?)\s*(?:→|\s:\s)\s*(.+?)\.?$/);
    return m ? [m[1].trim(), m[2].trim()] : ['', ''];
  });
}

const uniq = (list: string[]) => list.filter((v, i) => list.findIndex((o) => fold(o) === fold(v)) === i);
/** Sorted by their folded text: a stable order that does not give the key away. */
const shuffledStable = (list: string[]) => list.slice().sort((a, b) => fold(a).localeCompare(fold(b)));

export function pairTaskOf(q: any): PairTask | null {
  const type = String(q?.type ?? '');
  if (!['matching', 'short_answer', 'fill_blank'].includes(type)) return null;
  const text = `${q?.question ?? ''} ${q?.figure_description ?? ''}`;
  const links = /\brelie[rz]?\b|\bassocie[rz]?\b|\bmatch\b|\brelaciona|\bclass(?:ez|er)\b|clasifi|(?:colonne|columna|column) [AB12]\b|\bkol[òo]n\b/i.test(text);
  if (type !== 'matching' && !links) return null;
  const rows = pairRows(q);
  if (rows.length < 2 || rows.length > 12 || rows.some(([l, r]) => !l || !r)) return null;
  const haystack = ` ${fold(text)} `;
  const named = (s: string) => haystack.includes(` ${fold(s)} `);

  // Categories: each row is "category: item, item, item".
  const groups = rows.map(([l, r]) => [l, r.replace(/\.$/, '').split(/\s*,\s*/).filter(Boolean)] as [string, string[]]);
  if (rows.length <= 5 && groups.every(([, items]) => items.length >= 2 && items.every((i) => i.length <= 40))) {
    const items = groups.flatMap(([, v]) => v);
    const found = items.filter(named).length;
    if (items.length <= 24 && new Set(items.map(fold)).size === items.length && found >= items.length * 0.8) {
      const choices = groups.map(([l]) => l);
      const left = shuffledStable(items);
      return { kind: 'pairs', left, choices, key: left.map((it) => groups.findIndex(([, v]) => v.includes(it))) };
    }
    return null;
  }

  // Two columns written out in words. Letter / number keys stay with the
  // letter matching input (parseMatchingKey).
  const bare = (s: string) => s.replace(/^(?:[a-z0-9]\)|\d\s*[-–—.])\s+/i, '');
  const lefts = rows.map(([l]) => bare(l));
  const rights = rows.map(([, r]) => bare(r));
  if (new Set(lefts.map(fold)).size !== lefts.length) return null;
  if (lefts.some((l) => fold(l).length < 2) || rights.some((r) => r.length < 3 || /^[a-z0-9]{1,3}\s*[-–—:]\s*[a-z0-9]{1,3}\b/i.test(r))) return null;
  if (lefts.filter(named).length < lefts.length * 0.8) return null;
  if (rights.some((r, i) => ` ${fold(r)} `.includes(` ${fold(lefts[i])} `) && fold(lefts[i]).length > 5 && /\s[-–—]\s/.test(r))) return null;
  // Offering the answers as choices is only right when the paper printed
  // them, or the task itself is linking two columns. Otherwise it is recall.
  if (!(type === 'matching' && links) && rights.filter(named).length < rights.length * 0.8) return null;
  const choices = shuffledStable(uniq(rights));
  if (choices.length < 2) return null;
  return { kind: 'pairs', left: lefts, choices, key: rights.map((r) => choices.findIndex((c) => fold(c) === fold(r))) };
}

export const pairAnswer = (task: PairTask, picks: (number | null | undefined)[]) =>
  task.left.map((l, i) => (picks[i] == null ? '' : `${l}${PAIR_ARROW}${task.choices[picks[i] as number]}`)).filter(Boolean).join('\n');

/** Stored lines → the chosen index per left item; null when not this format. */
export function parsePairAnswer(task: PairTask, answer: unknown): (number | null)[] | null {
  const raw = str(answer);
  if (!raw || !raw.includes(PAIR_ARROW.trim())) return null;
  const picks: (number | null)[] = task.left.map(() => null);
  let any = false;
  for (const line of raw.split('\n')) {
    const at = line.indexOf(PAIR_ARROW);
    if (at < 0) continue;
    const i = task.left.indexOf(line.slice(0, at));
    const c = task.choices.indexOf(line.slice(at + PAIR_ARROW.length));
    if (i >= 0 && c >= 0) { picks[i] = c; any = true; }
  }
  return any ? picks : null;
}

// ── Vrai / Faux typed as something else ─────────────────────────────────────

const TRUE_WORDS = new Set(['vrai', 'true', 'verdadero', 'vre']);
const FALSE_WORDS = new Set(['faux', 'false', 'falso', 'fo']);

export function boolValue(v: unknown): boolean | null {
  const w = fold(v);
  return TRUE_WORDS.has(w) ? true : FALSE_WORDS.has(w) ? false : null;
}

export function boolTaskOf(q: any): BoolTask | null {
  if (!['short_answer', 'fill_blank', 'calculation'].includes(String(q?.type))) return null;
  const key = fold(q?.correct);
  const answer = boolValue(key);
  if (answer == null) return null;
  const labels: [string, string] = /verdadero|falso/.test(key) ? ['Verdadero', 'Falso']
    : /true|false/.test(key) ? ['True', 'False']
      : /^(?:vre|fo)$/.test(key) ? ['Vre', 'Fo'] : ['Vrai', 'Faux'];
  return { kind: 'bool', answer, labels };
}

// ── A choice the paper prints, typed as a written answer ────────────────────

/** The printed choices of a typed question, however they were extracted. */
function printedOptions(q: any): { options: string[]; keys: string[] } | null {
  const o = q?.options;
  if (o && typeof o === 'object' && !Array.isArray(o)) {
    const entries = Object.entries(o as Record<string, unknown>);
    if (entries.length >= 2 && entries.every(([k, v]) => k.length <= 2 && typeof v === 'string')) {
      return { keys: entries.map(([k]) => k), options: entries.map(([, v]) => String(v).trim()) };
    }
    // {"a": "vue ; b. vus ; c. vû ; d- vues"} or {"words": [...]} / "x / y / z".
    if (entries.length === 1) {
      const [k, v] = entries[0];
      const list = Array.isArray(v) ? v.map(str)
        : typeof v === 'string' ? (k === 'a' ? v.split(/\s*;\s*(?:[a-h]\s*[-.)]\s*)?/) : v.split(/\s*\/\s*/)) : [];
      const options = list.map((x) => x.replace(/\.$/, '').trim()).filter(Boolean);
      return options.length >= 2 ? { keys: [], options } : null;
    }
    return null;
  }
  // "… comer pan hoy. (desea - desee - desear - deseo)"
  const m = String(q?.question ?? '').match(/\(([^()$]{3,120})\)/g);
  for (const group of m ?? []) {
    const inner = group.slice(1, -1);
    const options = inner.replace(/^[^:]{0,30}:\s*/, '').split(/\s+[-–/]\s+|\s*[,/]\s*/).map((x) => x.trim()).filter(Boolean);
    const key = fold(q?.correct);
    if (options.length >= 2 && options.length <= 5 && options.every((x) => x.split(/\s+/).length <= 3) && key && options.some((x) => fold(x) === key)) {
      return { keys: [], options };
    }
  }
  return null;
}

export function choiceTaskOf(q: any): ChoiceTask | null {
  if (!['short_answer', 'fill_blank', 'calculation'].includes(String(q?.type))) return null;
  // Several blanks each need their own answer.
  if ((String(q?.question ?? '').match(/_{3,}|\.{4,}|\[BLANK_\d+\]/g)?.length ?? 0) > 1) return null;
  const printed = printedOptions(q);
  if (!printed || printed.options.length > 14) return null;
  const key = str(q?.correct) || str(q?.final_answer);
  if (!key) return null;
  // Exact text first (accents matter: "a" / "à"), then the key letter.
  let answer = printed.options.findIndex((o) => o.toLowerCase() === key.toLowerCase().replace(/\.$/, ''));
  if (answer < 0) answer = printed.keys.findIndex((k) => k.toLowerCase() === key.toLowerCase().replace(/[).]$/, ''));
  return answer >= 0 ? { kind: 'choice', options: printed.options, answer } : null;
}

// ── All of it ───────────────────────────────────────────────────────────────

export function taskOf(q: any): Task | null {
  if (!q || typeof q !== 'object') return null;
  if (Array.isArray(q.conditions) && q.conditions.length) return null;
  return reorderTaskOf(q) ?? pairTaskOf(q) ?? boolTaskOf(q) ?? choiceTaskOf(q);
}

export type TaskGrade = {
  status: 'correct' | 'partial' | 'incorrect' | 'unanswered';
  ratio: number;
  blankResults: { blankIndex: number; label: string; correct: boolean; userValue: string; expectedAnswer: string }[];
};

/**
 * Exact marking for an answer given through a task input. null when there is
 * no usable key or the answer is not in the task's format (older attempts and
 * the web's free text), so the caller grades as before.
 */
export function gradeTask(q: any, answer: unknown): TaskGrade | null {
  if (/^\s*[{[]/.test(String(answer ?? ''))) return null; // scaffold / proof JSON
  const task = taskOf(q);
  if (!task) return null;
  const done = (rows: TaskGrade['blankResults'], allOrNothing = false): TaskGrade => {
    const right = rows.filter((r) => r.correct).length;
    const ratio = right === rows.length ? 1 : allOrNothing ? 0 : right / rows.length;
    return { status: ratio === 1 ? 'correct' : ratio > 0 ? 'partial' : 'incorrect', ratio, blankResults: rows };
  };
  if (task.kind === 'reorder') {
    if (!task.order) return null;
    const given = parseReorderAnswer(task, answer);
    if (task.unit === 'words') {
      // Any arrangement typed or built is comparable as a sentence.
      const text = fold(answer);
      if (!text) return null;
      const expected = reorderAnswer(task, task.order);
      const ok = text === fold(expected) || text === fold(task.keyText);
      return done([{ blankIndex: 0, label: '', correct: ok, userValue: str(answer), expectedAnswer: task.keyText ?? expected }]);
    }
    if (!given) return null;
    return done(task.order.map((item, i) => ({
      blankIndex: i,
      label: `${i + 1}.`,
      correct: given[i] === item,
      userValue: task.items[given[i]] ?? '',
      expectedAnswer: task.items[item],
    })));
  }
  if (task.kind === 'pairs') {
    const picks = parsePairAnswer(task, answer);
    if (!picks) return null;
    return done(task.left.map((l, i) => ({
      blankIndex: i,
      label: l,
      correct: picks[i] === task.key[i],
      userValue: picks[i] == null ? '' : task.choices[picks[i] as number],
      expectedAnswer: task.choices[task.key[i]],
    })));
  }
  if (task.kind === 'bool') {
    const v = boolValue(answer);
    if (v == null) return null;
    return done([{ blankIndex: 0, label: '', correct: v === task.answer, userValue: str(answer), expectedAnswer: task.labels[task.answer ? 0 : 1] }]);
  }
  const picked = task.options.indexOf(str(answer));
  if (picked < 0) return null;
  return done([{ blankIndex: 0, label: '', correct: picked === task.answer, userValue: str(answer), expectedAnswer: task.options[task.answer] }]);
}

/** The right answer in words, for the correction screens; '' when unknown. */
export function taskKeyText(q: any): string {
  const task = taskOf(q);
  if (!task) return '';
  if (task.kind === 'reorder') return task.order ? (task.unit === 'words' ? task.keyText ?? reorderAnswer(task, task.order) : reorderAnswer(task, task.order)) : '';
  if (task.kind === 'pairs') return pairAnswer(task, task.key);
  if (task.kind === 'bool') return task.labels[task.answer ? 0 : 1];
  return task.options[task.answer];
}

// ── Real essays ─────────────────────────────────────────────────────────────

const WRITE_ASK = /dissert|composition|r[ée]dig|r[ée]daction|redact|\bessay\b|\bwrite\b[^.?!]{0,60}\b(?:about|letter|paragraph|dialogue|story|composition|essay|lines|words|text)|paragraphe?|p[aá]rrafo|\blettre\b|\bletter\b|\bcarta\b|dialogue|di[áa]logo|commentaire|commente[rz]\b|texte (?:argumentatif|narratif|descriptif)|ensayo|composici[óo]n|ekri\b|redije|konpozisyon|d[ée]veloppe[rz]?\b|d[ée]batt|discute[rz]?\b|discutez|partagez-vous|qu.en pensez|pensez-vous|donne[rz] votre (?:avis|opinion)|su opini[óo]n|your (?:opinion|point of view)|appr[ée]ciez\b|what do you think|que vous inspire|imaginez|imagina\b|imagine\b|racont|expresarse|ponerse en situaci[óo]n|production écrite|en (?:\d+|quelques|une vingtaine de) lignes|\b\d{2,3} (?:mots|words|palabras|mo)\b|sujet\b/i;
const NOT_ESSAY = /^\W*(?:[a-z0-9]{1,2}\s*[.)\-]\s*)?(?:translate|traduire|traduisez|traducir|tradu[iy]|summarize|summarise|r[ée]sum|resumir|re[zs]ime|reorder|rearrange|complete|compl[ée]tez|fill|match|relie|list|cite[rz]?\b|[ée]num[ée]r|nomme[rz]|d[ée]finir|d[ée]finissez)/i;

/**
 * True for a piece of writing the workshop (plan, draft, feedback) fits. A
 * translation, a summary, an ordering or a short "explain why" is not one: it
 * gets a plain writing field, graded the same way.
 */
export function isRealEssay(q: any, subject?: string, sectionText?: string): boolean {
  if (String(q?.type) !== 'essay') return false;
  if (taskOf(q)) return false;
  const text = String(q?.question ?? '').trim();
  if (NOT_ESSAY.test(text)) return false;
  if (/philo|dissertation/i.test(String(subject ?? ''))) return true;
  if (WRITE_ASK.test(text)) return true;
  // A developed answer worth 15 points or more is an essay in all but name.
  if (Number(q?.points) >= 15 && /analys|compar|expliqu|d[ée]gage|montre|pr[ée]sente|critique/i.test(text)) return true;
  // A short item under "Rédaction" / "Essay" headings is one of its topics.
  return /r[ée]daction|dissertation|composition|essay|writing|production écrite|redacci[óo]n/i.test(String(sectionText ?? ''));
}
