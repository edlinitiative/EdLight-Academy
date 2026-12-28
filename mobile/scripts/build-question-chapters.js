#!/usr/bin/env node
/**
 * Build src/data/questionChapters.json (the exam-question chapter tags the app
 * loads in src/data/questionChapters.ts) from the tagging pass output.
 *
 * Inputs
 *   scripts/data/exam-question-tags.json   exams[examId][sectionIdx][questionIdx] = taxonomy chapter id
 *   scripts/data/chapter-taxonomy.json     the chapter taxonomy (titles, courseUnits)
 *   ../public/exam_catalog.json            the papers (flat index, subject, level, stems)
 *   course catalogue                       live https://academy.edlight.org/api/catalog (what the
 *                                          app reads), or --catalog <file> with the same shape
 *
 * Chapter ids
 *   A taxonomy chapter linked to course units becomes the app's course chapter
 *   id, quizBankChapterId(course code, unit no) — e.g. "PHYS-NSIV:13" — so exam
 *   questions, lesson exercises and quiz-bank cards of that chapter feed ONE
 *   skill. Code and unit number are computed exactly as the app does
 *   (services/dataService transformFirestoreCourses + utils/skillProgress
 *   chapterIdOfUnit). One unit = one skill: chapters are assigned greedily,
 *   biggest first, each to its best free unit: same subject; a course students
 *   can open (not hidden, not "coming soon") first, so the skill meets real
 *   lesson exercises; then the exam level's course (NS IV for the bac, NS I
 *   for 9e AF); then the taxonomy's order. A chapter with no free unit keeps its taxonomy id ("math.suites"),
 *   as do chapters with no course. "<x>.autre" tags are left out (the
 *   question then falls back to its subject).
 *
 * Output (version 2, compact)
 *   { version: 2,
 *     ids:   [chapterId, ...],                  dictionary; refs below are 1-based (0 = untagged)
 *     exams: { examId: [ref per flat index] },  flat index = flattenQuestions(paper) order
 *     stems: { "<questionIdFromStem>": ref },   only stems that mean one chapter everywhere
 *     taxonomy: { chapterId: { subject, title, level } } }
 *
 * Then: npx tsx scripts/build-practice-flags.ts (adds `skip`, the Au Bac practisable count).
 *
 * Usage: node scripts/build-question-chapters.js [--catalog file.json] [--check]
 *   --check  exit 1 if the output would change (CI / pre-OTA guard)
 */
const fs = require('fs');
const path = require('path');

const MOBILE = path.resolve(__dirname, '..');
const ROOT = path.resolve(MOBILE, '..');
const TAGS = path.join(__dirname, 'data', 'exam-question-tags.json');
const TAXONOMY = path.join(__dirname, 'data', 'chapter-taxonomy.json');
const EXAM_CATALOG = path.join(ROOT, 'public', 'exam_catalog.json');
const EXAM_UTILS = path.join(ROOT, 'shared', 'examUtils.ts');
const OUT = path.join(MOBILE, 'src', 'data', 'questionChapters.json');
const CATALOG_URL = 'https://academy.edlight.org/api/catalog';

const arg = (name) => { const i = process.argv.indexOf(name); return i > 0 ? process.argv[i + 1] : undefined; };

// ── App logic mirrors ────────────────────────────────────────────────────────

/** services/adaptiveEngine normalizeStem + questionIdFromStem (FNV-1a → base36). */
function questionIdFromStem(stem) {
  const s = String(stem ?? '')
    .normalize('NFD').replace(/[̀-ͯ]/g, '')
    .toLowerCase()
    .replace(/[^a-z0-9 ]/g, ' ')
    .replace(/\s+/g, ' ')
    .trim();
  if (!s) return '';
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return 'q_' + (h >>> 0).toString(36);
}

/** shared/examUtils normalizeSubject (SUBJECT_MAP parsed from the source). */
function loadNormalizeSubject() {
  const src = fs.readFileSync(EXAM_UTILS, 'utf8');
  let block = src.slice(src.indexOf('const SUBJECT_MAP = {'));
  block = block.slice(0, block.indexOf('\n};'));
  const map = {};
  for (const m of block.matchAll(/^\s*['"]?([^'":\n]+?)['"]?\s*:\s*['"]([^'"]+)['"],?\s*$/gm)) map[m[1].trim().toLowerCase()] = m[2];
  return (raw) => (raw ? map[String(raw).trim().toLowerCase()] ?? String(raw).trim() : 'Autre');
}

