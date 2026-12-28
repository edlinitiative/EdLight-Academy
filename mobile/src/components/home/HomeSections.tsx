/**
 * Home's distinct sections (Ted, 2026-12-28: "as dynamic as possible… design
 * forward… courses, quizzes, exams, arena, games — without being too
 * crowded"). Each section is a different visual form so Home never reads as
 * a list: an ink exam card, the défi card, a row of crafted Explorer icons, a
 * slim readiness strip, a game rail and "Mon école". Real data only; a section
 * whose data is missing is not rendered by the screen.
 */
import React from 'react';
import { View, Text, ScrollView } from 'react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Svg, { Defs, LinearGradient as SvgGradient, Stop, Rect, Path, Circle, G } from 'react-native-svg';
import { Press, ProgressRing, StatNumber, Meter, Label, SectionTitle, MiniBar } from '../bd';
import { useTheme, fonts, radiusA } from '../../theme/theme';
import { ArrowRight } from 'lucide-react-native';
import GameArt from '../games/gameArt';
import { GAMES } from '../../data/games';
import { subjectIcon } from '../../utils/subjectIcon';

type T = (fr: string, ht: string) => string;
/** Section rhythm on Home: 32 above, 12 below, no rules. */
export const HOME_SECTION = { marginTop: 32, marginBottom: 12 } as const;
/** The per-subject readiness page ("Ma préparation") in the Exams stack.
 *  One constant so the exam worker's final route name is a one-line rename. */
export const READINESS_ROUTE = 'ExamPreparation';

/* ── Exam in progress: a compact ink band (≤110pt, Ted: "stop making such big cards") ── */
export function ExamHero({ subject, title, done, total, onPress, t }: {
  subject: string; title: string; done?: number | null; total?: number | null; onPress: () => void; t: T;
}) {
  const Icon = subjectIcon(subject);
  const pct = done != null && total ? Math.round((done / total) * 100) : null;
  const q = done != null && total ? `Q ${Math.min(done + 1, total)}/${total}` : null;
  return (
    <Press onPress={onPress} accessibilityRole="button"
      accessibilityLabel={[t('Reprendre l’examen', 'Kontinye egzamen an'), title, q].filter(Boolean).join('. ')}
      style={({ pressed }) => ({ borderRadius: radiusA.hero, overflow: 'hidden', opacity: pressed ? 0.9 : 1 })}>
      <LinearGradient colors={['#0E1A33', '#123B7A']} start={{ x: 0, y: 0 }} end={{ x: 1, y: 1 }}
        style={{ paddingHorizontal: 16, paddingVertical: 16, flexDirection: 'row', alignItems: 'center', gap: 14 }}>
        <View style={{ width: 44, height: 44, borderRadius: 12, backgroundColor: 'rgba(255,255,255,0.12)', alignItems: 'center', justifyContent: 'center' }}>
          <Icon color="#FFFFFF" size={22} strokeWidth={1.75} />
        </View>
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: 'rgba(255,255,255,0.75)' }}>{t('Examen en cours', 'Egzamen an kou')}</Text>
          <Text numberOfLines={2} style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: '#FFFFFF' }}>{title}</Text>
          {q ? <Text style={{ fontFamily: fonts.heading, fontSize: 13, lineHeight: 18, color: 'rgba(255,255,255,0.85)', fontVariant: ['tabular-nums'] }}>{q}</Text> : null}
        </View>
        {pct != null ? (
          <ProgressRing value={pct} label={`${pct}%`} size={44} onDark />
        ) : (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
            <Text style={{ fontFamily: fonts.heading, fontSize: 15, color: '#FFFFFF' }}>{t('Reprendre', 'Kontinye')}</Text>
            <ArrowRight color="#FFFFFF" size={18} strokeWidth={2} />
          </View>
        )}
      </LinearGradient>
    </Press>
  );
}

/* ── Défi du jour as the hero (≤110pt) ─────────────────────────────────── */
export function DailyHero({ onPress, t }: { onPress: () => void; t: T }) {
  const { colors } = useTheme();
  return (
    <Press onPress={onPress} accessibilityRole="button" accessibilityLabel={t('Défi du jour. 10 questions, +50 XP', 'Defi jodi a. 10 kesyon, +50 XP')}
      style={({ pressed }) => ({ borderRadius: radiusA.hero, backgroundColor: colors.surface, paddingHorizontal: 14, paddingVertical: 14, flexDirection: 'row', alignItems: 'center', gap: 14, opacity: pressed ? 0.85 : 1 })}>
      <GameArt gameId="daily" size={56} />
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: colors.ink }}>{t('Défi du jour', 'Defi jodi a')}</Text>
        <Label size={13}>{t('10 questions', '10 kesyon')}</Label>
        <View style={{ flexDirection: 'row', gap: 3, marginTop: 8 }}>
          {Array.from({ length: 10 }, (_, i) => <View key={i} style={{ flex: 1, height: 3, borderRadius: 2, backgroundColor: colors.surfaceAlt }} />)}
        </View>
      </View>
      <StatNumber value="+50" size={20} color={colors.azure} unit=" XP" unitSize={13} />
    </Press>
  );
}

