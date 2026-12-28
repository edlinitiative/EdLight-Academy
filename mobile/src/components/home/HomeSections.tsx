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
import { View, Text, ScrollView } from 'react-native';
import { Press, ProgressRing, StatNumber, Meter, Label, SectionTitle, MiniBar, HeroBlock, ValueRow, quietGrey } from '../bd';
import { SkillDot } from '../ui/SkillStatus';
import { skillStateLabel, type SkillState } from '../../utils/skills';
import { useTheme, fonts, radiusA } from '../../theme/theme';
import { Target, FileText, Gauge, Calendar, CircleCheck, Hourglass, BookOpen, ListChecks, Trophy, Gamepad2, ChevronRight } from 'lucide-react-native';
import GameArt from '../games/gameArt';
import { GAMES } from '../../data/games';
import { subjectIcon } from '../../utils/subjectIcon';

type T = (fr: string, ht: string) => string;
/** Section rhythm on Home: 32 above, 12 below, no rules. */
export const HOME_SECTION = { marginTop: 32, marginBottom: 12 } as const;

/**
 * Home's type ladder (R10): the hero's title is the page's one 28 (the same
 * size as every other tab's page title), sections 20, rows 17, meta 15.
 */
const HERO_TITLE = { fontFamily: fonts.heading, fontSize: 28, lineHeight: 34, letterSpacing: -0.6 } as const;

/** The hero's meta line: a small line icon (the action's app-wide icon) + grey text. */
function HeroMeta({ icon: Icon, text }: { icon: typeof Target; text: string }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
      <Icon color={colors.azure} size={16} strokeWidth={2} />
      <Label size={15} style={{ flexShrink: 1 }}>{text}</Label>
    </View>
  );
}

/** A Home section title whose link is quiet (grey), for "Catalogue". */
export function QuietSectionTitle({ title, action, onAction }: { title: string; action: string; onAction: () => void }) {
  const { colors } = useTheme();
  return (
    <View style={[{ flexDirection: 'row', alignItems: 'baseline', justifyContent: 'space-between' }, HOME_SECTION]}>
      <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 20, lineHeight: 26, letterSpacing: -0.4, color: colors.ink }}>{title}</Text>
      <Press onPress={onAction} accessibilityRole="link" accessibilityLabel={action} hitSlop={{ top: 12, bottom: 12, left: 8, right: 8 }}
        style={({ pressed }) => ({ opacity: pressed ? 0.6 : 1 })}>
        <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: colors.muted }}>{action}</Text>
      </Press>
    </View>
  );
}
/** The per-subject readiness page ("Ma préparation") in the Exams stack.
 *  One constant so the exam worker's final route name is a one-line rename. */
export const READINESS_ROUTE = 'ExamPreparation';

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
  const Icon = icon ?? (practice ? Target : subjectIcon(subject));
  const pct = done != null && total ? Math.round((done / total) * 100) : null;
  const q = done != null && total ? `Q ${Math.min(done + 1, total)}/${total}` : null;
  const meta = practice ? (q ?? t('Reprendre', 'Kontinye')) : [t('Examen en cours', 'Egzamen an kou'), q].filter(Boolean).join(' / ');
  return (
    <HeroBlock onPress={onPress}
      accessibilityLabel={[practice ? t('Reprendre', 'Kontinye') : t('Reprendre l’examen', 'Kontinye egzamen an'), title, q].filter(Boolean).join('. ')}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={2} style={[HERO_TITLE, { color: colors.ink }]}>{title}</Text>
          <HeroMeta icon={Icon} text={meta} />
        </View>
        {pct != null ? <ProgressRing value={pct} label={`${pct}%`} size={48} /> : null}
      </View>
    </HeroBlock>
  );
}

/* ── Today's plan item: the curriculum hero (Entraînement du jour / Examen blanc) ── */
export type PlanHeroKind = 'practice' | 'mock' | 'bacBlanc' | 'diagnostic';
/** Today's run as thin segments, only once it is finished: filled = answered right. */
function QuestionTrack({ count, filled }: { count: number; filled: number }) {
  const { colors } = useTheme();
  return (
    <View style={{ flexDirection: 'row', gap: 3, marginTop: 14 }} accessibilityElementsHidden importantForAccessibility="no-hide-descendants">
      {Array.from({ length: count }, (_, i) => (
        <View key={i} style={{ flex: 1, height: 4, borderRadius: 2, backgroundColor: i < filled ? colors.azure : colors.surfaceAlt }} />
      ))}
    </View>
  );
}
/**
 * R4 (both reviews): title 22 (the subject when the item has one), the
 * kind, size and minutes as one meta line, no number on the right and no
 * empty track before there is a result.
 */
