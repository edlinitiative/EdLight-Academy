/**
 * Home's distinct sections (Ted, 2026-12-28: "as dynamic as possible… design
 * forward… courses, quizzes, exams, arena, games — without being too
 * crowded"). Each section is a different visual form so Home never reads as
 * a list: the tonal plan hero (today's curriculum item) or the exam in
 * progress, the plan's quiet line, a row of quiet Explorer shortcuts, a slim
 * readiness strip, "Mon école" and a game rail. Real data only; a section
 * whose data is missing is not rendered by the screen.
 */
import React from 'react';
import { View, Text, ScrollView, useWindowDimensions } from 'react-native';
import { Press, ProgressRing, StatNumber, Meter, Label, MiniBar, HeroBlock, ValueRow, quietGrey, META_SEP } from '../bd';
import StatusTag from '../ui/StatusTag';
import { skillStateLabel, type SkillState } from '../../utils/skills';
import { useTheme, fonts, CORNER } from '../../theme/theme';
import { Target, FileText, Gauge, Calendar, Check, Hourglass, ChevronRight } from 'lucide-react-native';
import GameArt from '../games/gameArt';
import { GAMES } from '../../data/games';
import { subjectIcon } from '../../utils/subjectIcon';
import SubjectIcon from '../ui/SubjectIcon';
import { useSubjectAccentFn } from '../../theme/subjectAccent';
import { IllustrationTile, SchoolHouseGlyph, artFor, type IllustrationName } from '../illustrations';
import { schoolStatusText, activeStudents, type SchoolStatus } from '../../utils/schoolPage';
import { formatPercent } from '../../utils/percent';
import AppIcon from '../ui/Icon';
import LessonStill from '../ui/LessonStill';
import SectionTitle from '../ui/SectionTitle';
import WeekStrip, { type WeekStripDay } from '../ui/WeekStrip';
import { subjectLabel } from '../../utils/subjectName';

type T = (fr: string, ht: string) => string;
/** Section rhythm on Home (redesign 2026-12-28): 24 above, 12 below, no rules. */
export const HOME_SECTION = { marginTop: 24, marginBottom: 12 } as const;
/** Home's page gutter (redesign 2026-12-28: 16). */
export const HOME_GUTTER = 16;

/**
 * Home's hero (owner, P4-R3): still the one focal element, but compact:
 * ≤ 96pt tall, padding 12/16, title 22, the meta on one line, no empty area.
 * Sections 20, rows 17, meta 15.
 */
const HERO_TITLE = { fontFamily: fonts.heading, fontSize: 20, lineHeight: 26, letterSpacing: -0.3 } as const;
export const HERO_PAD = { paddingVertical: 12, paddingHorizontal: 16 } as const;

/** The hero's meta line: a small line icon (the action's app-wide icon) + grey text. */
function HeroMeta({ icon: Icon, text, lines, color }: { icon: typeof Target; text: string; lines?: number; color?: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
      <AppIcon as={Icon} color={color ?? colors.azure} size="sm" />
      <Text numberOfLines={lines ?? 1} style={{ flexShrink: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{text}</Text>
    </View>
  );
}

/** The per-subject readiness page ("Ma préparation") in the Exams stack.
 *  One constant so the exam worker's final route name is a one-line rename. */
export const READINESS_ROUTE = 'ExamPreparation';

/* ── Lesson / course in progress: the compact still hero ─────────────── */
/**
 * Owner (P4-R3): the continue hero keeps the REAL lesson still, but as a
 * compact tonal block (≤ 96pt): the 96×54 LessonStill (radius 10, hairline,
 * dark dim, watched line), the title (17, two lines max), "course / time".
 */
export function StillHero({ uris, crop, subject, topic, title, meta, pct, onPress, accessibilityLabel }: {
  uris: readonly string[]; crop?: number; subject?: unknown; topic?: string | null;
  title: string; meta?: string | null; pct?: number | null; onPress: () => void; accessibilityLabel: string;
}) {
  const { colors, isDark } = useTheme();
  return (
    <HeroBlock onPress={onPress} accessibilityLabel={accessibilityLabel} style={HERO_PAD}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
        <LessonStill size="row" uris={uris} crop={crop} subject={subject} topic={topic ?? title} progress={pct ?? null} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={2} style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.ink }}>{title}</Text>
          {meta ? <Text numberOfLines={2} style={{ marginTop: 2, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] }}>{meta}</Text> : null}
        </View>
        <AppIcon as={ChevronRight} color={quietGrey(isDark)} size="md" />
      </View>
    </HeroBlock>
  );
}

