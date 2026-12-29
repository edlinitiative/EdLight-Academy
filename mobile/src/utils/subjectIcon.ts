// Small line icon for an exam/practice subject (round 12, Ted 2026-12-28):
// rows on the Examens surfaces carry a 20pt lucide glyph in colors.muted, the
// EdLight Code look. One map here so every screen picks the same glyph.
// Accepts a canonical subject (what `normalizeSubject` returns) or a raw
// label ("Chimie NS1", "Matematik"); BookOpen when nothing matches.
import {
  BookOpen, Calculator, Atom, FlaskConical, Leaf, TrendingUp, Landmark,
  Brain, Languages, MessagesSquare, BookText, Monitor, Music,
} from 'lucide-react-native';

const EXACT: Record<string, any> = {
  'Mathématiques': Calculator,
  'Physique': Atom,
  'Chimie': FlaskConical,
  'SVT': Leaf,
  'Économie': TrendingUp,
  'Histoire-Géo': Landmark,
  'Philosophie': Brain,
  'Anglais': Languages,
  // Distinct from Anglais: the two often sit on adjacent rows (R12).
  'Espagnol': MessagesSquare,
  'Français': BookText,
  'Kreyòl': BookText,
  'Informatique': Monitor,
  'Art & Musique': Music,
};

const HINTS: Array<[RegExp, any]> = [
  [/math|matematik|alg[eè]bre|g[ée]om[ée]trie/i, Calculator],
  [/physique|fizik/i, Atom],
  [/chimie|chimi/i, FlaskConical],
  [/svt|biolog|science.*vie/i, Leaf],
  [/[ée]cono|ekono/i, TrendingUp],
  [/histoire|istwa|g[ée]ograph|jewograf/i, Landmark],
  [/philo|filozofi|[ée]thique/i, Brain],
  [/espagnol|panyòl|spanish/i, MessagesSquare],
  [/anglais|angle|english|langue/i, Languages],
  [/fran[çc]ais|franse|krey[òo]l|litt[ée]rature/i, BookText],
  [/informatique|enfòmatik|computer/i, Monitor],
  [/\bart\b|musique|mizik/i, Music],
];

/** Lucide icon component for a subject — BookOpen when unknown. */
export function subjectIcon(subject: unknown): any {
  const s = String(subject ?? '').trim();
  if (!s) return BookOpen;
  if (EXACT[s]) return EXACT[s];
  for (const [re, Icon] of HINTS) if (re.test(s)) return Icon;
  return BookOpen;
}
