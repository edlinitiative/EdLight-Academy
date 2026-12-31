import React, { useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import useStore from '../contexts/store';
import { useColors, fonts, radius } from '../theme/theme';
import MathText from './MathText';
import ExamFigure from './ExamFigure';
import { splitEnumerations } from '../../../shared/question/layout';

/**
 * "I- Compétence Linguistique" → { numeral: 'I', name: 'Compétence Linguistique' }
 * Falls back to the raw title when no numeral prefix is found.
 */
function parseSectionTitle(raw: string): { numeral: string; name: string } {
  const m = /^\s*(?:section\s+)?([IVXLC]+|\d+)\s*[-–—.:)]\s*(.+)$/i.exec(raw);
  if (m && m[2]) return { numeral: m[1].toUpperCase(), name: m[2].trim() };
  return { numeral: '', name: raw.trim() };
}

/**
 * Exam text arrives with light markup (<br> tags, **bold** markers) that RN
 * Text renders literally — strip it to plain readable text.
 */
function cleanExamText(raw: unknown): string {
  return String(raw ?? '')
    .replace(/<br\s*\/?>/gi, '\n')
    .replace(/<\/?[a-z][^>]*>/gi, '')
    .replace(/[ \t]*\n[ \t]*/g, '\n')
    .replace(/\n{3,}/g, '\n\n')
    .trim();
}

/** Drop a paragraph that only repeats the start of an earlier one (the
 *  catalog often stores the consigne twice: in full, then truncated). */
export function dedupeParagraphs(text: string): string {
  const fold = (x: string) => x.toLowerCase().replace(/[^a-zà-ÿ0-9]+/gi, ' ').trim();
  const kept: string[] = [];
  for (const para of text.split(/\n{2,}/)) {
    const f = fold(para);
    if (f && kept.some((k) => fold(k).startsWith(f))) continue;
    kept.push(para);
  }
  return kept.join('\n\n');
}

/** "PARTIE A. Complétion de phrases" → "Partie A. Complétion de phrases":
 *  shouted words in sentence case; roman numerals and single letters stay. */
export function calmTitle(raw: string): string {
  return raw.replace(/[A-ZÀ-Þ]{2,}/g, (w) => (/^[IVXLC]+$/.test(w) ? w : w.charAt(0) + w.slice(1).toLocaleLowerCase('fr')));
}

/** "Partie A. Complétion" / "PARTIE A.- Complétion" → "Partie A · Complétion":
 *  the app's one separator between a part's label and its name. */
export function partTitle(raw: string): string {
  const calm = calmTitle(String(raw || '').trim());
  const m = calm.match(/^(partie|section|exercice|probl[eè]me)\s+([a-z0-9]{1,4})\s*[.:)\-–—]+\s*(.+)$/i);
  if (!m) return calm;
  const word = m[1].charAt(0).toLocaleUpperCase('fr') + m[1].slice(1).toLocaleLowerCase('fr');
  return `${word} ${m[2].toUpperCase()} / ${m[3].trim()}`;
}

// A consigne longer than this holds an embedded reading text: it goes in the
// folded text block instead of inline, so the question stays on screen.
const LONG_INSTRUCTIONS = 280;
// A reading text longer than this is folded to its first 4 lines.
const FOLD_CHARS = 200;

/** Stable id of a reading text: questions that share it share its open state. */
export function passageKey(text: string): string {
  return `${text.length}:${text.slice(0, 80)}`;
}

/**
 * What the block shows, from the raw section fields: the part line, the
 * consigne inline (in full; dropped when it only repeats the title), and the
 * reading text (the passage, or a consigne long enough to hold one) for the
 * folded block. Pure.
 */
export function sectionContextParts({ title, instructions, passage }: { title?: string | null; instructions?: string | null; passage?: string | null }): {
  title: string;
  instruction: string;
  panel: string;
} {
  const safeTitle = partTitle(cleanExamText(title));
  const safeInstructions = splitEnumerations(dedupeParagraphs(cleanExamText(instructions)));
  const safePassage = cleanExamText(passage);
  const fold = (x: string) => x.toLowerCase().replace(/[^a-zà-ÿ0-9]+/gi, ' ').trim();
  const repeatsTitle = !!safeInstructions && !!safeTitle && fold(safeTitle).includes(fold(safeInstructions));
  const long = safeInstructions.length > LONG_INSTRUCTIONS;
  const instruction = safeInstructions && !long && !repeatsTitle ? safeInstructions : '';
  const panel = [long ? safeInstructions : '', safePassage].filter(Boolean).join('\n\n');
  return { title: safeTitle, instruction, panel };
}

/**
 * The reading text, folded to its first 4 lines with "Lire le texte" under
 * it; open, the whole text and "Réduire". One tonal block, corner 10.
 */