export function PlanHero({ kind, title, meta, result, busy, onPress, t }: {
  kind: PlanHeroKind; title: string; meta: string | null;
  /** Today's run, once finished: the score. */
  result?: { correct: number; total: number } | null;
  busy?: boolean; onPress: () => void; t: T;
}) {
  const { colors, isDark } = useTheme();
  const Icon = kind === 'mock' || kind === 'bacBlanc' ? FileText : kind === 'diagnostic' ? Gauge : Target;
  const short = kind === 'practice' || kind === 'diagnostic';
  return (
    <HeroBlock onPress={busy ? undefined : onPress}
      accessibilityLabel={[title, meta, result ? t(`Fait, ${result.correct} sur ${result.total}`, `Fèt, ${result.correct} sou ${result.total}`) : null, busy ? t('Préparation', 'N ap prepare') : null].filter(Boolean).join('. ')}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={2} style={[HERO_TITLE, { color: colors.ink }]}>{title}</Text>
          {meta || busy ? <HeroMeta icon={Icon} text={busy ? t('Préparation…', 'N ap prepare…') : meta!} /> : null}
        </View>
        {result ? (
          <ProgressRing value={result.total ? (result.correct / result.total) * 100 : 0} label={`${result.correct}/${result.total}`} size={48} />
        ) : busy ? null : (
          // R8: a start the hero opens reads as tappable.
          <ChevronRight color={quietGrey(isDark)} size={20} strokeWidth={2} />
        )}
      </View>
      {short && result && result.total > 0 ? <QuestionTrack count={result.total} filled={result.correct} /> : null}
    </HeroBlock>
  );
}

/**
 * The diagnostic's payoff (R10), for the rest of the day it was taken:
 * "≈ 11/20", "3 chapitres à travailler", and the weakest chapter as the
 * action (the whole block opens 5 questions on it). Tomorrow the hero is the
 * daily again.
 */
export function DiagnosticResultHero({ score20, weakCount, weakUnit = 'chapter', weakest, busy, onPress, t }: {
  score20: number | null; weakCount: number;
  /** Untagged questions give subjects: the copy then says "matières". */
  weakUnit?: 'chapter' | 'subject';
  weakest: { title: string; subject?: string } | null;
  busy?: boolean; onPress?: () => void; t: T;
}) {
  const { colors, isDark } = useTheme();
  const title = score20 != null ? `≈ ${score20}/20` : t('Niveau mesuré', 'Nivo mezire');
  const meta = weakCount <= 0 ? t('Tout juste', 'Tout bon')
    : weakUnit === 'subject'
      ? (weakCount === 1 ? t('1 matière à travailler', '1 matyè pou travay') : t(`${weakCount} matières à travailler`, `${weakCount} matyè pou travay`))
      : (weakCount === 1 ? t('1 chapitre à travailler', '1 chapit pou travay') : t(`${weakCount} chapitres à travailler`, `${weakCount} chapit pou travay`));
  const SubjIcon = weakest ? subjectIcon(weakest.subject ?? '') : null;
  return (
    <HeroBlock onPress={busy || !weakest ? undefined : onPress}
      accessibilityLabel={[t('Mon niveau', 'Nivo mwen'), score20 != null ? t(`environ ${score20} sur 20`, `anviwon ${score20} sou 20`) : null, meta,
        weakest ? t(`Travailler : ${weakest.title}`, `Travay : ${weakest.title}`) : null].filter(Boolean).join('. ')}>
      <Text style={[HERO_TITLE, { color: colors.ink, fontVariant: ['tabular-nums'] }]}>{title}</Text>
      <HeroMeta icon={Gauge} text={meta} />
      {weakest && SubjIcon ? (
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10, marginTop: 16 }}>
          <SubjIcon color={colors.azure} size={20} strokeWidth={1.75} />
          <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.medium, fontSize: 17, lineHeight: 22, color: colors.ink }}>
            {busy ? t('Préparation…', 'N ap prepare…') : weakest.title}
          </Text>
          <ChevronRight color={quietGrey(isDark)} size={20} strokeWidth={2} />
        </View>
      ) : null}
    </HeroBlock>
  );
}

/**
 * Last week, once (R8): on the first open of a week the line reads
 * "Semaine 3 / 5/6 / Maîtrisé : Électricité" from last week's plan and
 * skills, then reverts to this week's line (see homeLayout recapVisible).
 */