/* ── Explorer: everything the app does, five crafted icons ──────────────── */
const N = '#0F1D33';
export type ExploreKey = 'cours' | 'quiz' | 'examens' | 'arene' | 'jeux';
const EXPLORE_GRAD: Record<ExploreKey, [string, string]> = {
  cours: ['#3B82F6', '#1D4ED8'],
  quiz: ['#10B981', '#047857'],
  examens: ['#8B5CF6', '#6D28D9'],
  arene: ['#F26A45', '#C2410C'],
  jeux: ['#FBBF24', '#D97706'],
};
/** Hero shape: hard navy offset shadow + navy outline (the GameArt craft). */
function Hero({ d, fill = '#FFFDF8' }: { d: string; fill?: string }) {
  return (
    <G>
      <Path d={d} fill={N} transform="translate(3 3)" />
      <Path d={d} fill={fill} stroke={N} strokeWidth={2} strokeLinejoin="round" />
    </G>
  );
}
export function ExploreArt({ k, size }: { k: ExploreKey; size: number }) {
  const [a, b] = EXPLORE_GRAD[k];
  const id = `ex-${k}`;
  return (
    <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
      style={{ width: size, height: size, borderRadius: Math.round(size * 0.26), borderCurve: 'continuous', overflow: 'hidden' }}>
      <Svg width="100%" height="100%" viewBox="0 0 100 100">
        <Defs>
          <SvgGradient id={id} x1="0" y1="0" x2="1" y2="1"><Stop offset="0" stopColor={a} /><Stop offset="1" stopColor={b} /></SvgGradient>
          <SvgGradient id={`${id}-g`} x1="0" y1="0" x2="0" y2="1"><Stop offset="0" stopColor="#fff" stopOpacity={0.22} /><Stop offset="0.5" stopColor="#fff" stopOpacity={0} /></SvgGradient>
        </Defs>
        <Rect x={0} y={0} width={100} height={100} fill={`url(#${id})`} />
        {k === 'cours' ? (
          <G>
            <Hero d="M16 30 Q33 23 50 31 Q67 23 84 30 L84 72 Q67 65 50 73 Q33 65 16 72 Z" />
            <Path d="M50 31 L50 73" stroke={N} strokeWidth={2} />
            <Path d="M24 40 Q32 37 41 40 M24 49 Q32 46 41 49 M59 40 Q67 37 76 40" stroke="rgba(15,29,51,0.35)" strokeWidth={2.5} strokeLinecap="round" fill="none" />
            <Circle cx={67} cy={60} r={11} fill="#FFD23F" stroke={N} strokeWidth={2} />
            <Path d="M64 55 L72 60 L64 65 Z" fill={N} />
          </G>
        ) : k === 'quiz' ? (
          <G>
            <Hero d="M26 18 H74 a6 6 0 0 1 6 6 V76 a6 6 0 0 1 -6 6 H26 a6 6 0 0 1 -6 -6 V24 a6 6 0 0 1 6 -6 Z" />
            {[34, 50, 66].map((y, i) => (
              <G key={y}>
                <Rect x={29} y={y - 6} width={12} height={12} rx={3} fill={i === 1 ? '#10B981' : '#FFFFFF'} stroke={N} strokeWidth={2} />
                {i === 1 ? <Path d={`M31.5 ${y} l3 3 l5 -6`} stroke="#fff" strokeWidth={2.5} fill="none" strokeLinecap="round" strokeLinejoin="round" /> : null}
                <Path d={`M47 ${y} H70`} stroke="rgba(15,29,51,0.35)" strokeWidth={3} strokeLinecap="round" />
              </G>
            ))}
          </G>
        ) : k === 'examens' ? (
          <G>
            <Path d="M24 18 H60 L72 30 V78 H24 Z" fill="rgba(15,29,51,0.22)" />
            <Hero d="M30 22 H66 L78 34 V82 H30 Z" />
            <Path d="M66 22 V34 H78" fill="none" stroke={N} strokeWidth={2} strokeLinejoin="round" />
            <Path d="M38 46 H70 M38 56 H70 M38 66 H56" stroke="rgba(15,29,51,0.35)" strokeWidth={3} strokeLinecap="round" />
            <Circle cx={68} cy={70} r={12} fill="#F43F5E" stroke={N} strokeWidth={2} />
            <Path d="M62 70 l4 4 l8 -9" stroke="#fff" strokeWidth={3} fill="none" strokeLinecap="round" strokeLinejoin="round" />
          </G>
        ) : k === 'arene' ? (
          <G>
            <Path d="M30 30 Q16 30 18 42 Q20 52 34 52 M70 30 Q84 30 82 42 Q80 52 66 52" fill="none" stroke={N} strokeWidth={4} strokeLinecap="round" />
            <Hero d="M30 22 H70 V42 Q70 62 50 62 Q30 62 30 42 Z" fill="#FFD23F" />
            <Path d="M44 62 H56 V70 H44 Z" fill={N} />
            <Hero d="M34 70 H66 V80 H34 Z" />
            <Path d="M39 30 Q39 46 47 52" stroke="rgba(255,255,255,0.65)" strokeWidth={3} fill="none" strokeLinecap="round" />
          </G>
        ) : (
          <G>
            <Hero d="M28 34 H72 Q86 34 88 54 Q90 72 78 72 Q70 72 64 62 H36 Q30 72 22 72 Q10 72 12 54 Q14 34 28 34 Z" />
            <Path d="M30 48 V58 M25 53 H35" stroke={N} strokeWidth={3.5} strokeLinecap="round" />
            <Circle cx={66} cy={49} r={4} fill="#F43F5E" stroke={N} strokeWidth={1.5} />
            <Circle cx={74} cy={57} r={4} fill="#3B82F6" stroke={N} strokeWidth={1.5} />
          </G>
        )}
        <Rect x={0} y={0} width={100} height={100} fill={`url(#${id}-g)`} />
      </Svg>
    </View>
  );
}

