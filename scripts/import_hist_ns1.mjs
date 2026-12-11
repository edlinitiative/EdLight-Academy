/**
 * Publish "Histoire d'Haïti NS1" (course hist-ns1): the course doc, one
 * `videos` doc per episode and five MCQs per episode in `quizzes`.
 *
 * Same shape as Physique NS1 (phys-ns1 / PHYS-NSI-U{u}-L{l} /
 * PHYS-NSI_Ch{u}_L{l}_Qnn_MCQ). Lesson text, quizzes and unit titles live in
 * scripts/hist_ns1_content.json; the YouTube IDs live below.
 *
 * An episode whose YouTube ID is empty is skipped (no video, no quizzes, not
 * in the course outline) and reported, so new episodes are added by filling
 * in their ID and re-running. Every write is a full set() of a doc this
 * script owns; nothing else is touched and nothing is deleted. Before writing,
 * any existing target doc is saved to ~/EdLight-Academy-backups/.
 *
 *   node scripts/import_hist_ns1.mjs --dry-run   # print what would be written
 *   node scripts/import_hist_ns1.mjs             # write to production Firestore
 * then: node scripts/export_catalog.mjs  (and commit public/catalog.json)
 */
import fs from 'fs';
import os from 'os';
import path from 'path';
import { fileURLToPath } from 'url';
import { initializeApp, cert } from 'firebase-admin/app';
import { getFirestore, Timestamp } from 'firebase-admin/firestore';

// ── Config: YouTube IDs per episode (empty = not uploaded yet, skipped) ──
const YOUTUBE_IDS = {
  E01: 'DETAn1wCrTk', // D'Ayiti à Saint-Domingue (1492-1789)
  E02: 'iuRelk9yvR4', // Le système colonial de Saint-Domingue
  E03: 'zy3LHEoqa4o', // La révolte des grands planteurs blancs (1788-1791)
  E04: '6hWgIDBAMwQ', // Le mouvement des affranchis (1789-1792)
  E05: 'AnOfNusn3mI', // Le soulèvement des esclaves : Bois-Caïman (1791)
  E06: '3EoFO-L0B-E', // Les commissions civiles (1791-1793)
  E07: 'PtbhXaOFGBo', // 29 août 1793 : Sonthonax proclame la liberté générale
};
const SOURCE_DOC = 'episode_script_2026-12-11';
const SUBJECT_CODE = 'HIST-NSI';

const DRY = process.argv.includes('--dry-run');
const here = path.dirname(fileURLToPath(import.meta.url));
const content = JSON.parse(fs.readFileSync(path.join(here, 'hist_ns1_content.json'), 'utf8'));
const COURSE_ID = content.course.id;

// ── Build the docs ──
const included = [];
const skipped = [];
for (const ep of content.episodes) {
  const yt = (YOUTUBE_IDS[ep.key] || '').trim();
  if (!yt) { skipped.push(ep); continue; }
  if (!/^[\w-]{11}$/.test(yt)) throw new Error(`${ep.key}: bad YouTube ID "${yt}"`);
  included.push({ ...ep, yt });
}

const unitTitle = (u) => content.units.find((x) => x.unit_no === u)?.title;
const videoId = (ep) => `${SUBJECT_CODE}-U${ep.unit_no}-L${ep.lesson_no}`;
const now = new Date().toISOString();

const videos = included.map((ep) => ({
  id: videoId(ep),
  subject_code: SUBJECT_CODE,
  video_title: ep.title,
  video_url: `https://www.youtube-nocookie.com/embed/${ep.yt}`,
  thumbnail_url: '',
  unit_no: ep.unit_no,
  lesson_no: ep.lesson_no,
  unit_title: unitTitle(ep.unit_no),
  language: 'French',
  learning_objectives: ep.objectives,
  tags: 'histoire',
  duration_min: ep.duration_min,
  updated_at: now,
}));

const quizzes = included.flatMap((ep) => ep.questions.map((q, i) => {
  if (q.options.length !== 4 || !q.options.includes(q.correct_answer)) {
    throw new Error(`${ep.key} Q${i + 1}: correct_answer must be one of 4 options`);
  }
  const id = `${SUBJECT_CODE}_Ch${ep.unit_no}_L${ep.lesson_no}_Q${String(i + 1).padStart(2, '0')}_MCQ`;
  return {
    id,
    subject_code: SUBJECT_CODE,
    Chapter_Number: String(ep.unit_no),
    Subchapter_Number: String(ep.lesson_no),
    unit: unitTitle(ep.unit_no),
    video_title: ep.title,
    question_type: 'MCQ',
    language: 'fr',
    difficulty: q.difficulty,
    question: q.question,
    options: JSON.stringify(q.options),
    correct_answer: q.correct_answer,
    alternatives: '[]',
    explanation: q.explanation,
    hint: q.hints[0],
    hint1: q.hints[0],
    hint2: q.hints[1],
    hint3: q.hints[2],
    good_response: `Bravo ! Bonne réponse : ${q.retiens}.`,
    wrong_response: `Pas tout à fait, mais continue ! Retiens que ${q.retiens}.`,
    tags: JSON.stringify([SUBJECT_CODE, `Ch${ep.unit_no}`]),
    source_doc: SOURCE_DOC,
    created_at: now,
    updated_at: now,
  };
}));

