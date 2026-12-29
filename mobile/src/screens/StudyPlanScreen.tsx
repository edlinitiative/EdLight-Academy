/**
 * Mon plan: ONE plan, anchored to the student's exam (hooks/useStudyCalendar,
 * utils/studyCalendar). Bac 2027-06-28 for NS4, 9e AF 2027-06-14, pré-fac on
 * the Université visée's concours date when published, else a rolling 8
 * weeks. Works signed out (the plan and its reminders live on the phone).
 *
 *   tonal block   "182 j avant le Bac" + this week 3/6, the week strip
 *                 (dot = done, ring = today, faint dot = planned)
 *   day row       the selected day's item (today by default). Practice days
 *                 become "Fait" only by finishing the day's questions; mock /
 *                 Bac blanc days (sat on paper) keep a muted "Marquer fait"
 *   14 jours      the agenda, or Mois: a month grid with the same markers
 *   rappel        the daily study reminder's hour
 *   bottom        Commencer = today's item (10 questions, a subject mock,
 *                 the série Bac blanc)
 *
 * The old server 4/6/8/12-week form (/api/generate-plan) is retired here;
 * services/studyPlanService stays for the web and older data, unread.
 */
import React, { useMemo, useState } from 'react';
import { CORNER } from '../theme/theme';
import { View, Text, ScrollView, Pressable } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import {
  ChevronLeft, ChevronRight, Play, Target, FileText, GraduationCap, Coffee, type LucideIcon,
} from 'lucide-react-native';
import useStore from '../contexts/store';
import { useTheme, touch } from '../theme/theme';
import {
  HeroBlock, StatNumber, Label, Segmented, ActionBar, actionBarSpace, IconButton, TextLink, META_SEP,
} from '../components/bd';
import { Skeleton, SkeletonGroup, SkeletonRows } from '../components/StateViews';
import { useContentContainerStyle } from '../components/ui/ContentContainer';
import StudyReminderRow from '../components/plan/StudyReminderRow';
import { useStudyCalendar } from '../hooks/useStudyCalendar';
import { useBacBlanc } from '../hooks/useBacBlanc';
import { compositionMeta } from '../utils/bacBlanc';
import { monthGrid, addDays, type CalendarItem, type DayState } from '../utils/studyCalendar';
import { subjectDisplayName } from '../utils/examUtils';
import { tapLight } from '../utils/haptics';
import Icon from '../components/ui/Icon';
import { SectionTitle, ValueRow } from '../components/exams/kit';
import SubpageHeader from '../components/exams/SubpageHeader';
import { durationLabel } from '../components/home/accueil';

const GUTTER = 20;
const AGENDA_DAYS = 14;
const LETTERS = ['L', 'M', 'M', 'J', 'V', 'S', 'D'];
const DAYS_FR = ['Lun', 'Mar', 'Mer', 'Jeu', 'Ven', 'Sam', 'Dim'];
const DAYS_HT = ['Len', 'Mad', 'Mèk', 'Jed', 'Van', 'Sam', 'Dim'];
const DAYS_LONG_FR = ['Lundi', 'Mardi', 'Mercredi', 'Jeudi', 'Vendredi', 'Samedi', 'Dimanche'];
const DAYS_LONG_HT = ['Lendi', 'Madi', 'Mèkredi', 'Jedi', 'Vandredi', 'Samdi', 'Dimanch'];
const MONTHS_FR = ['Janvier', 'Février', 'Mars', 'Avril', 'Mai', 'Juin', 'Juillet', 'Août', 'Septembre', 'Octobre', 'Novembre', 'Décembre'];
const MONTHS_HT = ['Janvye', 'Fevriye', 'Mas', 'Avril', 'Me', 'Jen', 'Jiyè', 'Out', 'Septanm', 'Oktòb', 'Novanm', 'Desanm'];

const parse = (iso: string) => { const [y, m, d] = iso.split('-').map(Number); return new Date(y, m - 1, d); };
const dow = (iso: string) => (parse(iso).getDay() + 6) % 7; // Mon = 0

const KIND_ICON: Record<CalendarItem['kind'], LucideIcon> = { practice: Target, mock: FileText, bacBlanc: GraduationCap, rest: Coffee };