export function ExploreRow({ items, t }: { items: { key: ExploreKey; label: string; onPress: () => void }[]; t: T }) {
  const { colors } = useTheme();
  return (
    <View>
      <SectionTitle title={t('Explorer', 'Eksplore')} style={HOME_SECTION} />
      <View style={{ flexDirection: 'row', justifyContent: 'space-between' }}>
        {items.map((it) => (
          <Press key={it.key} onPress={it.onPress} accessibilityRole="button" accessibilityLabel={it.label}
            style={({ pressed }) => ({ alignItems: 'center', gap: 8, width: 62, opacity: pressed ? 0.7 : 1, transform: [{ scale: pressed ? 0.96 : 1 }] })}>
            <ExploreArt k={it.key} size={52} />
            <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 13, color: colors.ink }}>{it.label}</Text>
          </Press>
        ))}
      </View>
    </View>
  );
}

/* ── Readiness strip: slim, one line + a thin meter (~80pt) ────────────── */
export function ReadinessStrip({ label, overall, daysLeft, onPress, t }: {
  label: string; overall: number; daysLeft?: number | null; onPress: () => void; t: T;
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
      <Meter value={overall} target={80} onSurface={false} height={6} style={{ marginTop: 10 }} />
    </Press>
  );
}

/* ── Jeux rail ─────────────────────────────────────────────────────────── */
export function GamesRail({ isCreole, highScores, dailyDone, onDaily, onGame, onAll, t }: {
  isCreole: boolean; highScores: Record<string, number>; dailyDone: boolean;
  onDaily: () => void; onGame: (id: string) => void; onAll: () => void; t: T;
}) {
  const { colors } = useTheme();
  const items = [
    { id: 'daily', name: t('Défi du jour', 'Defi jodi a'), sub: dailyDone ? t('Fait', 'Fini') : '+50 XP', badge: !dailyDone, onPress: onDaily },
    ...GAMES.map((g) => {
      const rec = highScores[g.id];
      return { id: g.id, name: isCreole ? g.nameHt : g.name, sub: typeof rec === 'number' && rec > 0 ? `${t('Record', 'Rekò')} ${rec}` : `${g.minutes} min`, badge: false, onPress: () => onGame(g.id) };
    }),
  ];
  return (
    <View>
      <SectionTitle title={t('Jeux', 'Jwèt')} action={t('Tout voir', 'Wè tout')} onAction={onAll} style={HOME_SECTION} />
      <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginHorizontal: -20 }} contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 6, gap: 16 }}>
        {items.map((it) => (
          <Press key={it.id} onPress={it.onPress} accessibilityRole="button" accessibilityLabel={`${it.name}. ${it.sub}`}
            style={({ pressed }) => ({ width: 72, alignItems: 'center', opacity: pressed ? 0.75 : 1, transform: [{ scale: pressed ? 0.96 : 1 }] })}>
            <View>
              <GameArt gameId={it.id} size={64} />
              {it.badge ? (
                <View style={{ position: 'absolute', top: -6, right: -6, backgroundColor: colors.azureFill, borderRadius: 8, paddingHorizontal: 6, paddingVertical: 2, borderWidth: 2, borderColor: colors.bg }}>
                  <Text style={{ fontFamily: fonts.heading, fontSize: 11, lineHeight: 14, color: '#fff' }}>{t('Du jour', 'Jodi a')}</Text>
                </View>
              ) : null}
            </View>
            <Text numberOfLines={2} style={{ width: 72, textAlign: 'center', fontFamily: fonts.heading, fontSize: 13, lineHeight: 17, color: colors.ink, marginTop: 8 }}>{it.name}</Text>
            <Text numberOfLines={1} style={{ width: 72, textAlign: 'center', fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: colors.muted, fontVariant: ['tabular-nums'] }}>{it.sub}</Text>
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