const units = content.units
  .map((u) => ({
    unitId: `${SUBJECT_CODE}-U${u.unit_no}`,
    title: u.title,
    order: u.unit_no,
    lessons: included
      .filter((ep) => ep.unit_no === u.unit_no)
      .sort((a, b) => a.lesson_no - b.lesson_no)
      .map((ep) => ({ lessonId: videoId(ep), title: ep.title, type: 'video', order: ep.lesson_no })),
  }))
  .filter((u) => u.lessons.length > 0);

const course = {
  subject: 'history',
  level_id: 'ns1',
  coming_soon: false,
  name: content.course.name,
  display_name: content.course.name,
  description: content.course.description,
  units,
  number_of_units: units.length,
  number_of_lessons: included.length,
  length: included.reduce((s, ep) => s + ep.duration_min, 0),
  updated_at: now,
};

// ── Report ──
console.log(`${DRY ? '[dry-run] ' : ''}course ${COURSE_ID}: ${units.length} units, ${included.length} lessons, ${course.length} min`);
for (const u of units) {
  console.log(`  ${u.unitId} ${u.title}`);
  for (const l of u.lessons) console.log(`    ${l.lessonId}  ${l.title}  -> ${videos.find((v) => v.id === l.lessonId).video_url}`);
}
console.log(`videos: ${videos.length}   quizzes: ${quizzes.length}`);
for (const q of quizzes) console.log(`  ${q.id}  [${q.difficulty}] ${q.question}  => ${q.correct_answer}`);
if (skipped.length) {
  console.log(`SKIPPED (no YouTube ID yet): ${skipped.map((e) => `${e.key} "${e.title}"`).join(', ')}`);
} else {
  console.log('skipped: none');
}
if (DRY) {
  console.log('\n[dry-run] sample docs:');
  console.log(JSON.stringify({ course: { ...course, units: course.units.slice(0, 1) }, video: videos[0], quiz: quizzes[0] }, null, 2));
  process.exit(0);
}

// ── Firestore ──
function loadServiceAccount() {
  const env = fs.readFileSync('.env.local', 'utf8');
  const m = env.match(/FIREBASE_SERVICE_ACCOUNT_JSON=(.*)/);
  if (!m) throw new Error('FIREBASE_SERVICE_ACCOUNT_JSON not found in .env.local');
  const v = m[1].trim().replace(/^["']|["']$/g, '');
  const text = v.replace(/\\n/g, '\n').replace(/\\"/g, '"').replace(/\\\\/g, '\\');
  const projectId = text.match(/"project_id":\s*"([^"]+)"/)?.[1];
  const clientEmail = text.match(/"client_email":\s*"([^"]+)"/)?.[1];
  const privateKey = text.match(/-----BEGIN PRIVATE KEY-----[\s\S]*?-----END PRIVATE KEY-----\n?/)?.[0];
  if (!projectId || !clientEmail || !privateKey) throw new Error('could not extract SA fields');
  return { projectId, clientEmail, privateKey };
}
initializeApp({ credential: cert(loadServiceAccount()) });
const db = getFirestore();

const targets = [
  db.collection('courses').doc(COURSE_ID),
  ...videos.map((v) => db.collection('videos').doc(v.id)),
  ...quizzes.map((q) => db.collection('quizzes').doc(q.id)),
];
const existing = await db.getAll(...targets);
const backup = existing.filter((s) => s.exists).map((s) => ({ path: s.ref.path, data: s.data() }));
let courseCreatedAt = Timestamp.now();
const prevCourse = existing[0];
if (prevCourse.exists && prevCourse.data().created_at) courseCreatedAt = prevCourse.data().created_at;
if (backup.length) {
  const dir = path.join(os.homedir(), 'EdLight-Academy-backups');
  fs.mkdirSync(dir, { recursive: true });
  const file = path.join(dir, `hist-ns1_before_${now.replace(/[:.]/g, '-')}.json`);
  fs.writeFileSync(file, JSON.stringify(backup, null, 2));
  console.log(`backed up ${backup.length} existing docs -> ${file}`);
} else {
  console.log('no existing target docs (nothing to back up)');
}

const batch = db.batch();
batch.set(targets[0], { ...course, created_at: courseCreatedAt });
for (const v of videos) batch.set(db.collection('videos').doc(v.id), v);
for (const q of quizzes) {
  const prev = existing.find((s) => s.ref.path === `quizzes/${q.id}`);
  batch.set(db.collection('quizzes').doc(q.id), prev?.exists && prev.data().created_at ? { ...q, created_at: prev.data().created_at } : q);
}
await batch.commit();
console.log(`wrote courses/${COURSE_ID}, ${videos.length} videos, ${quizzes.length} quizzes`);
