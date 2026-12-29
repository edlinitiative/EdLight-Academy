/**
 * Révision hub (design pack screen 10, "Mon espace de révision"), pure.
 *
 *   buildRevisionHub(input) → { stats, rows, primary }
 *
 * Three counts, all real:
 *   À revoir      due mistakes (utils/review isDue) + saved questions
 *   Maîtrisées    chapters Maîtrisé inside the filière's scope (useMasteryScope)
 *   Aujourd'hui   today's set still to do (the ONE today: diagnostic, weak set
 *                 or Entraînement du jour; 0 once done) + mistakes whose spaced
 *                 return falls later today
 *
 * Four rows, each one existing feature, each with one real meta line joined
 * by META_SEP (" / "):
 *   mistakes   Mes erreurs              "3 à revoir / Mathématiques"
 *   flashcards Fiches de révision       "5 cartes / Nombres complexes (Partie 2)"
 *   saved      À revoir                 "2 questions / Mathématiques"
 *   smart      Révision intelligente    today's meta ("10 questions / 15 min")
 *
 * Primary ("Réviser maintenant"): due mistakes first, else today's set (a
 * guest's first step keeps its own name, "Mesurer mon niveau"), else the
 * saved questions. Nothing to revise: no primary.
 *
 * `null` values mean "still loading": the screen shows "•••", never a
 * premature 0.
 */
import { isDue, nextReviewAt, soonestReviewAt, type ReviewMap } from './review';
import type { TodayKind } from './today';
import { DIAGNOSTIC_QUESTIONS } from './today';
import { subjectLabel } from './subjectName';

const SEP = ' / ';
const DAY_MS = 86_400_000;

export type RevisionRowKey = 'mistakes' | 'flashcards' | 'saved' | 'smart';

export type RevisionTodayInput = {
  kind: TodayKind;
  /** The today button's words ("Mesurer mon niveau", "Entraînement du jour", "Mon plan"). */
  label: string;
  /** "10 questions / 15 min", "Q 7/20 / 18 min", "Fait / 8/10". */
  meta: string | null;
  /** 'daily' only: practice day, or an Examen blanc / Bac blanc day. */
  variant?: 'practice' | 'mock' | 'bacBlanc';
  /** weak-set: its question count (TodayStart.count). */
  setCount?: number | null;
};

export type RevisionDeck = {
  lessonTitle: string;
  /** Flashcards of that lesson (gradable quiz-bank cards). */
  cards: number;
};

export type RevisionHubInput = {
  review: ReviewMap;
  now: number;
  /** End of the student's local day (epoch ms, exclusive). */
  endOfDay: number;
  /** Display subjects of the due mistakes (deduped by the builder). */
  dueSubjects: string[];
  savedCount: number;
  /** Display subjects of the saved questions, newest first. */
  savedSubjects: string[];
  /** null while the scope is loading. */
  mastered: number | null;
  masteryTotal: number | null;
  /** null while the today resolver is loading. */
  today: RevisionTodayInput | null;
  /** Today's daily size (todayDailySize). */
  dailyCount: number;
  /** The last lesson's deck; null = no lesson opened yet; 'loading' while the catalogue loads. */
  deck: RevisionDeck | null | 'loading';
  ht?: boolean;
};

export type RevisionStat = { key: 'toReview' | 'mastered' | 'today'; label: string; value: number | null; accessibilityLabel: string };

export type RevisionRow = {
  key: RevisionRowKey;
  title: string;
  /** One line; null while loading. */
  meta: string | null;
  accessibilityLabel: string;
};

export type RevisionPrimary = { kind: 'mistakes' | 'today' | 'saved'; label: string; accessibilityLabel: string };

export type RevisionHub = {
  stats: RevisionStat[];
  rows: RevisionRow[];
  primary: RevisionPrimary | null;
  dueCount: number;
  /** Nothing in any pile and nothing planned today (the screen's one empty line). */
  empty: boolean;
};

