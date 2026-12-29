/**
 * Créer un examen (direction A, Ted 2026-12-28).
 *
 * Subjects (multi-select) → themes (the catalog's topic tags) → length and
 * duration → "Générer l'examen". The paper is drawn from the real national
 * papers by utils/customExam, registered locally (examCatalog
 * registerLocalExam) and opened in the normal ExamTake flow, so grading,
 * drafts, the timer, results and history all work unchanged.
 */
import React from 'react';
import { View, Text, ScrollView } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute, RouteProp } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { Check, Play } from 'lucide-react-native';
import useStore from '../contexts/store';
import { useTheme, fonts } from '../theme/theme';
import {
  HeroBlock, Label, ActionBar, actionBarSpace, TextLink, Press,
} from '../components/bd';
import { SectionTitle, ValueRow } from '../components/exams/kit';
import SubpageHeader from '../components/exams/SubpageHeader';
import { Skeleton, InlineError } from '../components/StateViews';
import { useContentContainerStyle } from '../components/ui/ContentContainer';
import { tapLight } from '../utils/haptics';
import { subjectIcon } from '../utils/subjectIcon';
import { useSubjectAccentFn } from '../theme/subjectAccent';
import { subjectDisplayName } from '../utils/examUtils';
import { fetchCatalogIndex, fetchSingleExam, registerLocalExam } from '../utils/examCatalog';
import { paperInTrack } from '../utils/examTracks';
import { paperInSchool, schoolOptions, schoolShortName } from '../utils/examSchools';
import {
  entryMatchesLevel, subjectBanks, generateCustomExam, customExamSize, CUSTOM_COUNTS, CUSTOM_DURATIONS, type SubjectBank,
} from '../utils/customExam';
import type { ExamsParamList } from '../navigation/ExamsNavigator';
import Icon from '../components/ui/Icon';
import AppIcon from '../components/ui/Icon';

type Nav = NativeStackNavigationProp<ExamsParamList, 'ExamBuilder'>;
type Route = RouteProp<ExamsParamList, 'ExamBuilder'>;

const THEMES_SHOWN = 6;

function durationText(min: number | null, t: (fr: string, ht: string) => string): string {
  if (min == null) return t('Libre', 'Lib');
  return min >= 60 ? `${min / 60} h` : `${min} min`;
}

/** One option of the hero's number pickers: a big numeral, ink when chosen. */
function NumberOption({ label, unit, on, onPress, accessibilityLabel }: {
  label: string; unit?: string; on: boolean; onPress: () => void; accessibilityLabel: string;
}) {
  const { colors } = useTheme();
  return (
    <Press onPress={onPress} accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={accessibilityLabel} hitSlop={6}
      style={({ pressed }) => ({ minHeight: 44, justifyContent: 'flex-end', opacity: pressed ? 0.6 : 1 })}>
      <Text style={{ fontFamily: on ? fonts.numeral : fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.4, color: on ? colors.ink : colors.faint, fontVariant: ['tabular-nums'] }}>
        {label}
        {unit ? <Text style={{ fontFamily: fonts.medium, fontSize: 13, letterSpacing: 0 }}>{unit}</Text> : null}
      </Text>
      <View style={{ height: 2, marginTop: 4, borderRadius: 1, backgroundColor: on ? colors.azure : 'transparent' }} />
    </Press>
  );
}