export default function StudyPlanScreen({ onClose }: { onClose?: () => void }) {
  const language = useStore((s) => s.language);
  const { colors, fonts } = useTheme();
  const navigation = useNavigation<any>();
  const centerColumn = useContentContainerStyle('readable');
  const insets = useSafeAreaInsets();
  const ht = language === 'ht';
  const t = (fr: string, h: string) => (ht ? h : fr);

  const cal = useStudyCalendar();
  const today = cal.items[0]?.date ?? cal.daily.date;
  const [selected, setSelected] = useState<string | null>(null);
  const [view, setView] = useState<'agenda' | 'month'>('agenda');
  const [month, setMonth] = useState(() => { const d = parse(cal.daily.date); return { y: d.getFullYear(), m: d.getMonth() }; });
  const [opening, setOpening] = useState(false);

  const byDate = useMemo(() => new Map(cal.items.map((c) => [c.date, c])), [cal.items]);
  const day = selected ?? today;
  const dayItem = byDate.get(day) ?? null;
  const is9e = cal.anchor.kind === '9e';
  // Bac with a filière: the Bac blanc is a 7-day série with its own hub.
  const bb = useBacBlanc();
  const hubOn = cal.anchor.kind === 'bac' && !!bb.composition;
  const openHub = () => {
    tapLight();
    onClose?.();
    navigation.navigate('Main', { screen: 'Exams', params: { screen: 'BacBlanc', initial: false } });
  };

  // ── Copy ─────────────────────────────────────────────────────────────
  const titleOf = (it: CalendarItem) => (it.kind === 'practice' ? t('Entraînement', 'Antrènman')
    : it.kind === 'mock' ? t('Examen blanc', 'Egzamen blan')
      : it.kind === 'bacBlanc' ? (is9e ? t('Examen blanc du 9e', 'Egzamen blan 9yèm') : t('Bac blanc', 'Bak blan'))
        : t('Repos', 'Repo'));
  const countOf = (it: CalendarItem) => (typeof it.questions === 'number' && it.questions > 0 ? t(`${it.questions} questions`, `${it.questions} kesyon`) : null);
  const minutesOf = (it: CalendarItem) => (typeof it.minutes === 'number' && it.minutes > 0 ? durationLabel(it.minutes) : null);
  const metaOf = (it: CalendarItem) => {
    const s = it.subject ? subjectDisplayName(it.subject) : '';
    // Only known values (FIX-R1/R2): no invented "10 questions" or "2 h".
    if (it.kind === 'practice') return [s, countOf(it), minutesOf(it)].filter(Boolean).join(META_SEP);
    if (it.kind === 'mock') return [s, minutesOf(it)].filter(Boolean).join(META_SEP);
    if (it.kind === 'bacBlanc') {
      // Phase 2: the série's real count, from the session or the composition.
      if (hubOn && bb.view.mode === 'open' && bb.view.hero.kind === 'count') return `${bb.view.hero.done} / ${bb.view.hero.total}`;
      if (hubOn && bb.composition) return compositionMeta(bb.composition.papers.length, t);
      return t('Toutes les matières', 'Tout matyè yo');
    }
    return '';
  };
  const dayName = (iso: string) => (iso === today ? t('Aujourd’hui', 'Jodi a')
    : iso === addDays(today, 1) ? t('Demain', 'Demen')
      : `${(ht ? DAYS_LONG_HT : DAYS_LONG_FR)[dow(iso)]} ${parse(iso).getDate()}`);
  const examWord = cal.anchor.kind === 'bac' ? t('avant le Bac', 'anvan Bak la')
    : cal.anchor.kind === '9e' ? t('avant le 9e', 'anvan 9yèm nan')
      : cal.anchor.kind === 'school' ? t(`avant le concours ${cal.anchor.school ?? ''}`.trim(), `anvan konkou ${cal.anchor.school ?? ''}`.trim())
        : null;

  // ── Open today's item ────────────────────────────────────────────────
  const todayItem = cal.todayItem;
  const todayDone = todayItem ? cal.isDone(todayItem.date) : false;
  const canStart = !!todayItem && todayItem.kind !== 'rest' && !todayDone;
  const start = async () => {
    if (!todayItem || opening) return;
    tapLight();
    setOpening(true);
    try {
      const target = await cal.targetFor(todayItem, t('Entraînement du jour', 'Antrènman jodi a'));
      if (!target) return;
      onClose?.();
      // This screen sits on the ROOT stack; the tabs live under "Main".
      // `initial: false` keeps ExamLanding under the pushed screen.
      navigation.navigate('Main', { screen: 'Exams', params: { screen: target.screen, params: target.params, initial: false } });
    } finally {
      setOpening(false);
    }
  };

  // ── Pieces ───────────────────────────────────────────────────────────
  const Dot = ({ state, size = 6 }: { state: DayState | 'mock'; size?: number }) => {
    const filled = state === 'done' || state === 'todayDone';
    const ring = state === 'today' || state === 'mock';
    const faint = state === 'planned';
    const missed = state === 'missed';
    if (state === 'rest') return <View style={{ width: size, height: size }} />;
    return (
      <View style={{
        width: size, height: size, borderRadius: size / 2,
        backgroundColor: filled ? colors.azure : faint ? colors.border : 'transparent',
        borderWidth: ring || missed ? 1.5 : 0, borderColor: ring ? colors.azure : colors.border,
      }} />
    );
  };

  const header = (
    onClose ? (
      <SubpageHeader onBack={() => { tapLight(); onClose(); }} title={t('Mon plan', 'Plan mwen')} />
    ) : (
      <View style={{ paddingHorizontal: GUTTER, paddingTop: 20 }}>
        <Text accessibilityRole="header" numberOfLines={1} maxFontSizeMultiplier={1.4} style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.35, color: colors.ink }}>
          {t('Mon plan', 'Plan mwen')}
        </Text>
      </View>
    )
  );

  const loading = cal.items.length === 0;
  const agenda = cal.items.filter((c) => c.date > day).slice(0, AGENDA_DAYS);
  const grid = monthGrid(month.y, month.m);
  const shiftMonth = (n: number) => setMonth(({ y, m }) => { const d = new Date(y, m + n, 1); return { y: d.getFullYear(), m: d.getMonth() }; });
  const lastPlanned = cal.items[cal.items.length - 1]?.date;

  // Practice rows lead with the subject: it is the datum that differs.
  const rowTitleOf = (it: CalendarItem) => (it.kind === 'practice' && it.subject ? subjectDisplayName(it.subject) : titleOf(it));
  const rowMetaOf = (it: CalendarItem) => (it.kind === 'practice' && it.subject
    ? ([countOf(it), minutesOf(it)].filter(Boolean).join(META_SEP) || null) : metaOf(it));

  const dayRow = (iso: string, item: CalendarItem | null) => {
    const done = cal.isDone(iso);
    // Only a paper sat away from the app is self-marked; practice is marked by doing it.
    // The Bac blanc série marks its day itself (a session started), so no "Marquer fait".
    const hub = !!item && item.kind === 'bacBlanc' && hubOn;
    const markable = !!item && !hub && (item.kind === 'mock' || item.kind === 'bacBlanc') && iso <= today;
    const title = item ? rowTitleOf(item) : t('Rien de prévu', 'Anyen pa prevwa');
    return (
      <ValueRow
        icon={item ? KIND_ICON[item.kind] : Coffee}
        title={title}
        subtitle={item ? rowMetaOf(item) || undefined : undefined}
        value={done ? (
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6 }}>
            <Dot state="done" size={8} />
            <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.ink }}>{t('Fait', 'Fèt')}</Text>
          </View>
        ) : markable ? (
          <TextLink small label={t('Marquer fait', 'Make fèt')} style={{ color: colors.muted, fontFamily: fonts.medium }}
            accessibilityLabel={t(`Marquer ${title} comme fait`, `Make ${title} kòm fèt`)} onPress={() => { tapLight(); cal.toggleDone(item!); }} />
        ) : undefined}
        accessibilityLabel={[dayName(iso), title, item ? rowMetaOf(item) : '', done ? t('fait', 'fèt') : ''].filter(Boolean).join(', ')}
        onPress={hub ? openHub : undefined}
        last
      />
    );
  };

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      {header}
      <ScrollView contentContainerStyle={[{ paddingHorizontal: GUTTER, paddingBottom: canStart ? actionBarSpace(insets.bottom, false) : 48 }, centerColumn]} showsVerticalScrollIndicator={false}>
        {loading ? (
          <SkeletonGroup style={{ marginTop: 16 }}>
            <Skeleton width="100%" height={150} radius={CORNER} />
            <SkeletonRows rows={4} style={{ marginTop: 14 }} />
          </SkeletonGroup>
        ) : (
          <>
            {/* Countdown + this week: the screen's one tonal block. */}
            <HeroBlock style={{ marginTop: 16 }}>
              <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}
                accessible
                accessibilityLabel={[
                  cal.daysLeft != null && examWord ? `${cal.daysLeft} ${t('jours', 'jou')} ${examWord}` : '',
                  t(`Cette semaine ${cal.progress.done} sur ${cal.progress.total}`, `Semèn sa a ${cal.progress.done} sou ${cal.progress.total}`),
                ].filter(Boolean).join('. ')}>
                {cal.daysLeft != null && examWord ? (
                  <View>
                    <StatNumber value={cal.daysLeft} unit=" j" size={28} />
                    <Label>{examWord}</Label>
                  </View>
                ) : (
                  <View>
                    <StatNumber value={8} unit={t(' sem.', ' sem.')} size={28} />
                    <Label>{t('plan glissant', 'plan k ap glise')}</Label>
                  </View>
                )}
                <View style={{ alignItems: 'flex-end' }}>
                  <StatNumber value={cal.progress.done} unit={`/${cal.progress.total}`} size={17} />
                  <Label>{t('cette semaine', 'semèn sa a')}</Label>
                </View>
              </View>

              {/* Week strip, Monday → Sunday. */}
              <View style={{ flexDirection: 'row', marginTop: 12 }} accessibilityRole="tablist">
                {cal.week.map((d, i) => {
                  const on = d.date === day;
                  const isToday = d.date === today;
                  return (
                    <Pressable
                      key={d.date}
                      onPress={() => { setSelected(d.date); setView('agenda'); }}
                      accessibilityRole="tab"
                      accessibilityState={{ selected: on }}
                      accessibilityLabel={`${dayName(d.date)}${d.item ? `, ${titleOf(d.item)}` : ''}${d.state === 'done' || d.state === 'todayDone' ? `, ${t('fait', 'fèt')}` : d.state === 'missed' ? `, ${t('manqué', 'rate')}` : ''}`}
                      style={{ flex: 1, minHeight: 56, alignItems: 'center', justifyContent: 'center', gap: 4 }}
                    >
                      <Text maxFontSizeMultiplier={1.4} style={{ fontFamily: fonts.medium, fontSize: 13, color: isToday ? colors.azure : colors.muted }}>{LETTERS[i]}</Text>
                      <Text maxFontSizeMultiplier={1.4} style={{ fontFamily: on ? fonts.heading : fonts.medium, fontSize: 15, color: on ? colors.ink : colors.muted, fontVariant: ['tabular-nums'] }}>{parse(d.date).getDate()}</Text>
                      <Dot state={d.state} />
                    </Pressable>
                  );
                })}
              </View>
            </HeroBlock>

            {/* The selected day (today by default). */}
            <SectionTitle title={dayName(day)} />
            {dayRow(day, dayItem)}

            <Segmented
              items={[{ key: 'agenda', label: t('14 jours', '14 jou') }, { key: 'month', label: t('Mois', 'Mwa') }]}
              value={view}
              onChange={(k) => setView(k as 'agenda' | 'month')}
              style={{ marginTop: 24 }}
            />

            {view === 'agenda' ? (
              <View style={{ marginTop: 8 }}>
                {agenda.map((it) => {
                  const dIdx = dow(it.date);
                  const rest = it.kind === 'rest';
                  // Practice rows lead with the subject (14 "Entraînement" in a row read as a wall).
                  const rowTitle = rowTitleOf(it);
                  const rowMeta = rowMetaOf(it);
                  return (
                    <Pressable key={it.date} onPress={() => setSelected(it.date)} accessibilityRole="button"
                      accessibilityLabel={[dayName(it.date), rowTitle, rowMeta].filter(Boolean).join(', ')}
                      style={{ minHeight: 52 }}>
                      {({ pressed }) => (
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 52, paddingVertical: 8, opacity: pressed ? 0.6 : 1 }}>
                      <View style={{ width: 36, alignItems: 'center' }}>
                        <Text maxFontSizeMultiplier={1.4} style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted }}>{(ht ? DAYS_HT : DAYS_FR)[dIdx]}</Text>
                        <Text maxFontSizeMultiplier={1.4} style={{ fontFamily: fonts.medium, fontSize: 15, color: colors.ink, fontVariant: ['tabular-nums'] }}>{parse(it.date).getDate()}</Text>
                      </View>
                      <View style={{ flex: 1, minWidth: 0 }}>
                        <Text numberOfLines={1} style={{ fontFamily: rest ? fonts.regular : fonts.medium, fontSize: 15, lineHeight: 20, color: rest ? colors.muted : colors.ink }}>{rowTitle}</Text>
                        {!rest ? <Text numberOfLines={1} style={{ marginTop: 1, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{rowMeta}</Text> : null}
                      </View>
                      {it.kind === 'mock' || it.kind === 'bacBlanc' ? <Dot state="mock" size={8} /> : null}
                      </View>
                      )}
                    </Pressable>
                  );
                })}
              </View>
            ) : (
              <View style={{ marginTop: 12 }}>
                <View style={{ flexDirection: 'row', alignItems: 'center' }}>
                  <IconButton icon={ChevronLeft} edge="left" onPress={() => shiftMonth(-1)} accessibilityLabel={t('Mois précédent', 'Mwa anvan')} />
                  <Text accessibilityRole="header" style={{ flex: 1, textAlign: 'center', fontFamily: fonts.medium, fontSize: 15, color: colors.ink }}>
                    {`${(ht ? MONTHS_HT : MONTHS_FR)[month.m]} ${month.y}`}
                  </Text>
                  <IconButton icon={ChevronRight} edge="right" onPress={() => shiftMonth(1)} accessibilityLabel={t('Mois suivant', 'Mwa apre')} />
                </View>
                <View style={{ flexDirection: 'row', marginTop: 4 }}>
                  {LETTERS.map((l, i) => (
                    <Text key={i} style={{ flex: 1, textAlign: 'center', fontFamily: fonts.medium, fontSize: 13, color: colors.muted }}>{l}</Text>
                  ))}
                </View>
                {grid.map((wk, wi) => (
                  <View key={wi} style={{ flexDirection: 'row' }}>
                    {wk.map((iso, ci) => {
                      if (!iso) return <View key={ci} style={{ flex: 1, height: 48 }} />;
                      const it = byDate.get(iso) ?? null;
                      const done = cal.isDone(iso);
                      const examDay = iso === cal.anchor.date;
                      const state: DayState | 'mock' = done ? 'done'
                        // Past days: only the done ones carry a mark (the week strip shows missed days).
                        : iso < today ? 'rest'
                          : !it || it.kind === 'rest' ? 'rest'
                            : it.kind === 'practice' ? 'planned' : 'mock';
                      const on = iso === day;
                      const outside = iso > (lastPlanned ?? iso) && !examDay;
                      return (
                        <Pressable key={ci} onPress={() => setSelected(iso)} disabled={outside && !examDay}
                          accessibilityRole="button"
                          accessibilityState={{ selected: on }}
                          accessibilityLabel={[dayName(iso), examDay ? (cal.anchor.kind === 'bac' ? 'Bac' : examWord ?? '') : it ? titleOf(it) : '', done ? t('fait', 'fèt') : ''].filter(Boolean).join(', ')}
                          style={{ flex: 1, height: 48, alignItems: 'center', justifyContent: 'center', gap: 3, backgroundColor: on ? colors.surface : 'transparent' }}>
                          <Text maxFontSizeMultiplier={1.4} style={{
                            fontFamily: examDay || iso === today ? fonts.heading : fonts.regular, fontSize: 15,
                            color: examDay ? colors.azure : iso < today || outside ? colors.faint : colors.ink, fontVariant: ['tabular-nums'],
                          }}>{parse(iso).getDate()}</Text>
                          {examDay ? <View style={{ width: 14, height: 2, backgroundColor: colors.azure }} /> : <Dot state={state} />}
                        </Pressable>
                      );
                    })}
                  </View>
                ))}
              </View>
            )}

            {/* The daily study reminder. */}
            <SectionTitle title={t('Rappel', 'Rapèl')} />
            <StudyReminderRow />
          </>
        )}
      </ScrollView>
      {canStart ? (
        <ActionBar
          tabBar={false}
          primary={{
            label: t('Commencer', 'Kòmanse'), icon: Play, onPress: start, loading: opening || cal.daily.busy,
            accessibilityLabel: `${t('Commencer', 'Kòmanse')} : ${rowTitleOf(todayItem!)}`,
          }}
        />
      ) : null}
    </SafeAreaView>
  );
}