/** Questions of today's set still to do (0 once done), or null while unknown. */
export function todayQuestionsOf(today: RevisionTodayInput | null, dailyCount: number): number | null {
  if (!today) return null;
  switch (today.kind) {
    case 'done': return 0;
    case 'diagnostic': return DIAGNOSTIC_QUESTIONS;
    case 'diagnostic-resume': {
      // meta "Q 7/20 / 18 min": on question 7 of 20 → 14 left.
      const m = /Q\s*(\d+)\s*\/\s*(\d+)/.exec(today.meta ?? '');
      if (!m) return DIAGNOSTIC_QUESTIONS;
      return Math.max(0, Number(m[2]) - Number(m[1]) + 1);
    }
    case 'weak-set': return Math.max(0, Math.round(today.setCount ?? dailyCount));
    case 'daily':
      // An Examen blanc / Bac blanc day is one sitting, not a question count.
      return today.variant === 'mock' || today.variant === 'bacBlanc' ? 1 : Math.max(0, Math.round(dailyCount));
    default: return null;
  }
}

/** Mistakes not due now whose spaced return comes before the end of today. */
export function laterTodayCount(review: ReviewMap, now: number, endOfDay: number): number {
  let n = 0;
  for (const e of Object.values(review ?? {})) {
    if (!e || isDue(e, now)) continue;
    const at = nextReviewAt(e);
    if (at != null && at > now && at < endOfDay) n += 1;
  }
  return n;
}

const uniq = (xs: string[]) => Array.from(new Set(xs.map((x) => String(x ?? '').trim()).filter(Boolean)));

/** "Mathématiques" for one subject, "3 matières" for several, null for none. */
function subjectsPart(subjects: string[], ht: boolean): string | null {
  const u = uniq(subjects);
  if (u.length === 0) return null;
  if (u.length === 1) return subjectLabel(u[0]);
  return ht ? `${u.length} matyè` : `${u.length} matières`;
}

/** "demain" / "dans 3 j" for the next spaced return. */
export function nextReturnLabel(at: number, now: number, endOfDay: number, ht = false): string {
  if (at < endOfDay) return ht ? 'jodi a' : "aujourd'hui";
  const days = Math.ceil((at - endOfDay + 1) / DAY_MS);
  if (days <= 1) return ht ? 'demen' : 'demain';
  return ht ? `nan ${days} j` : `dans ${days} j`;
}