/** utils/skills quizBankChapterId. */
function quizBankChapterId(code, unitNo) {
  const c = String(code ?? '').trim();
  const m = String(unitNo ?? '').match(/\d+/);
  return c && m ? `${c}:${parseInt(m[0], 10)}` : '';
}

/**
 * courseId → { code, level (1–4), hidden, units: { unitId: chapterId } } as the
 * app computes them: code from the course id (transformFirestoreCourses), unit
 * number = first lesson's video unit_no, else the module's (first video's
 * unit_no, else order), else position (chapterIdOfUnit).
 */
function courseChapters(catalog) {
  const videos = new Map((catalog.videos ?? []).map((v) => [v.id, v]));
  const out = {};
  for (const course of catalog.courses ?? []) {
    const [subjectPart, levelPart] = String(course.id).split('-');
    const levelCode = String(levelPart ?? '').toUpperCase()
      .replace('1', 'I').replace('2', 'II').replace('3', 'III').replace('4', 'IV');
    const code = `${String(subjectPart ?? '').toUpperCase()}-${levelCode}`;
    const units = {};
    (course.units ?? []).forEach((unit, i) => {
      const lessons = (unit.lessons ?? []).map((l) => (l.type === 'video' && videos.has(l.lessonId)
        ? { type: 'video', unit_no: videos.get(l.lessonId).unit_no } : { type: l.type }));
      const firstVideo = lessons.find((l) => l.type === 'video' && l.unit_no);
      const moduleUnitNo = firstVideo?.unit_no ?? unit.order;
      const id = quizBankChapterId(code, lessons[0]?.unit_no ?? moduleUnitNo ?? i + 1);
      if (id) units[unit.unitId || unit.id] = id;
    });
    out[course.id] = { code, level: parseInt(String(levelPart).replace(/\D/g, ''), 10) || 0, hidden: !!course.hidden, comingSoon: !!course.coming_soon, units };
  }
  return out;
}

const LEVEL_OF_EXAM = { baccalaureat: 'terminale', '9eme_af': '9e', universite: 'university' };
/** Course-id prefixes a chapter of this subject may link to. */
const COURSE_PREFIXES = {
  'Mathématiques': ['math'], 'Physique': ['phys'], 'Chimie': ['chem'],
  // 9e AF "Sciences" papers normalise to SVT and cover physics/chemistry too.
  'SVT': ['svt', 'phys', 'chem'],
  'Économie': ['econ'], 'Histoire-Géo': ['hist'], 'Culture Générale': ['hist'],
};

const majority = (counter) => Object.entries(counter).sort((a, b) => b[1] - a[1] || a[0].localeCompare(b[0]))[0]?.[0];

// ── Build ────────────────────────────────────────────────────────────────────

async function loadCatalog() {
  const file = arg('--catalog');
  if (file) return JSON.parse(fs.readFileSync(file, 'utf8'));
  const res = await fetch(CATALOG_URL);
  if (!res.ok) throw new Error(`catalog ${res.status}`);
  return res.json();
}