export type WeekRecap = { week: number | null; done: number; total: number; mastered: string[] };

/** One quiet line under the hero: plan week, days done this week, days to the exam. */
export function PlanLine({ week, done, total, daysLeft, recap, onPress, t }: {
  week: number | null; done: number; total: number; daysLeft: number | null; recap?: WeekRecap | null; onPress: () => void; t: T;
}) {
  const { colors } = useTheme();
  const bits: { icon: typeof Target | null; text: string }[] = [];
  let label: (string | null)[];
  if (recap) {
    if (recap.week != null) bits.push({ icon: Calendar, text: t(`Semaine ${recap.week}`, `Semèn ${recap.week}`) });
    if (recap.total > 0) bits.push({ icon: CircleCheck, text: `${recap.done}/${recap.total}` });
    const m = recap.mastered[0];
    if (m) bits.push({ icon: null, text: recap.mastered.length > 1 ? `${m} +${recap.mastered.length - 1}` : m });
    label = [t('La semaine dernière', 'Semèn pase a'), recap.week != null ? t(`semaine ${recap.week}`, `semèn ${recap.week}`) : null,
      recap.total > 0 ? t(`${recap.done} jours faits sur ${recap.total}`, `${recap.done} jou fèt sou ${recap.total}`) : null,
      recap.mastered.length ? t(`maîtrisé : ${recap.mastered.join(', ')}`, `metrize : ${recap.mastered.join(', ')}`) : null];
  } else {
    if (week != null) bits.push({ icon: Calendar, text: t(`Semaine ${week}`, `Semèn ${week}`) });
    if (total > 0) bits.push({ icon: CircleCheck, text: t(`${done}/${total} faits`, `${done}/${total} fèt`) });
    if (daysLeft != null) bits.push({ icon: Hourglass, text: `${daysLeft} j` });
    label = [t('Mon plan', 'Plan mwen'), week != null ? t(`semaine ${week}`, `semèn ${week}`) : null,
      total > 0 ? t(`${done} jours faits sur ${total} cette semaine`, `${done} jou fèt sou ${total} semèn sa a`) : null,
      daysLeft != null ? t(`${daysLeft} jours avant l’examen`, `${daysLeft} jou anvan egzamen an`) : null];
  }
  if (bits.length === 0) return null;
  return (
    <Press onPress={onPress} accessibilityRole="button" hitSlop={{ top: 6, bottom: 6 }}
      accessibilityLabel={label.filter(Boolean).join(', ')}
      style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 18, minHeight: 32, marginTop: 8, paddingHorizontal: 2, opacity: pressed ? 0.6 : 1 })}>
      {bits.map((b) => (
        <View key={b.text} style={{ flexDirection: 'row', alignItems: 'center', gap: 6, flexShrink: b.icon ? 0 : 1, minWidth: 0 }}>
          {b.icon ? <b.icon color={colors.muted} size={14} strokeWidth={2} /> : <SkillDot state="mastered" size={7} />}
          <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: b.icon ? colors.muted : colors.ink, fontVariant: ['tabular-nums'] }}>{b.text}</Text>
        </View>
      ))}
    </Press>
  );
}

/* ── À travailler: the 1–2 weakest chapters (skill model), dot + evidence ── */
/** `correct` / `n`: the answers behind the state ("2/7 justes"). */
export type WeakRow = { key: string; title: string; subject?: string; chapterId?: string; state: SkillState; pct: number | null; correct?: number; n?: number };
export function WeakSkills({ rows, busyKey, onOpen, isCreole, t }: {
  rows: WeakRow[]; busyKey?: string | null; onOpen: (row: WeakRow) => void; isCreole: boolean; t: T;
}) {
  const { colors } = useTheme();
  if (!rows.length) return null;
  return (
    <View>
      <SectionTitle title={t('À travailler', 'Pou travay')} style={HOME_SECTION} />
      {rows.map((r) => {
        // R8: the section already says "À travailler", so the row gives the
        // evidence next to the state's dot, not the state's word again.
        const evidence = r.n ? t(`${r.correct ?? 0}/${r.n} justes`, `${r.correct ?? 0}/${r.n} bon`) : skillStateLabel(r.state, isCreole);
        return (
          <ValueRow
            key={r.key}
            style={{ borderBottomWidth: 0, paddingVertical: 10 }}
            icon={subjectIcon(r.subject ?? '')}
            title={r.title}
            subtitle={busyKey === r.key
              ? t('Préparation…', 'N ap prepare…')
              : (
                <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 2 }}>
                  <SkillDot state={r.state} size={8} />
                  <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted, fontVariant: ['tabular-nums'] }}>{evidence}</Text>
                </View>
              )}
            onPress={() => onOpen(r)}
            accessibilityLabel={[r.title, skillStateLabel(r.state, isCreole), r.n ? evidence : null, t('5 questions', '5 kesyon')].filter(Boolean).join(', ')}
          />
        );
      })}
    </View>
  );
}