export function buildRevisionHub(input: RevisionHubInput): RevisionHub {
  const ht = !!input.ht;
  const tr = (fr: string, h: string) => (ht ? h : fr);
  const { review, now, endOfDay } = input;

  const dueCount = Object.values(review ?? {}).filter((e) => isDue(e, now)).length;
  const savedCount = Math.max(0, input.savedCount | 0);
  const todayQ = todayQuestionsOf(input.today, input.dailyCount);
  const later = laterTodayCount(review, now, endOfDay);
  const todayValue = todayQ == null ? null : todayQ + later;

  const stats: RevisionStat[] = [
    {
      key: 'toReview', label: tr('À revoir', 'Pou revize'), value: dueCount + savedCount,
      accessibilityLabel: tr(`${dueCount + savedCount} à revoir`, `${dueCount + savedCount} pou revize`),
    },
    {
      key: 'mastered', label: tr('Maîtrisées', 'Metrize'), value: input.mastered,
      accessibilityLabel: input.mastered == null ? tr('Maîtrisées, chargement', 'Metrize, n ap chaje')
        : input.masteryTotal ? tr(`${input.mastered} chapitres maîtrisés sur ${input.masteryTotal}`, `${input.mastered} chapit metrize sou ${input.masteryTotal}`)
          : tr(`${input.mastered} chapitres maîtrisés`, `${input.mastered} chapit metrize`),
    },
    {
      key: 'today', label: tr("Aujourd'hui", 'Jodi a'), value: todayValue,
      accessibilityLabel: todayValue == null ? tr("Aujourd'hui, chargement", 'Jodi a, n ap chaje')
        : tr(`${todayValue} pour aujourd'hui`, `${todayValue} pou jodi a`),
    },
  ];

  // Mes erreurs
  const soon = dueCount === 0 ? soonestReviewAt(review, now) : null;
  const mistakesMeta = dueCount > 0
    ? [tr(`${dueCount} à revoir`, `${dueCount} pou revize`), subjectsPart(input.dueSubjects, ht)].filter(Boolean).join(SEP)
    : soon != null ? tr(`Prochaine ${nextReturnLabel(soon, now, endOfDay)}`, `Pwochen ${nextReturnLabel(soon, now, endOfDay, true)}`)
      : tr('Rien à revoir', 'Anyen pou revize');

  // Fiches de révision
  const deck = input.deck;
  const deckMeta = deck === 'loading' ? null
    : deck == null ? tr('Choisir une leçon', 'Chwazi yon leson')
      : [deck.cards > 0 ? tr(`${deck.cards} ${deck.cards > 1 ? 'cartes' : 'carte'}`, `${deck.cards} kat`) : null, deck.lessonTitle].filter(Boolean).join(SEP);

  // À revoir (saved)
  const savedMeta = savedCount > 0
    ? [tr(`${savedCount} ${savedCount > 1 ? 'questions' : 'question'}`, `${savedCount} kesyon`), subjectsPart(input.savedSubjects, ht)].filter(Boolean).join(SEP)
    : tr('Aucune question enregistrée', 'Pa gen kesyon ki anrejistre');

  // Révision intelligente: today's set, in the same words as Home / Mon Bac.
  const t = input.today;
  // today.meta joins with " / "; this screen uses META_SEP like every row.
  const tMeta = t?.meta ? t.meta.split(' / ').map((x) => x.trim()).join(SEP) : null;
  const smartMeta = !t ? null
    : t.kind === 'diagnostic' || t.kind === 'diagnostic-resume'
      // One line: the step's name and its size ("Mesurer mon niveau / 20 questions").
      ? [t.label === tr('Reprendre', 'Kontinye') ? tr('Mesurer mon niveau', 'Mezire nivo mwen') : t.label, tMeta?.split(SEP)[0]].filter(Boolean).join(SEP)
      : tMeta ?? t.label;

  const row = (key: RevisionRowKey, title: string, meta: string | null): RevisionRow => ({
    key, title, meta, accessibilityLabel: [title, meta].filter(Boolean).join(', '),
  });
  const rows: RevisionRow[] = [
    row('mistakes', tr('Mes erreurs', 'Erè mwen yo'), mistakesMeta),
    row('flashcards', tr('Fiches de révision', 'Fich revizyon'), deckMeta),
    row('saved', tr('À revoir', 'Pou revize'), savedMeta),
    row('smart', tr('Révision intelligente', 'Revizyon entelijan'), smartMeta),
  ];

  const revise = tr('Réviser maintenant', 'Revize kounye a');
  let primary: RevisionPrimary | null = null;
  if (dueCount > 0) {
    primary = { kind: 'mistakes', label: revise, accessibilityLabel: tr(`Réviser maintenant, ${dueCount} erreurs`, `Revize kounye a, ${dueCount} erè`) };
  } else if (t && (t.kind === 'diagnostic' || t.kind === 'diagnostic-resume')) {
    // R10: a guest's first step keeps its one name on every screen.
    primary = { kind: 'today', label: t.label, accessibilityLabel: [t.label, t.meta].filter(Boolean).join(', ') };
  } else if (t && (t.kind === 'weak-set' || t.kind === 'daily')) {
    primary = { kind: 'today', label: revise, accessibilityLabel: [revise, t.meta].filter(Boolean).join(', ') };
  } else if (savedCount > 0) {
    primary = { kind: 'saved', label: revise, accessibilityLabel: tr(`Réviser maintenant, ${savedCount} questions`, `Revize kounye a, ${savedCount} kesyon`) };
  }

  const empty = dueCount === 0 && savedCount === 0 && t?.kind === 'done' && later === 0;
  return { stats, rows, primary, dueCount, empty };
}
