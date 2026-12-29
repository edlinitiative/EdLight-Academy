/**
 * Autres examens: every level's papers, behind Mon Bac's quiet link (Ted,
 * 2026-12-29: each student sees only their own exam on Examens). This is the
 * old landing's catalog half, moved as is: level tabs Bac / 9ᵉ AF /
 * Université, the filière and school filters, Matières → paper list, the
 * newest session, Quiz rapides, Hors ligne, and the builder. No readiness, no
 * plan, no bottom primary.
 */
import React from 'react';
import { View, Text, ScrollView, TouchableOpacity, StyleSheet } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { FilePlus2, ChevronDown } from 'lucide-react-native';
import useStore from '../contexts/store';
import { examLandingLevel, TRACKS as ALL_TRACKS, TRACK_LEVEL } from '../config/trackConfig';
import { useTheme, fonts } from '../theme/theme';
import { Tabs, Label, Press, IconButton, META_SEP, actionBarSpace } from '../components/bd';
import { SectionTitle, ValueRow } from '../components/exams/kit';
import SubpageHeader from '../components/exams/SubpageHeader';
import { IllustrationTile } from '../components/illustrations';
import { artFor } from '../components/illustrations/slots';
import { Skeleton, InlineError } from '../components/StateViews';
import { usePackSummary } from '../components/OfflinePacksEntry';
import { paperInTrack, trackPaperCounts } from '../utils/examTracks';
import { schoolOptions, paperInSchool, schoolStorageKey, ALL_SCHOOLS } from '../utils/examSchools';
import { useContentContainerStyle } from '../components/ui/ContentContainer';
import { tapLight } from '../utils/haptics';
import SubjectIcon from '../components/ui/SubjectIcon';
import { fetchCatalogIndex } from '../utils/examCatalog';
import { normalizeSubject, normalizeYear, subjectDisplayName, isListedExam } from '../utils/examUtils';
import { compareSubjects, trackCoefficients } from '../components/courses/subjectOrder';
import { durationLabel } from '../components/monbac/MockRow';
import { useProfileDetails } from '../hooks/useProfileDetails';
import { resolveMyExam } from '../utils/monBac';
import type { ExamsParamList } from '../navigation/ExamsNavigator';
import Icon from '../components/ui/Icon';

type Nav = NativeStackNavigationProp<ExamsParamList, 'OtherExams'>;

const TRACKS = ALL_TRACKS.filter((tr) => TRACK_LEVEL[tr.code] === 'baccalaureat');
const LEVELS = [
  { id: 'terminale', label: 'Bac', labelHt: 'Bak' },
  { id: '9e', label: '9ᵉ AF', labelHt: '9yèm AF' },
  { id: 'university', label: 'Université', labelHt: 'Inivèsite' },
] as const;
type LevelId = typeof LEVELS[number]['id'];

// Raw catalog level → this stack's route level (as ExamBrowserScreen's LEVEL_FILTER_MAP).
const LEVEL_FILTER_MAP: Record<string, string[]> = {
  terminale: ['baccalaureat', 'bac', 'terminale'],
  '9e': ['9eme', '9ème', '9e', 'neuvieme', 'neuvième'],
  university: ['universite', 'université', 'university'],
};
function levelOf(entry: any): LevelId | null {
  const lvl = String(entry?.level ?? entry?.niveau ?? '').toLowerCase();
  const match = Object.entries(LEVEL_FILTER_MAP).find(([, needles]) => needles.some((n) => lvl.includes(n)));
  return (match?.[0] as LevelId) ?? null;
}

type SubjectStat = { subject: string; count: number };
type RecentPaper = { examId: string; subject: string; year: number; session: string; minutes: number; questions: number };