function PassageBlock({ text, open, onToggle, t }: {
  text: string;
  open: boolean;
  onToggle: () => void;
  t: (fr: string, ht: string) => string;
}) {
  const colors = useColors();
  const textStyle = { fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.ink };
  const label = open ? t('Réduire', 'Redui') : t('Lire le texte', 'Li tèks la');
  // About 4 lines at 15pt fit ~200 characters: a shorter text just shows.
  const foldable = text.length > FOLD_CHARS || text.split('\n').length > 4;
  if (!foldable) {
    return (
      <View style={{ backgroundColor: colors.surface, borderRadius: radius.card, paddingHorizontal: 16, paddingVertical: 14 }}>
        <MathText text={text} style={textStyle} />
      </View>
    );
  }
  return (
    <View style={{ backgroundColor: colors.surface, borderRadius: radius.card, paddingHorizontal: 16, paddingTop: 14, paddingBottom: 4 }}>
      {open
        ? <MathText text={text} style={textStyle} />
        : <Text style={textStyle} numberOfLines={4}>{text}</Text>}
      <TouchableOpacity
        onPress={onToggle}
        activeOpacity={0.6}
        hitSlop={{ top: 6, bottom: 6, left: 8, right: 8 }}
        style={{ alignSelf: 'flex-start', minHeight: 40, justifyContent: 'center' }}
        accessibilityRole="button"
        accessibilityState={{ expanded: open }}
        accessibilityLabel={label}
      >
        <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.azure }}>{label}</Text>
      </TouchableOpacity>
    </View>
  );
}

/**
 * Section context shown above each question (the web's SectionHeader +
 * ReadingPassage), on full papers and on practice sets (a copied question's
 * baked `context`, utils/questionContext):
 *
 * - a slim part line (with the question's points on a paper);
 * - the consigne in full under it, 15 muted: it says what to do, so it is
 *   never folded away;
 * - the reading text folded to 4 lines with "Lire le texte". Its open state
 *   belongs to the text (`openPassageKey`, held by the screen), so it stays
 *   open across the questions that share it.
 */
export default function ExamSectionContext({
  title,
  instructions,
  passage,
  isSectionStart = true,
  trailing,
  trailingA11y,
  flat = false,
  openPassageKey,
  onPassageToggle,
  statement,
  statementFigure,
}: {
  /** The statement shared with the group's first question, shown in full. */
  statement?: string | null;
  statementFigure?: string | null;
  /** No rule under the block (practice sets separate by spacing). */
  flat?: boolean;
  /** A right-aligned value on the part line (the question's "4 pts"). */
  trailing?: string;
  trailingA11y?: string;
  title: string;
  instructions?: string | null;
  passage?: string | null;
  /** Kept for callers; the consigne now shows on every question. */
  isSectionStart?: boolean;
  /** The open reading text (passageKey), when the screen holds the state. */
  openPassageKey?: string | null;
  onPassageToggle?: (key: string | null) => void;
}) {
  const colors = useColors();
  void isSectionStart;
  const [localOpen, setLocalOpen] = useState<string | null>(null);
  const language = useStore((s) => s.language);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  const { title: safeTitle, instruction, panel } = sectionContextParts({ title, instructions, passage });
  const stem = splitEnumerations(cleanExamText(statement));
  if (!safeTitle && !instruction && !panel && !stem) return null;

  const key = panel ? passageKey(panel) : '';
  const controlled = onPassageToggle != null;
  const open = !!panel && (controlled ? openPassageKey === key : localOpen === key);
  const toggle = () => {
    const next = open ? null : key;
    if (controlled) onPassageToggle!(next); else setLocalOpen(next);
  };

  const { numeral, name } = parseSectionTitle(safeTitle);
  const displayTitle = numeral ? t(`Section ${numeral} / ${name}`, `Seksyon ${numeral} / ${name}`) : safeTitle;

  return (
    <View style={flat ? { marginBottom: 16, gap: 8 } : { marginBottom: 20, paddingBottom: 12, gap: 8, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      {safeTitle ? (
        <View accessibilityRole="header" style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 24 }}>
          <Text style={{ flex: 1, fontFamily: fonts.bold, fontSize: 15, lineHeight: 19, color: colors.muted }} numberOfLines={2}>{displayTitle}</Text>
          {trailing ? (
            <Text
              accessibilityLabel={trailingA11y}
              style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 19, color: colors.muted, fontVariant: ['tabular-nums'] }}
            >
              {trailing}
            </Text>
          ) : null}
        </View>
      ) : null}

      {instruction ? (
        <MathText text={instruction} style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 21, color: colors.muted }} />
      ) : null}

      {panel ? <PassageBlock text={panel} open={open} onToggle={toggle} t={t} /> : null}

      {stem ? (
        <View style={{ backgroundColor: colors.surface, borderRadius: radius.card, paddingHorizontal: 16, paddingVertical: 14, gap: 12 }}>
          <MathText text={stem} style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.ink }} />
          {statementFigure ? <ExamFigure description={statementFigure} /> : null}
        </View>
      ) : null}
    </View>
  );
}