export default function ExamBuilderScreen() {
  const navigation = useNavigation<Nav>();
  const route = useRoute<Route>();
  const level = route.params?.level ?? 'terminale';
  // Filière (Bac) or école visée (Université) chosen on the landing: the draw
  // only uses that série's / school's papers.
  const track = route.params?.track;
  const school = route.params?.school;
  const { colors } = useTheme();
  const accentOf = useSubjectAccentFn();
  const insets = useSafeAreaInsets();
  const centerColumn = useContentContainerStyle('readable');
  const language = useStore((s) => s.language);
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);

  const [index, setIndex] = React.useState<any[] | null>(null);
  const [failed, setFailed] = React.useState(false);
  const [attempt, setAttempt] = React.useState(0);
  React.useEffect(() => {
    let active = true;
    setFailed(false);
    fetchCatalogIndex()
      .then((c) => { if (active) { setIndex(Array.isArray(c) ? c : []); if (!c?.length) setFailed(true); } })
      .catch(() => { if (active) { setIndex([]); setFailed(true); } });
    return () => { active = false; };
  }, [attempt]);

  const pool = React.useMemo(() => {
    if (!index) return null;
    const others = school ? schoolOptions(index.filter((e) => entryMatchesLevel(e, level))).others : [];
    return index.filter((e) => paperInTrack(e, track) && paperInSchool(e, school, others));
  }, [index, level, track, school]);
  const banks: SubjectBank[] = React.useMemo(() => (pool ? subjectBanks(pool, level) : []), [pool, level]);

  const [subjects, setSubjects] = React.useState<string[]>([]);
  const [themes, setThemes] = React.useState<string[]>([]);
  const [expanded, setExpanded] = React.useState<Record<string, boolean>>({});
  const [count, setCount] = React.useState<number>(20);
  const [duration, setDuration] = React.useState<number | null>(60);
  const [busy, setBusy] = React.useState(false);
  const [empty, setEmpty] = React.useState(false);

  const toggleSubject = (s: string) => {
    tapLight();
    setEmpty(false);
    setSubjects((cur) => {
      const next = cur.includes(s) ? cur.filter((x) => x !== s) : [...cur, s];
      // Themes of a removed subject go with it.
      const allowed = new Set(banks.filter((b) => next.includes(b.subject)).flatMap((b) => b.themes.map((x) => x.theme)));
      setThemes((th) => th.filter((x) => allowed.has(x)));
      return next;
    });
  };
  const toggleTheme = (th: string) => {
    tapLight();
    setEmpty(false);
    setThemes((cur) => (cur.includes(th) ? cur.filter((x) => x !== th) : [...cur, th]));
  };

  const chosenBanks = banks.filter((b) => subjects.includes(b.subject) && b.themes.length > 0);

  async function generate() {
    if (!pool || subjects.length === 0 || busy) return;
    tapLight();
    setBusy(true);
    setEmpty(false);
    try {
      // A theme only narrows its own subject: subjects with no theme picked
      // keep all their papers.
      const exam = await generateCustomExam(
        pool,
        { level, subjects, themes, count, durationMin: duration, title: t('Examen personnalisé', 'Egzamen pèsonalize') },
        (id) => fetchSingleExam(id),
      );
      if (customExamSize(exam) === 0) { setEmpty(true); return; }
      await registerLocalExam(exam);
      navigation.navigate('ExamTake', { level, examId: exam.exam_id, paperName: t('Examen personnalisé', 'Egzamen pèsonalize') });
    } catch {
      setEmpty(true);
    } finally {
      setBusy(false);
    }
  }

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView className="flex-1" contentContainerStyle={[{ paddingHorizontal: 20, paddingBottom: actionBarSpace(insets.bottom) }, centerColumn]} showsVerticalScrollIndicator={false}>
        <SubpageHeader inset={false} crumb={t('Examens', 'Egzamen yo')} onBack={() => { tapLight(); navigation.goBack(); }}
          title={t('Créer un examen', 'Kreye yon egzamen')}
          sub={school ? schoolShortName(school) : track ? (track === 'LET' ? t('Lettres', 'Lèt') : track === 'ARTS' ? 'Arts' : track) : undefined} />

        <SectionTitle title={t('Matières', 'Matyè')} meta={subjects.length ? String(subjects.length) : undefined} style={{ marginTop: 24 }} />
        {index == null ? (
          Array.from({ length: 5 }).map((_, i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 14, minHeight: 48, borderBottomWidth: 1, borderBottomColor: colors.border }}>
              <Skeleton width={20} height={20} radius={10} />
              <Skeleton width="45%" height={15} />
            </View>
          ))
        ) : failed && banks.length === 0 ? (
          <InlineError message={t('La liste des sujets n’a pas pu être chargée.', 'Lis sijè yo pa t ka chaje.')} onRetry={() => { setIndex(null); setAttempt((n) => n + 1); }} />
        ) : (
          banks.map((b, i) => {
            const on = subjects.includes(b.subject);
            const Glyph = subjectIcon(b.subject);
            const name = subjectDisplayName(b.subject);
            return (
              <ValueRow
                key={b.subject}
                iconNode={<AppIcon as={Glyph} color={on ? accentOf(b.subject) : colors.muted} size="md" />}
                title={name}
                subtitle={t(`${b.papers} sujets`, `${b.papers} sijè`)}
                value={<Icon as={Check} color={on ? colors.azure : 'transparent'} size="md" />}
                chevron={false}
                onPress={() => toggleSubject(b.subject)}
                accessibilityLabel={`${name}, ${t(`${b.papers} sujets`, `${b.papers} sijè`)}${on ? `, ${t('choisi', 'chwazi')}` : ''}`}
                last={i === banks.length - 1}
              />
            );
          })
        )}

        {/* Thèmes — the catalog's own topic tags for the chosen subjects. None
            picked = every paper of the subject. */}
        {chosenBanks.length > 0 ? (
          <>
            <SectionTitle title={t('Thèmes', 'Tèm')} meta={themes.length ? String(themes.length) : t('Tous', 'Tout')} />
            {chosenBanks.map((b) => {
              const open = !!expanded[b.subject];
              const list = open ? b.themes : b.themes.slice(0, THEMES_SHOWN);
              return (
                <View key={b.subject} style={{ marginTop: 8 }}>
                  {chosenBanks.length > 1 ? <Label style={{ marginTop: 6 }}>{subjectDisplayName(b.subject)}</Label> : null}
                  {list.map((th) => {
                    const on = themes.includes(th.theme);
                    return (
                      <Press
                        key={th.theme}
                        onPress={() => toggleTheme(th.theme)}
                        accessibilityRole="checkbox"
                        accessibilityState={{ checked: on }}
                        accessibilityLabel={`${th.theme}, ${t(`${th.papers} sujets`, `${th.papers} sijè`)}`}
                        style={({ pressed }) => ({ flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 48, borderBottomWidth: 1, borderBottomColor: colors.border, opacity: pressed ? 0.6 : 1 })}
                      >
                        <Text numberOfLines={2} style={{ flex: 1, fontFamily: on ? fonts.medium : fonts.regular, fontSize: 15, lineHeight: 20, color: colors.ink }}>{th.theme}</Text>
                        <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted, fontVariant: ['tabular-nums'] }}>{th.papers}</Text>
                        <Icon as={Check} color={on ? colors.azure : 'transparent'} size="md" />
                      </Press>
                    );
                  })}
                  {b.themes.length > THEMES_SHOWN ? (
                    <View style={{ alignSelf: 'flex-start', minHeight: 44, justifyContent: 'center' }}>
                      <TextLink
                        label={open ? t('Moins', 'Mwens') : t(`Tous les thèmes (${b.themes.length})`, `Tout tèm yo (${b.themes.length})`)}
                        onPress={() => setExpanded((e) => ({ ...e, [b.subject]: !open }))}
                      />
                    </View>
                  ) : null}
                </View>
              );
            })}
          </>
        ) : null}

        {/* Length and time — the screen's one tonal block, right above the action. */}
        <HeroBlock style={{ marginTop: 28 }}>
          <Label>{t('Questions', 'Kesyon')}</Label>
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 28, marginTop: 4 }}>
            {CUSTOM_COUNTS.map((n) => (
              <NumberOption key={n} label={String(n)} on={count === n} onPress={() => { tapLight(); setCount(n); }}
                accessibilityLabel={t(`${n} questions`, `${n} kesyon`)} />
            ))}
          </View>
          <Label style={{ marginTop: 16 }}>{t('Durée', 'Dire')}</Label>
          <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 24, marginTop: 4, flexWrap: 'wrap' }}>
            {CUSTOM_DURATIONS.map((m) => {
              const label = m == null ? t('Libre', 'Lib') : m >= 60 ? String(m / 60) : String(m);
              const unit = m == null ? undefined : m >= 60 ? ' h' : ' min';
              return (
                <NumberOption key={String(m)} label={label} unit={unit} on={duration === m} onPress={() => { tapLight(); setDuration(m); }}
                  accessibilityLabel={durationText(m, t)} />
              );
            })}
          </View>
        </HeroBlock>

        {empty ? (
          <Text accessibilityLiveRegion="polite" style={{ marginTop: 14, fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.danger }}>
            {t('Pas assez de questions pour ce choix. Ajoute une matière ou retire un thème.', 'Pa gen ase kesyon pou chwa sa a. Ajoute yon matyè oswa retire yon tèm.')}
          </Text>
        ) : null}
      </ScrollView>

      <ActionBar
        primary={{
          label: busy ? t('Préparation…', 'N ap prepare…') : t('Générer l’examen', 'Jenere egzamen an'),
          icon: Play,
          onPress: generate,
          disabled: subjects.length === 0,
          loading: busy,
        }}
      />
    </SafeAreaView>
  );
}