/* ── Exam in progress: the tonal hero (A: one #F2F5FA block, no gradient) ── */
/**
 * A paper left mid-run. A real paper reads "Examen en cours / Q 4/20"; a
 * practice set (Entraînement du jour, Mes erreurs, 3 de plus) is titled by
 * what it is and never called an exam: "Entraînement du jour" + "Q 4/10",
 * with the ring once the draft says how far the student got.
 */
export function ExamHero({ subject, title, practice = false, icon, done, total, onPress, t }: {
  subject: string; title: string; practice?: boolean;
  /** The set's app-wide icon (diagnostic Gauge, mistakes RotateCcw); default Target / the subject's. */
  icon?: typeof Target;
  done?: number | null; total?: number | null; onPress: () => void; t: T;
}) {
  const { colors } = useTheme();
  const accentOf = useSubjectAccentFn();
  const Icon = icon ?? (practice ? Target : subjectIcon(subject));
  const pct = done != null && total ? Math.round((done / total) * 100) : null;
  const q = done != null && total ? `Q ${Math.min(done + 1, total)}/${total}` : null;
  const meta = practice ? (q ?? t('Reprendre', 'Kontinye')) : [t('Examen en cours', 'Egzamen an kou'), q].filter(Boolean).join(' / ');
  return (
    <HeroBlock onPress={onPress} style={HERO_PAD}
      accessibilityLabel={[practice ? t('Reprendre', 'Kontinye') : t('Reprendre l’examen', 'Kontinye egzamen an'), title, q].filter(Boolean).join('. ')}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={2} style={[HERO_TITLE, { color: colors.ink }]}>{title}</Text>
          <HeroMeta icon={Icon} text={meta} color={!icon && !practice ? accentOf(subject) : colors.azure} />
        </View>
        {pct != null ? <ProgressRing value={pct} label={formatPercent(pct)} size={44} /> : null}
      </View>
    </HeroBlock>
  );
}

/**
 * Done (R18): a closed ring in the success colour with a check. A part-filled
 * ring with "6/10" read as "6 of 10 done, keep going"; the score is in the
 * label (and on Examens / the results screen). successInk keeps the ring and
 * check above 3:1 on the tonal hero (WCAG 1.4.11).
 */
export function DoneRing({ size = 48 }: { size?: number }) {
  const { colors } = useTheme();
  return (
    <View importantForAccessibility="no-hide-descendants" accessibilityElementsHidden
      style={{ width: size, height: size, borderRadius: size / 2, borderWidth: 3, borderColor: colors.successInk, alignItems: 'center', justifyContent: 'center' }}>
      <AppIcon as={Check} color={colors.successInk} size={Math.round(size * 0.46)} />
    </View>
  );
}

/* ── Today's plan item: the curriculum hero (Entraînement du jour / Examen blanc) ── */
export type PlanHeroKind = 'practice' | 'mock' | 'bacBlanc' | 'diagnostic';
/**
 * R4 (both reviews): title 22 (the subject when the item has one), the
 * kind, size and minutes as one meta line, no number on the right and no
 * empty track before there is a result.
 */
export function PlanHero({ kind, title, meta, result, level, tomorrow, busy, onPress, t }: {
  kind: PlanHeroKind; title: string; meta: string | null;
  /** Today's run, once finished: the score. */
  result?: { correct: number; total: number } | null;
  /**
   * Done (MB2): the hero's value is what the student did ("8/10 justes");
   * `gain` is the level change, only when it rose past the noise ("≈ 11 → 12/20").
   */
  level?: { text: string; spoken: string; change: boolean; gain?: string | null } | null;
  /** Once done (R12/R14): "Demain / Nombres complexes / 10 questions" IS the meta line. */
  tomorrow?: string | null;
  /** Absent: a status block (R16, the bar starts the same thing): no chevron, not pressable. */
  busy?: boolean; onPress?: () => void; t: T;
}) {
  const { colors, isDark } = useTheme();
  // Done (R14, ≤100pt; R18): the closed green ring says it is finished, the
  // meta line says what comes tomorrow (Mon plan's Calendar, which the tap opens); no track.
  // A rest day tomorrow: "Fait", never today's size again.
  const doneLine = result ? (tomorrow ?? t('Fait', 'Fèt')) : null;
  const Icon = doneLine ? Calendar : kind === 'mock' || kind === 'bacBlanc' ? FileText : kind === 'diagnostic' ? Gauge : Target;
  const line = busy ? t('Préparation…', 'N ap prepare…') : (doneLine ?? meta);
  return (
    <HeroBlock onPress={busy ? undefined : onPress} style={HERO_PAD}
      accessibilityLabel={[title, result ? t(`Fait, ${result.correct} sur ${result.total}`, `Fèt, ${result.correct} sou ${result.total}`) : null,
        result && level?.change ? level.spoken : null, line].filter(Boolean).join('. ')}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          {result ? (
            // R24: done = label + value, the same shape as "Mon niveau": the
            // step named small (13pt), what it changed at 28pt ("56 → 60 %",
            // else "6/10 justes"), so no title crowds the ring.
            <>
              <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.muted }}>{title}</Text>
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.8} style={[HERO_TITLE, { color: colors.ink, fontVariant: ['tabular-nums'] }]}>
                {level?.text ?? `${result.correct}/${result.total}`}
                {level?.gain ? <Text style={{ fontFamily: fonts.regular, fontSize: 13, letterSpacing: 0, color: colors.muted }}>{`${META_SEP}${level.gain}`}</Text> : null}
              </Text>
            </>
          ) : (
            <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={[HERO_TITLE, { color: colors.ink }]}>{title}</Text>
          )}
          {line ? <HeroMeta icon={Icon} text={line} lines={result ? 1 : undefined} /> : null}
        </View>
        {result ? (
          <DoneRing size={44} />
        ) : busy || !onPress ? null : (
          // R8: a start the hero opens reads as tappable.
          <AppIcon as={ChevronRight} color={quietGrey(isDark)} size="md" />
        )}
      </View>
    </HeroBlock>
  );
}

