/**
 * Subject (any form: "Mathématiques", "Chimie NS1", "PHYS", a course object)
 * → which drawing. Leans on theme/subjectAccent's resolver so the drawing and
 * the accent always agree; Anglais and Espagnol share an accent but not a
 * drawing, so they are told apart here.
 */
import { subjectAccentKey, type SubjectAccentKey } from '../../theme/subjectAccent';
import type { SubjectIllustrationName } from './registry';

const BY_ACCENT: Record<SubjectAccentKey, SubjectIllustrationName> = {
  math: 'math',
  physics: 'physics',
  chemistry: 'chemistry',
  svt: 'svt',
  history: 'history',
  french: 'french',
  languages: 'english',
  economics: 'economics',
  philosophy: 'philosophy',
  informatics: 'informatics',
  kreyol: 'kreyol',
  art: 'art',
  health: 'svt',
  general: 'generic',
};

const SPANISH = /espagnol|pany[òo]l|spanish|^ES$/i;

function strings(subject: unknown): string[] {
  if (typeof subject === 'string') return [subject];
  if (subject && typeof subject === 'object') {
    const o = subject as Record<string, unknown>;
    return [o.code, o.subject, o.name].filter((v): v is string => typeof v === 'string');
  }
  return [];
}

export function subjectIllustrationName(subject: unknown): SubjectIllustrationName {
  const key = subjectAccentKey(subject);
  if (!key) return 'generic';
  if (key === 'languages' && strings(subject).some((s) => SPANISH.test(s.trim()))) return 'spanish';
  return BY_ACCENT[key];
}