async function main() {
  const tags = JSON.parse(fs.readFileSync(TAGS, 'utf8')).exams;
  const tax = JSON.parse(fs.readFileSync(TAXONOMY, 'utf8'));
  const papers = JSON.parse(fs.readFileSync(EXAM_CATALOG, 'utf8'));
  const normalizeSubject = loadNormalizeSubject();
  const courses = courseChapters(await loadCatalog());

  // 1. Every tagged question with its flat index, subject, level, stem.
  const rows = [];
  let papersTagged = 0;
  let totalQuestions = 0;
  for (const paper of papers) {
    if (paper.hidden) continue;
    const examId = String(paper.exam_id ?? paper.id);
    const t = tags[examId];
    let flat = 0;
    (paper.sections ?? []).forEach((sec, si) => {
      (sec.questions ?? []).forEach((q, qi) => {
        totalQuestions += 1;
        const chapter = t?.[si]?.[qi];
        if (chapter) rows.push({ examId, flat, chapter, stem: String(q?.question ?? ''), level: String(paper.level ?? '').trim(), subject: normalizeSubject(paper.subject) });
        flat += 1;
      });
    });
    if (t) papersTagged += 1;
  }

  // 2. Per taxonomy chapter: question count, subject, level.
  const stat = {};
  for (const r of rows) {
    if (r.chapter.endsWith('.autre') || !tax.chapters[r.chapter]) continue;
    const s = (stat[r.chapter] ??= { n: 0, subjects: {}, levels: {} });
    s.n += 1;
    if (r.subject !== 'Mixed' && r.subject !== 'Autre') s.subjects[r.subject] = (s.subjects[r.subject] ?? 0) + 1;
    s.levels[r.level] = (s.levels[r.level] ?? 0) + 1;
  }
  const taxSubject = {};
  for (const tx of Object.values(tax.taxonomies)) for (const c of tx.chapters) taxSubject[c] ??= tx.appliesTo?.[0]?.subject;
  for (const [cid, s] of Object.entries(stat)) {
    s.subject = majority(s.subjects) ?? taxSubject[cid];
    s.level = majority(s.levels);
  }

  // 3. Taxonomy chapter → app chapter id (greedy, biggest chapter first).
  const claimed = new Set();
  const appId = {};
  const linked = [];
  for (const cid of Object.keys(stat).sort((a, b) => stat[b].n - stat[a].n || a.localeCompare(b))) {
    const s = stat[cid];
    const prefixes = COURSE_PREFIXES[s.subject] ?? [];
    const wantLow = s.level === '9eme_af';
    const candidates = (tax.chapters[cid].courseUnits ?? []).map((u, order) => {
      const course = courses[u.courseId];
      const id = course?.units[u.unitId];
      if (!id || !prefixes.includes(String(u.courseId).split('-')[0])) return null;
      return { id, order, level: course.level, live: !course.hidden && !course.comingSoon };
    }).filter(Boolean);
    candidates.sort((a, b) => Number(b.live) - Number(a.live)
      || (wantLow ? a.level - b.level : b.level - a.level) || a.order - b.order);
    const pick = candidates.find((c) => !claimed.has(c.id));
    if (pick) { claimed.add(pick.id); appId[cid] = pick.id; linked.push(cid); } else appId[cid] = cid;
  }

  // 4. Compact maps.
  const ids = [];
  const refOf = {};
  const ref = (id) => (refOf[id] ??= ids.push(id));
  const exams = {};
  const stemSeen = {};
  for (const r of rows) {
    const id = appId[r.chapter];
    const k = r.stem ? questionIdFromStem(r.stem) : '';
    if (k) (stemSeen[k] ??= new Set()).add(id ?? '-');
    if (!id) continue;
    const arr = (exams[r.examId] ??= []);
    while (arr.length < r.flat) arr.push(0);
    arr[r.flat] = ref(id);
  }
  const stems = {};
  for (const k of Object.keys(stemSeen).sort()) {
    const set = stemSeen[k];
    if (set.size === 1 && !set.has('-')) stems[k] = refOf[[...set][0]];
  }
  const taxonomy = {};
  for (const cid of Object.keys(appId).sort()) {
    const c = tax.chapters[cid];
    taxonomy[appId[cid]] = { subject: stat[cid].subject, title: c.title, ...(c.titleHt ? { titleHt: c.titleHt } : {}), level: LEVEL_OF_EXAM[stat[cid].level] ?? stat[cid].level };
  }
  const sortedExams = Object.fromEntries(Object.keys(exams).sort().map((k) => [k, exams[k]]));
  const json = JSON.stringify({ version: 2, ids, exams: sortedExams, stems, taxonomy });

  const tagged = rows.filter((r) => appId[r.chapter]).length;
  const autre = rows.filter((r) => r.chapter.endsWith('.autre')).length;
  console.log(`questions in listed papers: ${totalQuestions}; tagged: ${rows.length} (${(100 * rows.length / totalQuestions).toFixed(1)}%), kept: ${tagged} (${(100 * tagged / totalQuestions).toFixed(1)}%), .autre left out: ${autre}`);
  console.log(`papers with tags: ${papersTagged}; chapters: ${Object.keys(appId).length} (${linked.length} on course chapter ids, ${Object.keys(appId).length - linked.length} on taxonomy ids); unambiguous stems: ${Object.keys(stems).length}`);
  console.log(`size: ${(json.length / 1024).toFixed(0)} KB`);
  if (process.argv.includes('--verbose')) for (const cid of linked) console.log(`  ${cid} → ${appId[cid]} (${stat[cid].n})`);

  if (process.argv.includes('--check')) {
    const cur = fs.existsSync(OUT) ? fs.readFileSync(OUT, 'utf8') : '';
    if (cur !== json) { console.error('questionChapters.json is out of date: run node scripts/build-question-chapters.js'); process.exit(1); }
    return;
  }
  fs.writeFileSync(OUT, json);
  console.log(`wrote ${path.relative(MOBILE, OUT)}`);
}

main().catch((e) => { console.error(e); process.exit(1); });