/**
 * The diagnostic's payoff (R10/R12), for the rest of the day it was taken:
 * "Mon niveau" (+ "sans Français" beside a /20) over the level (R20,
 * levelValue: "≈ 12/20" or "≈ 51 %"). MB4 (4): the chapters are the À
 * travailler list's job, so no count line here unless nothing is listed. Under 100pt; the whole block is one
 * tap target (it opens the weakest chapter's set, which the bar button names).
 */
export function DiagnosticResultHero({ score, spoken, meta, label, without, weakestTitle, busy, onPress, t }: {
  /** components/profile/levelValue: "≈ 51 %", else "≈ 11/20" / "11/20 justes". */
  score: string | null;
  /** What a screen reader says for the score ("prêt à 51 pour cent"). */
  spoken?: string | null;
  /**
   * MB4 (4): only what the À travailler list below does not already say
   * ("Tout juste"); '' when the list carries the chapters.
   */
  meta: string;
  /** P4-R3: Examens' label ("Niveau"), from accueil homeLevelLabel. */
  label?: string;
  /** "hors français" when the /20 leaves a subject out (accueil homeLevelLabel). */
  without?: string | null;
  /** The chapter the tap opens (for the screen reader; the bar shows it). */
  weakestTitle: string | null;
  busy?: boolean; onPress?: () => void; t: T;
}) {
  const { colors, isDark } = useTheme();
  const name = label ?? t('Niveau', 'Nivo');
  // MB4 (3): every level % is an estimate too ("≈ 51 %").
  const shown = score && /%\s*$/.test(score) && !score.trim().startsWith('≈') ? `≈ ${score}` : score;
  const title = shown ?? t('Niveau mesuré', 'Nivo mezire');
  const tappable = !busy && !!weakestTitle && !!onPress;
  const line = busy ? t('Préparation…', 'N ap prepare…') : meta;
  return (
    <HeroBlock onPress={tappable ? onPress : undefined} style={HERO_PAD}
      accessibilityLabel={[name, without || null, spoken || (shown ? shown.replace('≈', t('environ', 'anviwon')).replace('/', t(' sur ', ' sou ')) : null), line || null,
        weakestTitle ? t(`Commencer : ${weakestTitle}`, `Kòmanse : ${weakestTitle}`) : null].filter(Boolean).join('. ')}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          {/* R20: the number is named, the same label as Profil's row; the
              honest limit of the /20 rides on it, as on Mon Bac. */}
          {shown ? (
            <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.ink }}>
              {name}
            </Text>
          ) : null}
          <Text style={[HERO_TITLE, { color: colors.ink, fontVariant: ['tabular-nums'] }]}>{title}</Text>
          {/* No Gauge here (Gauge = the diagnostic itself, R10) and no count
              the list below repeats: a plain line only when it adds something. */}
          {line ? <Text numberOfLines={2} style={{ marginTop: 2, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{line}</Text> : null}
        </View>
        {tappable ? <AppIcon as={ChevronRight} color={quietGrey(isDark)} size="md" /> : null}
      </View>
    </HeroBlock>
  );
}

/**
 * Last week, once (R8): on the first open of a week the line reads
 * "Semaine 3 / 5/6 / Maîtrisé : Électricité" from last week's plan and
 * skills, then reverts to this week's line (see homeLayout recapVisible).
 */
export type WeekRecap = { week: number | null; done: number; total: number; mastered: string[] };

