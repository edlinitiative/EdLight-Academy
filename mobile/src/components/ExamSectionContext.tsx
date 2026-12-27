import React, { useState } from 'react';
import { View, Text, ScrollView, TouchableOpacity } from 'react-native';
import { ChevronDown, ChevronUp, BookOpen } from 'lucide-react-native';
import useStore from '../contexts/store';
import { useColors, typeScale, fonts } from '../theme/theme';
import MathText from './MathText';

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

// Instructions longer than this hold an embedded reading text — render them in
// the capped scrollable card instead of inline, so the question stays on screen.
const LONG_INSTRUCTIONS = 280;

function PassageCard({ passage, label = 'Texte à lire' }: { passage: string; label?: string }) {
  const colors = useColors();
  // The reading passage as the one fill block on the screen: square, no
  // shadow, height-capped so the question stays in view.
  return (
    <View style={{ backgroundColor: colors.surface, maxHeight: 260, overflow: 'hidden' }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, paddingHorizontal: 16, paddingTop: 14 }}>
        <BookOpen color={colors.muted} size={15} />
        <Text style={{ fontFamily: fonts.heading, fontSize: 14, color: colors.ink }}>{label}</Text>
      </View>
      <ScrollView
        nestedScrollEnabled
        showsVerticalScrollIndicator
        style={{ maxHeight: 216 }}
        contentContainerStyle={{ paddingHorizontal: 16, paddingTop: 8, paddingBottom: 16 }}
      >
        <MathText text={passage} style={[typeScale.body, { fontSize: 15, lineHeight: 23, color: colors.ink }]} />
      </ScrollView>
    </View>
  );
}

/**
 * Section context shown above each question — the web's SectionHeader +
 * ReadingPassage (src/pages/ExamTake.tsx), on every question of the section:
 *
 * - a slim title row, with the SHORT instructions (≤ 200 chars) open under it
 *   by default and a chevron to fold them away;
 * - long instructions (an embedded reading text) or the section's passage in
 *   an always-visible, height-capped card.
 *
 * It used to hide the instructions behind a collapsed "Consignes" chip even on
 * the section's first question, so the actual task ("Recopier et compléter
 * judicieusement les phrases suivantes") was invisible, and it announced each
 * section with a heavy "NOUVELLE SECTION" card the web never had.
 */
const SHORT_INSTRUCTIONS = 200;

export default function ExamSectionContext({
  title,
  instructions,
  passage,
}: {
  title: string;
  instructions?: string | null;
  passage?: string | null;
  /** Kept for callers; the header now reads the same on every question. */
  isSectionStart?: boolean;
}) {
  const colors = useColors();
  const [collapsed, setCollapsed] = useState(false);
  const language = useStore((s) => s.language);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  const safeTitle = calmTitle(cleanExamText(title));
  const safeInstructions = dedupeParagraphs(cleanExamText(instructions));
  const safePassage = cleanExamText(passage);
  const shortInstructions = safeInstructions && safeInstructions.length <= SHORT_INSTRUCTIONS ? safeInstructions : '';
  const panelText = safePassage || (safeInstructions.length > SHORT_INSTRUCTIONS ? safeInstructions : '');

  if (!safeTitle && !safeInstructions && !safePassage) return null;

  const { numeral, name } = parseSectionTitle(safeTitle);
  const displayTitle = numeral ? t(`Section ${numeral} · ${name}`, `Seksyon ${numeral} · ${name}`) : safeTitle;

  return (
    <View style={{ marginBottom: 20, paddingBottom: 16, gap: 8, borderBottomWidth: 1, borderBottomColor: colors.border }}>
      {safeTitle ? (
        <TouchableOpacity
          activeOpacity={shortInstructions ? 0.6 : 1}
          disabled={!shortInstructions}
          onPress={() => setCollapsed((c) => !c)}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 32 }}
          accessibilityRole={shortInstructions ? 'button' : 'header'}
          accessibilityState={shortInstructions ? { expanded: !collapsed } : undefined}
          accessibilityLabel={shortInstructions
            ? `${displayTitle}. ${collapsed ? t('Afficher les instructions', 'Montre konsiy yo') : t('Masquer les instructions', 'Kache konsiy yo')}`
            : displayTitle}
        >
          <Text style={{ flex: 1, fontFamily: fonts.heading, fontSize: 15, lineHeight: 20, color: colors.muted }}>{displayTitle}</Text>
          {shortInstructions
            ? (collapsed ? <ChevronDown color={colors.muted} size={18} /> : <ChevronUp color={colors.muted} size={18} />)
            : null}
        </TouchableOpacity>
      ) : null}

      {shortInstructions && !collapsed ? (
        <MathText text={shortInstructions} style={[typeScale.bodyMd, { fontFamily: fonts.regular, fontSize: 14, lineHeight: 20, color: colors.faint }]} />
      ) : null}

      {panelText ? (
        <PassageCard
          passage={panelText}
          label={safePassage ? t('Texte à lire', 'Tèks pou li') : t('Consignes et texte', 'Konsiy ak tèks')}
        />
      ) : null}
    </View>
  );
}