/* ── Explorer: five quiet shortcuts (48pt tonal squares, line icons) ─────── */
export type ExploreKey = 'cours' | 'quiz' | 'examens' | 'arene' | 'jeux';
const EXPLORE_ICON: Record<ExploreKey, typeof Target> = {
  cours: BookOpen, quiz: ListChecks, examens: FileText, arene: Trophy, jeux: Gamepad2,
};

export function ExploreRow({ items, t }: { items: { key: ExploreKey; label: string; onPress: () => void }[]; t: T }) {
  const { colors } = useTheme();
  return (
    <View>
      <SectionTitle title={t('Explorer', 'Eksplore')} style={HOME_SECTION} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {items.map((it) => {
          const Icon = EXPLORE_ICON[it.key];
          return (
            <Press key={it.key} onPress={it.onPress} accessibilityRole="button" accessibilityLabel={it.label}
              style={({ pressed }) => ({ alignItems: 'center', gap: 6, width: 60, opacity: pressed ? 0.6 : 1 })}>
              <View style={{ width: 48, height: 48, borderRadius: radiusA.tile, borderCurve: 'continuous', backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
                <Icon color={colors.azure} size={22} strokeWidth={1.75} />
              </View>
              <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.ink }}>{it.label}</Text>
            </Press>
          );
        })}
      </View>
    </View>
  );
}

/* ── Readiness strip: slim, one line + a thin meter (~80pt) ────────────── */
export function ReadinessStrip({ label, overall, target = 80, daysLeft, onPress, t }: {
  label: string; overall: number;
  /** The Objectif marker: the student's Note visée ×5 when set, else 80. */
  target?: number;
  daysLeft?: number | null; onPress: () => void; t: T;
}) {
  const { colors } = useTheme();
  return (
    <Press onPress={onPress} accessibilityRole="button"
      accessibilityLabel={[`${label} : ${overall} %`, daysLeft != null ? t(`${daysLeft} jours avant l’examen`, `${daysLeft} jou anvan egzamen an`) : null].filter(Boolean).join('. ')}
      style={({ pressed }) => ({ marginTop: 32, opacity: pressed ? 0.7 : 1 })}>
      <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 12 }}>
        <Text style={{ flex: 1, fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: colors.ink }} numberOfLines={1}>{label}</Text>
        {daysLeft != null ? <Label size={15}>{t(`${daysLeft} j`, `${daysLeft} j`)}</Label> : null}
        <StatNumber value={overall} unit="%" size={28} />
      </View>
      <Meter value={overall} target={target} onSurface={false} height={6} style={{ marginTop: 10 }} />
    </Press>
  );
}

/* ── Jeux rail ─────────────────────────────────────────────────────────── */
export function GamesRail({ isCreole, highScores, onGame, onAll, t }: {
  isCreole: boolean; highScores: Record<string, number>;
  onGame: (id: string) => void; onAll: () => void; t: T;
}) {
  const { colors } = useTheme();
  // The trivia Défi du jour lives in Arène / Jeux only (Ted, 2026-12-28).
  const items = GAMES.map((g) => {
    const rec = highScores[g.id];
    return { id: g.id, name: isCreole ? g.nameHt : g.name, sub: typeof rec === 'number' && rec > 0 ? `${t('Record', 'Rekò')} ${rec}` : `${g.minutes} min`, onPress: () => onGame(g.id) };
  });
  return (
    <View>
      <QuietSectionTitle title={t('Jeux', 'Jwèt')} action={t('Tout voir', 'Wè tout')} onAction={onAll} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 6, gap: 12 }}>
        {items.map((it) => (
          <Press key={it.id} onPress={it.onPress} accessibilityRole="button" accessibilityLabel={`${it.name}. ${it.sub}`}
            style={({ pressed }) => ({ width: 76, alignItems: 'center', opacity: pressed ? 0.6 : 1 })}>
            <GameArt gameId={it.id} size={56} />
            <Text numberOfLines={1} style={{ width: 76, textAlign: 'center', fontFamily: fonts.heading, fontSize: 13, lineHeight: 17, color: colors.ink, marginTop: 8 }}>{it.name}</Text>
            <Text numberOfLines={1} style={{ width: 76, textAlign: 'center', fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: colors.muted, fontVariant: ['tabular-nums'] }}>{it.sub}</Text>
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

/** No school yet: a compact prompt with the crafted school icon. */
export function SchoolPrompt({ onPress, t }: { onPress: () => void; t: T }) {
  const { colors } = useTheme();
  return (
    <View>
      <SectionTitle title={t('Mon école', 'Lekòl mwen')} style={HOME_SECTION} />
      <Press onPress={onPress} accessibilityRole="button" accessibilityLabel={t('Choisis ton école', 'Chwazi lekòl ou')}
        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 14, opacity: pressed ? 0.7 : 1 })}>
        <GameArt gameId="arena-school" size={52} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: colors.ink }}>{t('Choisis ton école', 'Chwazi lekòl ou')}</Text>
          <Label size={15} style={{ marginTop: 1 }}>{t('Fais gagner ton école', 'Fè lekòl ou genyen')}</Label>
        </View>
        <Text style={{ fontFamily: fonts.heading, fontSize: 15, color: colors.azure }}>{t('Choisir', 'Chwazi')}</Text>
      </Press>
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

