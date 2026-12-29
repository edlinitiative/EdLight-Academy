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

/** The maths drawings: the solids plus three variants. */
export const MATH_ARTS = ['math', 'mathCurve', 'mathCompass', 'mathFraction'] as const;
export type MathArtName = (typeof MATH_ARTS)[number];

const MATH_TOPICS: [RegExp, MathArtName][] = [
  [/fonction|d[ée]riv|limite|courbe|graph|int[ée]gral|primitive|logarithm|exponentiel|continuit|variation|asymptot|tangente/i, 'mathCurve'],
  [/g[ée]om[ée]tr|triangle|cercle|vecteur|barycentr|trigonom|angle|produit scalaire|droite|plan |thal[èe]s|pythagor|rotation|translation|homoth|isom[ée]tr|conique/i, 'mathCompass'],
  [/espace|solide|volume|cube|sph[èe]re|pyramide|statisti|probabilit|d[ée]nombrement|combinatoire/i, 'math'],
  [/fraction|alg[èe]br|[ée]quation|in[ée]quation|nombre|complexe|calcul|polyn[ôo]m|arithm|suite|divisib|puissance|racine|syst[èe]me|matrice|ensemble|logique/i, 'mathFraction'],
];

function hashKey(s: string): number {
  let h = 0x811c9dc5;
  for (let i = 0; i < s.length; i++) {
    h ^= s.charCodeAt(i);
    h = Math.imul(h, 0x01000193);
  }
  return h >>> 0;
}

/**
 * Which maths drawing for a chapter / topic / lesson key (a title such as
 * "Les fonctions logarithmes", or an id). Keywords first, so a chapter gets a
 * picture that fits it; otherwise a stable hash spreads keys over the four,
 * so the same key always gets the same picture on every screen and phone.
 */
export function mathArtFor(key: string): MathArtName {
  const k = (key ?? '').toString();
  for (const [re, name] of MATH_TOPICS) if (re.test(k)) return name;
  return MATH_ARTS[hashKey(k.trim().toLowerCase()) % MATH_ARTS.length];
}

/**
 * The drawing for a subject, varied by topic for maths: pass the chapter /
 * lesson title or id as `topicKey`. Other subjects keep their one drawing.
 */
export function subjectArtFor(subject: unknown, topicKey?: string | null): SubjectIllustrationName | MathArtName {
  const name = subjectIllustrationName(subject);
  if (name === 'math' && topicKey) return mathArtFor(topicKey);
  return name;
}