/**
 * P4-R4: the plan's week and the exam countdown as ONE plain 13pt line,
 * "Semaine 1 / Bac dans 182 j" (no icons: a one-line fact needs none).
 * `planWeekLine` builds it; LevelCard carries it inside when a level shows,
 * PlanLine shows it alone otherwise. Monday's recap reads "Semaine 3 / 5/6 /
 * Maîtrisé : Électricité" (last week, once).
 */
export function planWeekLine({ week, daysLeft, examName, recap, t }: {
  week: number | null; daysLeft: number | null; examName?: string | null; recap?: WeekRecap | null; t: T;
}): { text: string; spoken: string } | null {
  if (recap) {
    const m = recap.mastered[0];
    const bits = [recap.week != null ? t(`Semaine ${recap.week}`, `Semèn ${recap.week}`) : null,
      recap.total > 0 ? `${recap.done}/${recap.total}` : null,
      m ? t(`Maîtrisé : ${recap.mastered.length > 1 ? `${m} +${recap.mastered.length - 1}` : m}`, `Metrize : ${recap.mastered.length > 1 ? `${m} +${recap.mastered.length - 1}` : m}`) : null].filter(Boolean) as string[];
    if (!bits.length) return null;
    const spoken = [t('La semaine dernière', 'Semèn pase a'), recap.week != null ? t(`semaine ${recap.week}`, `semèn ${recap.week}`) : null,
      recap.total > 0 ? t(`${recap.done} jours faits sur ${recap.total}`, `${recap.done} jou fèt sou ${recap.total}`) : null,
      recap.mastered.length ? t(`maîtrisé : ${recap.mastered.join(', ')}`, `metrize : ${recap.mastered.join(', ')}`) : null].filter(Boolean).join(', ');
    return { text: bits.join(META_SEP), spoken };
  }
  const name = examName || t('Examen', 'Egzamen');
  const bits = [week != null ? t(`Semaine ${week}`, `Semèn ${week}`) : null,
    daysLeft != null && daysLeft >= 0 ? t(`${name} dans ${daysLeft} j`, `${name} nan ${daysLeft} j`) : null].filter(Boolean) as string[];
  if (!bits.length) return null;
  const spoken = [week != null ? t(`Mon plan, semaine ${week}`, `Plan mwen, semèn ${week}`) : null,
    daysLeft != null && daysLeft >= 0 ? t(`${name} dans ${daysLeft} jours`, `${name} nan ${daysLeft} jou`) : null].filter(Boolean).join(', ');
  return { text: bits.join(META_SEP), spoken };
}

/** The week line alone (no level yet): one plain 13pt muted line, tap = Mon plan. */
export function PlanLine({ line, onPress }: { line: { text: string; spoken: string } | null; onPress: () => void }) {
  const { colors } = useTheme();
  if (!line) return null;
  return (
    <Press onPress={onPress} accessibilityRole="button" hitSlop={{ top: 8, bottom: 8 }} accessibilityLabel={line.spoken}
      style={({ pressed }) => ({ minHeight: 32, justifyContent: 'center', marginTop: 8, opacity: pressed ? 0.6 : 1 })}>
      <Text numberOfLines={2} style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] }}>{line.text}</Text>
    </Press>
  );
}

/**
 * P4-R4 top card (owner: "the top feels text heavy"): visual, ≤ 88pt, quiet
 * (today's first carousel card is the focal). Left: a 60pt ring with the
 * level inside ("11/20", from components/home/myLevel, the selector Examens
 * reads); right: "Niveau" + "Bac dans 181 j" (plain 13 muted),
 * then this week's dots (the shared WeekStrip, compact). The ring + label
 * open the level detail; the week opens Mon plan. Full text is spoken.
 */
