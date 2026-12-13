#!/usr/bin/env node
/**
 * Set `school` on every université exam in public/exam_catalog.json, so the
 * exam browser can filter by school (FMP, INAGHEI, FDS, prep centres, ...).
 *
 * The label is derived from the exam's _source_file and title by the RULES
 * below (first match wins). An exam that already carries a `school` keeps it
 * unless the value is a known alias, which is rewritten to the canonical label.
 * Bac and 9e exams are national MENFP exams and get no `school`.
 *
 *   node scripts/add_exam_schools.mjs            # write
 *   node scripts/add_exam_schools.mjs --dry-run  # print the mapping only
 */
import fs from 'node:fs';

const CATALOG = 'public/exam_catalog.json';
const DRY = process.argv.includes('--dry-run');

const UEH = (name) => `${name} (UEH)`;
// [pattern tested on "<source file> <title> <first section title>", label]
const RULES = [
  [/pr[ée]fac/i, 'Transition Préfac (centre de préparation)'],
  [/odontolog/i, UEH("Faculté d'Odontologie")],
  [/fmp|m[ée]decine et (de )?pharmacie/i, UEH('Faculté de Médecine et de Pharmacie')],
  [/fdse-inaghei/i, UEH('FDSE / INAGHEI')],
  [/fe-2\.pdf|ethnologie/i, UEH("FDSE / Faculté d'Ethnologie")],
  [/inaghei|institut national d.administration/i, UEH('INAGHEI')],
  [/fdse|droit et des sciences [ée]conomiques/i, UEH('Faculté de Droit et des Sciences Économiques')],
  [/fasch|sciences humaines/i, UEH('Faculté des Sciences Humaines')],
  [/\bfds\b|fds[-_]|_fds|facult[ée] des sciences/i, UEH('Faculté des Sciences')],
  [/ctpea/i, 'CTPEA'],
  [/enst|nationale sup[ée]rieure de technologie/i, 'ENST'],
  [/infirmi|sant[ée] publique|minist[eè]re de la sant/i, 'Examen d\'État des infirmières (MSPP)'],
  [/entit[ée] non indiqu|universit[ée] d.[ée]tat d.ha[iï]ti/i, 'UEH (faculté non indiquée)'],
];

function schoolOf(exam) {
  const hay = `${exam._source_file || ''} ${exam.exam_title || ''} ${exam.sections?.[0]?.section_title || ''}`;
  for (const [re, label] of RULES) if (re.test(hay)) return label;
  return null;
}

const catalog = JSON.parse(fs.readFileSync(CATALOG, 'utf8'));
const counts = {};
const unknown = [];
for (const exam of catalog) {
  if (exam.level !== 'universite') continue;
  // An explicit value set at import time wins when it maps to a known label
  // (normalises agent-written variants); otherwise derive from the source.
  const fromExplicit = exam.school ? schoolOf({ exam_title: exam.school }) : null;
  const label = fromExplicit || schoolOf(exam) || exam.school || null;
  if (!label) unknown.push(`${exam.exam_id} ${exam._source_file} ${exam.exam_title?.slice(0, 60)}`);
  exam.school = label;
  counts[label] = (counts[label] || 0) + 1;
}
console.table(counts);
if (unknown.length) {
  console.error(`✖ ${unknown.length} université exam(s) without a school — add a rule:`);
  unknown.forEach((u) => console.error('  ' + u));
  process.exitCode = 1;
}
if (!DRY) fs.writeFileSync(CATALOG, JSON.stringify(catalog));