export default function OtherExamsScreen() {
  const navigation = useNavigation<Nav>();
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const centerColumn = useContentContainerStyle('readable');
  const { language, track, grade } = useStore();
  const uid = useStore((s) => s.user?.uid ?? null);
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);
  // The way back is Mon Bac, named by its title ("Bac SMP").
  const { targetSchool } = useProfileDetails(uid);
  const backTitle = resolveMyExam({ grade, track, school: targetSchool }).title;

  const EXAM_LEVEL_TO_ID: Record<string, LevelId> = { baccalaureat: 'terminale', universite: 'university', '9eme_af': '9e' };
  const [level, setLevel] = React.useState<LevelId>(EXAM_LEVEL_TO_ID[examLandingLevel(grade) ?? ''] ?? 'terminale');

  const [catalog, setCatalog] = React.useState<any[] | null>(null);
  const [catalogFailed, setCatalogFailed] = React.useState(false);
  const [attempt, setAttempt] = React.useState(0);
  React.useEffect(() => {
    let active = true;
    setCatalogFailed(false);
    fetchCatalogIndex()
      .then((c) => { if (active) setCatalog(Array.isArray(c) ? c : []); })
      .catch(() => { if (active) { setCatalog([]); setCatalogFailed(true); } });
    return () => { active = false; };
  }, [attempt]);

  // Filière: a view filter here only; the student's own série is set in Profil / Mon Bac.
  const savedTrack = track && TRACKS.some((tr) => tr.code === track) ? track : null;
  const [trackView, setTrackView] = React.useState<string>(() => savedTrack ?? 'all');
  const [trackOpen, setTrackOpen] = React.useState(false);
  const trackCounts = React.useMemo(
    () => trackPaperCounts((catalog ?? []).filter((e) => isListedExam(e) && levelOf(e) === 'terminale')),
    [catalog],
  );
  const shownTracks = catalog == null ? TRACKS : TRACKS.filter((tr) => (trackCounts[tr.code] ?? 0) > 0);
  const trackLabel = trackView === 'all' ? t('Toutes', 'Tout') : (TRACKS.find((tr) => tr.code === trackView)?.shortLabel ?? trackView);

  const schoolChoices = React.useMemo(
    () => schoolOptions((catalog ?? []).filter((e) => isListedExam(e) && levelOf(e) === 'university')),
    [catalog],
  );
  const [schoolView, setSchoolView] = React.useState<string>(ALL_SCHOOLS);
  React.useEffect(() => {
    let alive = true;
    AsyncStorage.getItem(schoolStorageKey(uid)).then((v) => { if (alive && v) setSchoolView(v); }).catch(() => {});
    return () => { alive = false; };
  }, [uid]);
  const activeSchool = schoolView !== ALL_SCHOOLS && catalog && !schoolChoices.options.some((o) => o.key === schoolView) ? ALL_SCHOOLS : schoolView;

  const { subjects, recent, latestYear } = React.useMemo(() => {
    const bySubject = new Map<string, SubjectStat>();
    const newest = new Map<string, RecentPaper>();
    for (const e of catalog ?? []) {
      if (!isListedExam(e) || levelOf(e) !== level) continue;
      if (level === 'terminale' && !paperInTrack(e, trackView)) continue;
      if (level === 'university' && !paperInSchool(e, activeSchool, schoolChoices.others)) continue;
      const subject = normalizeSubject(e?.subject ?? '');
      if (!subject || subject === 'Autre') continue;
      const { year, session } = normalizeYear(e?.year);
      const cur = bySubject.get(subject) ?? { subject, count: 0 };
      cur.count += 1;
      bySubject.set(subject, cur);
      const examId = String(e?.exam_id ?? e?.id ?? '');
      const prev = newest.get(subject);
      if (examId && year && (!prev || year > prev.year)) {
        newest.set(subject, { examId, subject, year, session, minutes: Number(e?.duration_minutes) || 0, questions: Number(e?._questionCount) || 0 });
      }
    }
    const co = level === 'terminale' && trackView !== 'all' ? trackCoefficients(trackView) : {};
    const list = Array.from(bySubject.values()).sort((a, b) => compareSubjects(a.subject, b.subject, co, subjectDisplayName));
    const papers = Array.from(newest.values()).sort((a, b) => b.year - a.year || a.subject.localeCompare(b.subject, 'fr'));
    const latestYear = papers.reduce((m, p) => Math.max(m, p.year), 0);
    return { subjects: list, recent: papers.filter((p) => p.year === latestYear).slice(0, 8), latestYear };
  }, [catalog, level, trackView, activeSchool, schoolChoices]);

  const filterParam = level === 'terminale' && trackView !== 'all'
    ? { track: trackView }
    : level === 'university' && activeSchool !== ALL_SCHOOLS ? { school: activeSchool } : {};
  const openSubject = (subject: string) => { tapLight(); navigation.navigate('ExamBrowser', { level, subject, explicit: true, ...filterParam }); };
  const openAll = () => { tapLight(); navigation.navigate('ExamBrowser', { level, explicit: true, ...filterParam }); };
  const packs = usePackSummary('exam');

  const optionText = (on: boolean) => ({ fontFamily: on ? fonts.medium : fonts.regular, fontSize: 15, lineHeight: 19, color: on ? colors.azure : colors.muted });

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView alwaysBounceVertical={false} contentContainerStyle={[{ paddingHorizontal: 20, paddingBottom: actionBarSpace(insets.bottom) }, centerColumn]} showsVerticalScrollIndicator={false}>
        <SubpageHeader
          inset={false}
          crumb={t(backTitle.fr, backTitle.ht)}
          onBack={() => { tapLight(); navigation.goBack(); }}
          title={t('Autres examens', 'Lòt egzamen')}
          right={(
            <IconButton icon={FilePlus2} color={colors.ink} accessibilityLabel={t('Créer un examen', 'Kreye yon egzamen')}
              onPress={() => { tapLight(); navigation.navigate('ExamBuilder', { level, ...filterParam }); }} />
          )}
        />

        <View style={{ marginTop: 12, flexDirection: 'row', alignItems: 'center', borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }}>
          <View accessibilityRole="tablist" style={{ flex: 1, minWidth: 0 }}>
            <Tabs<LevelId>
              items={LEVELS.map((l) => ({ key: l.id, label: t(l.label, l.labelHt) }))}
              value={level}
              onChange={(k) => { tapLight(); setLevel(k); setTrackOpen(false); }}
              size={15}
            />
          </View>
          {level === 'terminale' && shownTracks.length > 0 ? (
            <Press
              onPress={() => { tapLight(); setTrackOpen((o) => !o); }}
              accessibilityRole="button"
              accessibilityState={{ expanded: trackOpen }}
              accessibilityLabel={t(`Filière : ${trackLabel}. Changer`, `Filyè : ${trackLabel}. Chanje`)}
              hitSlop={{ top: 4, bottom: 4, left: 8 }}
              style={({ pressed }) => ({ minHeight: 44, paddingLeft: 12, flexDirection: 'row', alignItems: 'center', gap: 4, opacity: pressed ? 0.55 : 1 })}
            >
              <Text numberOfLines={1} style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 19, color: colors.azure }}>{trackLabel}</Text>
              <Icon as={ChevronDown} color={colors.azure} size="sm" style={trackOpen ? { transform: [{ rotate: '180deg' }] } : undefined} />
            </Press>
          ) : null}
        </View>

        {level === 'terminale' && trackOpen ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }} contentContainerStyle={{ gap: 20 }}>
            {[{ code: 'all', shortLabel: t('Toutes', 'Tout') }, ...shownTracks].map((tr) => {
              const on = trackView === tr.code;
              return (
                <TouchableOpacity key={tr.code} onPress={() => { tapLight(); setTrackView(tr.code); setTrackOpen(false); }}
                  accessibilityRole="radio" accessibilityState={{ checked: on }} accessibilityLabel={tr.shortLabel}
                  hitSlop={{ left: 8, right: 8 }} style={{ minHeight: 44, justifyContent: 'center' }}>
                  <Text style={optionText(on)}>{tr.shortLabel}</Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        ) : null}

        {level === 'university' && schoolChoices.options.length > 1 ? (
          <ScrollView horizontal showsHorizontalScrollIndicator={false} style={{ marginTop: 6 }} contentContainerStyle={{ gap: 20 }}>
            {[{ key: ALL_SCHOOLS, short: t('Toutes les écoles', 'Tout lekòl'), long: '', count: 0 }, ...schoolChoices.options].map((o) => {
              const on = activeSchool === o.key;
              return (
                <TouchableOpacity key={o.key} onPress={() => { tapLight(); setSchoolView(o.key); }}
                  accessibilityRole="radio" accessibilityState={{ checked: on }}
                  accessibilityLabel={o.count ? `${o.long || o.short}, ${t(`${o.count} sujets`, `${o.count} sijè`)}` : o.short}
                  hitSlop={{ left: 8, right: 8 }} style={{ minHeight: 44, justifyContent: 'center' }}>
                  <Text style={optionText(on)}>
                    {o.short}
                    {o.count ? <Text style={{ fontSize: 13, color: colors.faint }}>{`  ${o.count}`}</Text> : null}
                  </Text>
                </TouchableOpacity>
              );
            })}
          </ScrollView>
        ) : null}

        <SectionTitle title={t('Matières', 'Matyè')} style={{ marginTop: 24 }} meta={subjects.length ? String(subjects.length) : undefined} />
        {catalog == null ? (
          Array.from({ length: 5 }).map((_, i) => (
            <View key={i} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 10, minHeight: 52 }}>
              <Skeleton width={20} height={20} radius={10} />
              <View style={{ flex: 1, gap: 6 }}><Skeleton width="50%" height={15} /><Skeleton width="30%" height={13} /></View>
            </View>
          ))
        ) : catalogFailed && subjects.length === 0 ? (
          <InlineError
            message={t('La liste des sujets n’a pas pu être chargée.', 'Lis sijè yo pa t ka chaje.')}
            onRetry={() => { setCatalog(null); setAttempt((n) => n + 1); }}
          />
        ) : subjects.length === 0 ? (
          <Label size={15}>{t('Aucun sujet pour ce niveau.', 'Pa gen sijè pou nivo sa a.')}</Label>
        ) : (
          subjects.map((s) => {
            const name = subjectDisplayName(s.subject);
            const count = t(`${s.count} sujet${s.count === 1 ? '' : 's'}`, `${s.count} sijè`);
            return (
              <ValueRow key={s.subject} iconNode={<SubjectIcon subject={s.subject} />} title={name} subtitle={count}
                onPress={() => openSubject(s.subject)} accessibilityLabel={`${name}, ${count}`} last
                style={{ paddingVertical: 10, minHeight: 52 }} />
            );
          })
        )}

        {recent.length > 0 ? (
          <>
            <SectionTitle title={t(`Session ${latestYear}`, `Sesyon ${latestYear}`)} action={t('Tous les sujets', 'Tout sijè yo')} onAction={openAll} />
            {recent.map((p) => {
              const name = subjectDisplayName(p.subject);
              const meta = [
                p.session && p.session !== String(p.year) ? p.session : '',
                durationLabel(p.minutes),
                p.questions ? t(`${p.questions} questions`, `${p.questions} kesyon`) : '',
              ].filter(Boolean).join(META_SEP);
              return (
                <ValueRow key={p.examId} iconNode={<SubjectIcon subject={p.subject} />} title={name} subtitle={meta || undefined}
                  onPress={() => { tapLight(); navigation.navigate('ExamOverview', { level, examId: p.examId }); }}
                  accessibilityLabel={`${name} ${p.year}${meta ? `, ${meta}` : ''}`} last
                  style={{ paddingVertical: 10, minHeight: 52 }} />
              );
            })}
          </>
        ) : null}

        <View style={{ marginTop: 28 }}>
          <ValueRow iconNode={<IllustrationTile name={artFor('examens.quizRapides')} size={40} />} title={t('Quiz rapides', 'Quiz rapid')} onPress={() => { tapLight(); navigation.navigate('Quizzes', undefined); }}
            accessibilityLabel={t('Quiz rapides', 'Quiz rapid')} last style={{ paddingVertical: 10, minHeight: 52 }} />
          <ValueRow
            iconNode={<IllustrationTile name={artFor('examens.horsLigne')} size={40} />}
            title={t('Hors ligne', 'San entènèt')}
            subtitle={packs.subtitle || undefined}
            onPress={() => navigation.navigate('OfflinePacks', {
              kind: 'exam',
              level: ({ terminale: 'baccalaureat', university: 'universite', '9e': '9eme_af' } as Record<string, string>)[level] ?? 'baccalaureat',
            })}
            accessibilityLabel={[t('Hors ligne', 'San entènèt'), packs.subtitle, packs.waiting].filter(Boolean).join('. ')}
            last
            style={{ paddingVertical: 10, minHeight: 52 }}
          />
        </View>
      </ScrollView>
    </SafeAreaView>
  );
}