export function LevelCard({ level, days, daysLeft, examName, onPress, onWeek, t }: {
  level: { text: string; number?: string; unitText?: string; value: number; unit: '/20' | '%'; label: string; without: string | null; spoken: string } | null;
  days: WeekStripDay[] | null;
  daysLeft: number | null;
  /** "Bac" / "Examen du 9e": names the countdown. */
  examName?: string | null;
  onPress?: () => void;
  onWeek?: () => void;
  t: T;
}) {
  const { colors } = useTheme();
  const pct = level ? (level.unit === '/20' ? level.value * 5 : level.value) : 0;
  // R5: the countdown once, as plain 13 muted text ("Bac dans 181 j"): no
  // fill, no glyph. Hidden in the final week (the caller passes null).
  const exam = examName || t('Examen', 'Egzamen');
  const chip = daysLeft != null && daysLeft >= 0 ? (
    <Text testID="home-level-days" numberOfLines={1} maxFontSizeMultiplier={1.4}
      accessibilityLabel={t(`${exam} dans ${daysLeft} jours`, `${exam} nan ${daysLeft} jou`)}
      style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] }}>
      {t(`${exam} dans ${daysLeft} j`, `${exam} nan ${daysLeft} j`)}
    </Text>
  ) : null;
  const ring = level ? (
    <Press onPress={onPress} accessibilityRole="button" accessibilityLabel={level.spoken} testID="home-level-card"
      style={({ pressed }) => ({ width: 60, height: 60, opacity: pressed ? 0.7 : 1 })}>
      <ProgressRing value={pct} size={60} stroke={4} onSurface={false} />
      <View style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, alignItems: 'center', justifyContent: 'center' }}>
        {/* "11" with a quiet "/20" under it: the number is the label's ("Niveau"). */}
        <Text testID="home-level-value" style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 20, color: colors.ink, fontVariant: ['tabular-nums'] }}>{level.unit === "/20" && level.number ? level.number : level.text}</Text>
        {level.unit === '/20' && level.number ? (
          <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 15, color: colors.muted, fontVariant: ['tabular-nums'] }}>/20</Text>
        ) : null}
      </View>
    </Press>
  ) : null;
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 12 }}>
      {ring}
      <View style={{ flex: 1, minWidth: 0 }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
          <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.muted }}
            onPress={onPress} accessibilityElementsHidden={!!level} importantForAccessibility={level ? 'no' : 'auto'}>
            {/* R5: the label alone; "hors français" stays in level.spoken (the ring's label). */}
            {level ? level.label : t('Cette semaine', 'Semèn sa a')}
          </Text>
          {chip}
        </View>
        {days ? <WeekStrip days={days} compact onPress={onWeek} style={{ marginTop: 2, marginHorizontal: -4 }} /> : null}
      </View>
    </View>
  );
}

/* ── À travailler: the weakest chapters (workList), dot + evidence ── */
/**
 * `correct` / `n`: the answers behind the state ("2/7 justes"). `today`: the
 * chapter today's Entraînement du jour works on (R18): listed first with the
 * daily's Target and "Aujourd'hui", never hidden, so the list matches the
 * hero's count. Titles wrap to two lines.
 */
export type WeakRow = {
  key: string; title: string; subject?: string; chapterId?: string; state: SkillState; pct: number | null; correct?: number; n?: number; today?: boolean;
  /** R22: 'verify' = a diagnostic "à vérifier" (amber dot + "À vérifier", its 5-question check);
   *  'progress' = practised today and out of "à travailler" (green dot + "En progrès", for the day). */
  mark?: 'verify' | 'progress';
};
export function WeakSkills({ rows, busyKey, todayMeta, onOpen, isCreole, t }: {
  rows: WeakRow[]; busyKey?: string | null;
  /** The today row's set size for the screen reader ("10 questions"); others are 5. */
  todayMeta?: string | null;
  onOpen: (row: WeakRow) => void; isCreole: boolean; t: T;
}) {
  const { colors } = useTheme();
  if (!rows.length) return null;
  return (
    <View>
      <SectionTitle style={HOME_SECTION} title={t('À travailler', 'Pou travay')} />
      {rows.map((r) => {
        // R8: the section already says "À travailler", so the row gives the
        // evidence next to the state's dot, not the state's word again.
        const evidence = r.mark === 'verify' ? t('À vérifier', 'Pou verifye')
          : r.mark === 'progress' ? skillStateLabel('learning', isCreole)
            : r.n ? t(`${r.correct ?? 0}/${r.n} justes`, `${r.correct ?? 0}/${r.n} bon`) : skillStateLabel(r.state, isCreole);
        return (
          <ValueRow compact
            key={r.key}
            style={{ borderBottomWidth: 0, paddingVertical: 10 }}
            iconNode={<SubjectIcon subject={r.subject ?? ''} />}
            title={<Text numberOfLines={2} style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.ink }}>{r.title}</Text>}
            subtitle={busyKey === r.key
              ? t('Préparation…', 'N ap prepare…')
              : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, marginTop: 2 }}>
                  {/* The shared StatusTag (dot + word, then the evidence): one status look app-wide. */}
                  <StatusTag size={13} isCreole={isCreole}
                    state={r.mark === 'verify' ? 'verify' : r.mark === 'progress' ? 'learning' : r.state}
                    detail={!r.mark && r.n ? t(`${r.correct ?? 0}/${r.n} justes`, `${r.correct ?? 0}/${r.n} bon`) : null}
                    style={{ flexShrink: 1 }} />
                  {r.today ? (
                    // P4-R3, one meta grammar: "… / 0/3 justes / Aujourd'hui", the
                    // last part in azure (this row IS today's set), no glyph.
                    <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>
                      {META_SEP.trimStart()}
                      <Text style={{ fontFamily: fonts.medium, color: colors.azure }}>{t('Aujourd’hui', 'Jodi a')}</Text>
                    </Text>
                  ) : null}
                </View>
              )}
            onPress={() => onOpen(r)}
            accessibilityLabel={[r.title, r.today ? t('Entraînement du jour', 'Antrènman jodi a') : null, r.mark ? evidence : skillStateLabel(r.state, isCreole), !r.mark && r.n ? evidence : null,
              r.today ? (todayMeta ?? null) : t('5 questions', '5 kesyon')].filter(Boolean).join(', ')}
          />
        );
      })}
    </View>
  );
}