/** School set: crest + name, three bold stats, the learner's share. A plain
 *  section (no tonal block), so it never competes with the Today tiles. */
export function MySchool({ s, onPress, t }: { s: SchoolStats; onPress: () => void; t: T }) {
  const { colors } = useTheme();
  const stats: { label: string; value: string; unit?: string }[] = [];
  if (s.rank) stats.push({ label: t('Rang', 'Ran'), value: `${s.rank}e`, unit: s.of ? ` / ${s.of}` : undefined });
  if (s.weekXp != null) stats.push({ label: t('XP cette semaine', 'XP semèn sa a'), value: s.weekXp.toLocaleString('fr-FR') });
  if (s.members != null) stats.push({ label: t('Élèves actifs', 'Elèv aktif'), value: String(s.members) });
  return (
    <View>
      <SectionTitle title={t('Mon école', 'Lekòl mwen')} style={HOME_SECTION} />
      <Press onPress={onPress} accessibilityRole="button"
        accessibilityLabel={[s.name, ...stats.map((x) => `${x.label} ${x.value}${x.unit ?? ''}`), s.myXp != null ? t(`toi ${s.myXp} XP`, `ou ${s.myXp} XP`) : null].filter(Boolean).join(', ')}
        style={({ pressed }) => ({ opacity: pressed ? 0.75 : 1 })}>
        <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14 }}>
          <View style={{ width: 52, height: 52, borderRadius: 26, backgroundColor: colors.azureFill, alignItems: 'center', justifyContent: 'center' }}>
            <Text style={{ fontFamily: fonts.numeral, fontSize: 17, color: '#FFFFFF', letterSpacing: -0.3 }}>{schoolInitials(s.name)}</Text>
          </View>
          <View style={{ flex: 1, minWidth: 0 }}>
            <Text numberOfLines={2} style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: colors.ink }}>{s.name}</Text>
            {s.myXp != null ? <Label size={15} style={{ marginTop: 1 }}>{t(`Toi : ${s.myXp.toLocaleString('fr-FR')} XP`, `Ou : ${s.myXp.toLocaleString('fr-FR')} XP`)}</Label> : null}
          </View>
        </View>
        {stats.length > 0 ? (
          <View style={{ flexDirection: 'row', marginTop: 16, gap: 28 }}>
            {stats.map((x) => (
              <View key={x.label}>
                <StatNumber value={x.value} unit={x.unit} size={22} unitSize={15} />
                <Label size={13}>{x.label}</Label>
              </View>
            ))}
          </View>
        ) : null}
        {s.forming ? (
          <View style={{ marginTop: 14 }}>
            <View style={{ flexDirection: 'row', justifyContent: 'space-between', marginBottom: 6 }}>
              <Label size={13}>{t('Équipe en formation', 'Ekip la ap fòme')}</Label>
              <Text style={{ fontFamily: fonts.heading, fontSize: 13, color: colors.ink, fontVariant: ['tabular-nums'] }}>{t(`${s.forming.have}/${s.forming.need} élèves`, `${s.forming.have}/${s.forming.need} elèv`)}</Text>
            </View>
            <MiniBar value={(s.forming.have / s.forming.need) * 100} />
          </View>
        ) : null}
      </Press>
    </View>
  );
}
