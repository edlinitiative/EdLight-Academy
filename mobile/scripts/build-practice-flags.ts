#!/usr/bin/env -S npx tsx
/**
 * Add the practice flags to src/data/questionChapters.json: for every tagged
 * question, whether a practice set can serve it on its own and grade it on
 * the spot (utils/customExam isStandaloneQuestion + utils/gradable
 * isAutoGradable, the app's own functions, imported, not mirrored).
 *
 *   skip: { "<examId>": [flat index, ...] }   tagged questions a set cannot use
 *
 * The course page's "Au Bac" count (components/courses/auBac) counts only the
 * others, so the number shown is the number a student can really practise.
 *
 * Run after build-question-chapters.js, and whenever the papers or the
 * gradability rule change:
 *   npx tsx scripts/build-practice-flags.ts [--check]
 */
import fs from 'fs';
import path from 'path';
import { isStandaloneQuestion } from '../src/utils/customExam';
import { isAutoGradable } from '../src/utils/gradable';

const MOBILE = path.resolve(__dirname, '..');
const OUT = path.join(MOBILE, 'src', 'data', 'questionChapters.json');
const EXAM_CATALOG = path.join(MOBILE, '..', 'public', 'exam_catalog.json');

const file = JSON.parse(fs.readFileSync(OUT, 'utf8'));
const papers: any[] = JSON.parse(fs.readFileSync(EXAM_CATALOG, 'utf8'));
const byId = new Map<string, any>();
for (const p of papers) byId.set(String(p.exam_id ?? p.id), p);

const skip: Record<string, number[]> = {};
let tagged = 0;
let usable = 0;
for (const examId of Object.keys(file.exams ?? {}).sort()) {
  const refs: number[] = file.exams[examId];
  const paper = byId.get(examId);
  const flat: Array<{ q: any; sec: any }> = [];
  for (const sec of paper?.sections ?? []) for (const q of sec?.questions ?? []) flat.push({ q, sec });
  const out: number[] = [];
  refs.forEach((r, i) => {
    if (!r) return;
    tagged += 1;
    const at = flat[i];
    if (at && isStandaloneQuestion(at.q, at.sec) && isAutoGradable(at.q)) usable += 1;
    else out.push(i);
  });
  if (out.length) skip[examId] = out;
}

const { version, ids, exams, stems, taxonomy } = file;
const json = JSON.stringify({ version, ids, exams, skip, stems, taxonomy });
console.log(`tagged questions: ${tagged}; practisable (standalone + auto-gradable): ${usable} (${((100 * usable) / Math.max(1, tagged)).toFixed(1)}%)`);
if (process.argv.includes('--check')) {
  if (fs.readFileSync(OUT, 'utf8') !== json) { console.error('practice flags are out of date: run npx tsx scripts/build-practice-flags.ts'); process.exit(1); }
} else {
  fs.writeFileSync(OUT, json);
  console.log(`wrote ${path.relative(MOBILE, OUT)}`);
}