/* ── Explorer: quiet shortcuts to places no tab opens ─────────────────── */
/**
 * P4-R3: Explorer never repeats the tab bar (Cours / Examens / Arène are tabs)
 * nor the Jeux rail below it: only destinations without a tab of their own.
 * Art from the screen-slot table (illustrations/slots artFor): one meaning per picture.
 */
export type ExploreKey = 'questions' | 'revision' | 'plan' | 'horsLigne';
export const EXPLORE_ART: Record<ExploreKey, IllustrationName> = {
  questions: artFor('explorer.questions'),
  revision: artFor('explorer.revision'),
  plan: artFor('explorer.plan'),
  horsLigne: artFor('explorer.horsLigne'),
};

export function ExploreRow({ items, t }: { items: { key: ExploreKey; label: string; onPress: () => void }[]; t: T }) {
  const { colors } = useTheme();
  return (
    <View>
      <SectionTitle style={HOME_SECTION} title={t('Explorer', 'Eksplore')} />
      <View style={{ flexDirection: 'row', gap: 4 }}>
        {items.map((it) => {
          return (
            <Press key={it.key} onPress={it.onPress} accessibilityRole="button" accessibilityLabel={it.label}
              // Owner (2026-12-28): the shipped Explorer's illustrations, kept
              // restrained: a 40pt tile of the one-meaning set over a 13pt label.
              style={({ pressed }) => ({ flex: 1, alignItems: 'center', justifyContent: 'center', gap: 6, minHeight: 52, opacity: pressed ? 0.6 : 1 })}>
              <IllustrationTile name={EXPLORE_ART[it.key]} size={40} />
              <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.ink }}>{it.label}</Text>
            </Press>
          );
        })}
      </View>
    </View>
  );
}

/* ── Readiness strip: slim, one line + a thin meter (~80pt) ────────────── */
export function ReadinessStrip({ label, overall, target = 80, daysLeft, onPress, t, estimate20 = null, target20 = null, without = null }: {
  label: string; overall: number;
  /** MB2 (2): the honest limit of the /20, as on Mon Bac ("sans Français"), muted beside the label. */
  without?: string | null;
  /** The Objectif marker: the student's Note visée ×5 when set, else 80. */
  target?: number;
  daysLeft?: number | null; onPress: () => void; t: T;
  /** Mon Bac's estimate (utils/monBac standingOf): when set, "≈ 12 /20" replaces the %. */
  estimate20?: number | null;
  /** Note visée /20, the marker in estimate mode. */
  target20?: number | null;
}) {
  const { colors } = useTheme();
  const est = estimate20 != null;
  return (
    <Press onPress={onPress} accessibilityRole="button"
      accessibilityLabel={[est ? t(`${label} : environ ${estimate20} sur 20`, `${label} : anviwon ${estimate20} sou 20`) : t(`${label} : environ ${overall} %`, `${label} : anviwon ${overall} %`), est ? without : null, daysLeft != null ? t(`${daysLeft} jours avant l’examen`, `${daysLeft} jou anvan egzamen an`) : null].filter(Boolean).join('. ')}
      style={({ pressed }) => ({ marginTop: HOME_SECTION.marginTop, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
        <Text style={{ flex: 1, fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: colors.ink }} numberOfLines={1}>
          {label}
          {est && without ? <Text style={{ fontFamily: fonts.regular, fontSize: 15, color: colors.muted, letterSpacing: 0 }}>{`${META_SEP}${without}`}</Text> : null}
        </Text>
        {daysLeft != null ? <Label size={15}>{t(`${daysLeft} j`, `${daysLeft} j`)}</Label> : null}
        {est ? (
          <Text>
            <Text style={{ fontFamily: fonts.heading, fontSize: 17, color: colors.muted }}>{'≈ '}</Text>
            <StatNumber value={estimate20} size={28} />
            <Text style={{ fontFamily: fonts.regular, fontSize: 15, color: colors.muted }}>{' /20'}</Text>
          </Text>
        ) : (
          // MB4 (3): "≈" on every level, % too.
          <Text>
            <Text style={{ fontFamily: fonts.heading, fontSize: 17, color: colors.muted }}>{'≈ '}</Text>
            <StatNumber value={overall} unit="%" size={28} />
          </Text>
        )}
      </View>
      <Meter value={est ? estimate20 * 5 : overall} target={est && target20 != null ? target20 * 5 : target} onSurface={false} height={6} style={{ marginTop: 10 }} />
    </Press>
  );
}

/* ── Jeux rail ─────────────────────────────────────────────────────────── */
const GAMES_GAP = 12;
/**
 * R7: the Jeux tile width (≥ 76pt) so n whole tiles fill the row and the next
 * tile starts exactly at the rail's clipped edge: not one point of it shows.
 */
export function gamesTileWidth(rowW: number, gutter = HOME_GUTTER, gap = GAMES_GAP, min = 76): number {
  const room = rowW - gutter;
  if (!(room > min + gap)) return min;
  const n = Math.max(1, Math.floor(room / (min + gap)));
  return room / n - gap;
}

export function GamesRail({ isCreole, highScores, onGame, onAll, t }: {
  isCreole: boolean; highScores: Record<string, number>;
  onGame: (id: string) => void; onAll: () => void; t: T;
}) {
  const { colors } = useTheme();
  // R7 (lead: zero mid-word cuts; the rail sliced "Calc…" at the edge): n
  // whole tiles fill the row exactly; the next one starts past the edge
  // (its centred art never shows a sliver of text). "Tout voir" lists all.
  const { width: winW } = useWindowDimensions();
  const [rowW, setRowW] = React.useState<number | null>(null);
  const tileW = gamesTileWidth(rowW ?? winW);
  // The trivia Défi du jour lives in Arène / Jeux only (Ted, 2026-12-28).
  const items = GAMES.map((g) => {
    const rec = highScores[g.id];
    return { id: g.id, name: isCreole ? g.nameHt : g.name, sub: typeof rec === 'number' && rec > 0 ? `${t('Record', 'Rekò')} ${rec}` : `${g.minutes} min`, onPress: () => onGame(g.id) };
  });
  return (
    <View>
      <SectionTitle style={HOME_SECTION} title={t('Jeux', 'Jwèt')} actionLabel={t('Tout voir', 'Wè tout')} onAction={onAll} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -HOME_GUTTER }}
        onLayout={(e) => { const w = Math.round(e.nativeEvent.layout.width); if (w > 0 && w !== rowW) setRowW(w); }}
        snapToInterval={tileW + GAMES_GAP} decelerationRate="fast"
        contentContainerStyle={{ paddingHorizontal: HOME_GUTTER, gap: GAMES_GAP }}>
        {items.map((it) => (
          <Press key={it.id} onPress={it.onPress} accessibilityRole="button" accessibilityLabel={`${it.name}. ${it.sub}`}
            style={({ pressed }) => ({ width: tileW, alignItems: 'center', opacity: pressed ? 0.6 : 1 })}>
            <GameArt gameId={it.id} size={56} />
            <Text numberOfLines={2} style={{ width: tileW, textAlign: 'center', fontFamily: fonts.medium, fontSize: 13, lineHeight: 17, color: colors.ink, marginTop: 8 }}>{it.name}</Text>
            <Text numberOfLines={1} style={{ width: tileW, textAlign: 'center', fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: colors.muted, fontVariant: ['tabular-nums'] }}>{it.sub}</Text>
          </Press>
        ))}
      </ScrollView>
    </View>
  );
}

/* ── Mon école ─────────────────────────────────────────────────────────── */
export function schoolInitials(name: string) {
  const words = name.replace(/[^A-Za-zÀ-ÿ0-9 ]/g, ' ').split(/\s+/).filter(Boolean);
  const strong = words.filter((x) => x.length > 2 || /^[A-Z0-9]{2,}$/.test(x));
  const pick = (strong.length ? strong : words).slice(0, 2).map((x) => x[0]).join('');
  return (pick || name.slice(0, 2)).toUpperCase();
}

/**
 * Home's one row grammar (P4-R3): the to-do rows' line glyph (20pt, azure) at
 * the gutter, text at x = 54, no hairline. The school rows use it too, so a
 * scroll has one left edge; illustrations belong to Explorer and Jeux only.
 */
const SCHOOL_ROW = { borderBottomWidth: 0, paddingVertical: 10 } as const;
function SchoolGlyph() {
  const { colors } = useTheme();
  // The Mon école tab's own glyph (the art's school-house), at the rows' 20pt.
  return <AppIcon as={SchoolHouseGlyph} color={colors.azure} size="md" />;
}

/** No school yet (Ted, 2026-12-28): one row like Mon école's; it opens the school picker. */
export function AddSchoolRow({ onPress, t }: { onPress: () => void; t: T }) {
  const title = t('Ajoute ton école', 'Ajoute lekòl ou');
  const meta = t('Classement des écoles', 'Klasman lekòl yo');
  return (
    <View>
      {/* The same section as a set school (MySchoolRow): one place for "Mon école". */}
      <SectionTitle style={HOME_SECTION} title={t('Mon école', 'Lekòl mwen')} />
      <ValueRow compact iconNode={<SchoolGlyph />} title={title} subtitle={meta} onPress={onPress} last
        style={SCHOOL_ROW} accessibilityLabel={`${title}, ${meta}`} />
    </View>
  );
}

export type SchoolStats = {
  name: string;
  /** 1-based rank among qualified schools this week; null while forming/unranked. */
  rank: number | null;
  /** Qualified schools this week (the "/ 31"). */
  of: number | null;
  /** The school's XP this week (sum over its students on the weekly board). */
  weekXp: number | null;
  /** Students from the school on this week's board. */
  members: number | null;
  /** The learner's own XP this week. */
  myXp: number | null;
  /** Forming school: players counted toward the team (e.g. 4 of 5). */
  forming: { have: number; need: number } | null;
};

/**
 * Mon école (Ted, 2026-12-29): ONE small row, only with a school set and at
 * least 3 active students this week (homeDay schoolRowFacts): the school's
 * name over "3e cette semaine / 12 élèves actifs". Taps through to the
 * Classement (its school race sits at the top).
 */
export function MySchoolRow({ name, rank, members, status, onPress, t }: {
  name: string; rank: number | null; members: number;
  /** R4: the ONE ranking rule + wording shared with Mon école and Arène (utils/schoolPage). */
  status?: SchoolStatus | null;
  onPress?: () => void; t: T;
}) {
  const rankText = status ? schoolStatusText(status, t) : rank ? t(`${rank}e cette semaine`, `${rank}${rank === 1 ? 'ye' : 'yèm'} semèn sa a`) : null;
  // Unranked, the status line already counts the students ("Encore 2 élèves actifs…").
  const activeText = status && !status.ranked ? null : status ? activeStudents(members, t) : t(`${members} élèves actifs`, `${members} elèv aktif`);
  const meta = [rankText, activeText].filter(Boolean).join(' / ');
  return (
    <View>
      <SectionTitle style={HOME_SECTION} title={t('Mon école', 'Lekòl mwen')} />
      <ValueRow compact
        iconNode={<SchoolGlyph />}
        title={name}
        subtitle={meta}
        onPress={onPress}
        last
        style={SCHOOL_ROW}
        accessibilityLabel={[t('Mon école', 'Lekòl mwen'), name, rankText, activeText].filter(Boolean).join(', ')}
      />
    </View>
  );
}

/* ── Final week: the countdown + the most-asked chapters ───────────────── */
/**
 * 0–7 days to the exam (homeMoment 'final-week'): "Bac dans 5 j" over the
 * chapters the exam's papers ask most (homeDay mostAskedChapters, real
 * question counts). A tap opens 5 questions on that chapter.
 */
export function FinalWeekBlock({ examName, daysLeft, rows, busyKey, onOpen, t }: {
  examName: string; daysLeft: number;
  rows: { chapterId: string; subject: string; title: string; questions: number }[];
  busyKey?: string | null;
  onOpen: (row: { chapterId: string; subject: string; title: string }) => void; t: T;
}) {
  const { colors } = useTheme();
  const when = daysLeft === 0 ? t(`${examName} aujourd’hui`, `${examName} jodi a`)
    : daysLeft === 1 ? t(`${examName} demain`, `${examName} demen`)
      : t(`${examName} dans ${daysLeft} j`, `${examName} nan ${daysLeft} j`);
  return (
    <View>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8, marginBottom: rows.length ? 4 : 0 }}>
        <AppIcon as={Hourglass} color={colors.azure} size="md" />
        <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 20, lineHeight: 26, letterSpacing: -0.3, color: colors.ink, fontVariant: ['tabular-nums'] }}>{when}</Text>
      </View>
      {rows.map((r, i) => {
        const meta = busyKey === r.chapterId ? t('Préparation…', 'N ap prepare…')
          : `${subjectLabel(r.subject)} / ${t(`${r.questions} questions au ${examName}`, `${r.questions} kesyon nan ${examName}`)}`;
        return (
          <ValueRow compact
            key={r.chapterId}
            iconNode={<SubjectIcon subject={r.subject} />}
            title={<Text numberOfLines={2} style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: colors.ink }}>{r.title}</Text>}
            subtitle={meta}
            onPress={() => onOpen(r)}
            last={i === rows.length - 1}
            style={{ borderBottomWidth: 0, paddingVertical: 10 }}
            accessibilityLabel={[r.title, meta, t('5 questions', '5 kesyon')].join(', ')}
          />
        );
      })}
    </View>
  );
}
