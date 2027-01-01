import React, { useCallback, useEffect, useState } from 'react';
import { Linking, ScrollView, Share, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Gift, Trophy, UserPlus } from 'lucide-react-native';
import useStore from '../contexts/store';
import Icon from '../components/ui/Icon';
import { useTheme, fonts } from '../theme/theme';
import Button from '../components/ui/Button';
import SubpageHeader from '../components/ui/SubpageHeader';
import SectionTitle from '../components/ui/SectionTitle';
import { ambassadorRequest } from '../services/ambassadorService';
import { logInviteSent } from '../services/referralService';
import { AMBASSADOR_APPLY_URL, AMBASSADOR_PITCH, AMBASSADOR_RULES, AmbassadorError, ambassadorErrorMessage, type AmbassadorDashboard } from '../../../shared/ambassadors';

/**
 * School ambassador dashboard. Every figure is computed by the server (shared/ambassadors.ts).
 * A student who is not an ambassador (signed out, or the server answers `forbidden`)
 * gets the pitch and a button to apply on EdLight Apply (AMBASSADOR_APPLY_URL).
 */
export default function AmbassadorScreen({ navigation }: { navigation: any }) {
  const user = useStore((s) => s.user), language = useStore((s) => s.language);
  const { colors, cardSurface } = useTheme();
  const isCreole = language === 'ht', t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const uid = user?.uid;
  const [data, setData] = useState<AmbassadorDashboard | null>(null);
  const [error, setError] = useState<unknown>(null);
  const [loading, setLoading] = useState(false);

  const load = useCallback(async () => {
    if (!uid) return;
    setLoading(true); setError(null);
    try { setData(await ambassadorRequest<AmbassadorDashboard>('dashboard')); } catch (e) { setError(e); } finally { setLoading(false); }
  }, [uid]);
  useEffect(() => { setData(null); void load(); }, [load]);

  const card = { ...cardSurface, padding: 16, gap: 12 };
  const text = { color: colors.ink, fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 };
  const muted = { ...text, color: colors.muted, fontSize: 13, lineHeight: 18 };
  const invite = async () => {
    if (!data?.link) return;
    const message = isCreole
      ? `Ede ${data.school} monte nan klasman lekòl yo sou EdLight Academy ak kòd mwen ${data.code} : ${data.link}`
      : `Aide ${data.school} à monter au classement des écoles sur EdLight Academy avec mon code ${data.code} : ${data.link}`;
    try { await Share.share({ message }); logInviteSent('other'); } catch { /* dismissed */ }
  };
  const Figures = ({ s }: { s: AmbassadorDashboard['total'] }) => (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 16 }}>
      {[[t('Recrues', 'Rekri'), s.recruits], [t('Recrues actives', 'Rekri aktif'), s.retained], [t('En cours', 'An kou'), s.pending]].map(([label, value]) => (
        <View key={String(label)} style={{ minWidth: 90 }} accessible accessibilityLabel={`${label} : ${value}`}>
          <Text style={muted}>{label}</Text>
          <Text style={{ ...text, fontFamily: fonts.heading, fontSize: 22, fontVariant: ['tabular-nums'] }}>{value}</Text>
        </View>
      ))}
    </View>
  );
  const standing = (label: string, s: AmbassadorDashboard['schoolProgress']['week']) => (
    <Text style={text}>{label} : {s ? t(`${s.rank}e sur ${s.of} / ${s.totalXp} XP / ${s.members} élèves`, `${s.rank}yèm sou ${s.of} / ${s.totalXp} XP / ${s.members} elèv`) : t('pas encore au classement', 'poko nan klasman an')}</Text>
  );

  const pick = (pair: readonly [string, string]) => (isCreole ? pair[1] : pair[0]);
  if (!uid || (error instanceof AmbassadorError && error.code === 'forbidden')) {
    // Sweep 12-29: the pushed-screen header (back arrow + compact title 22).
    // TF 2026-12-31 « polish »: what you do, then the conditions, then one button
    // at the bottom. Short phone copy of AMBASSADOR_PITCH (the web keeps its own).
    const does = [
      { icon: UserPlus, text: t('Invite tes camarades avec ton code', 'Envite kanmarad ou yo ak kòd ou') },
      { icon: Trophy, text: t('Fais monter ton école au classement', 'Fè lekòl ou monte nan klasman an') },
      { icon: Gift, text: t('Reçois une récompense EdLight pour les élèves qui continuent d’étudier', 'Resevwa yon rekonpans EdLight pou elèv ki kontinye etidye') },
    ];
    const rules = [
      t(`${AMBASSADOR_RULES.maxPerSchool} ambassadeurs au plus par école`, `${AMBASSADOR_RULES.maxPerSchool} anbasadè maksimòm pou chak lekòl`),
      t('Même e-mail vérifié que ton compte', 'Menm imèl verifye ak kont ou'),
      t('Moins de 18 ans : accord d’un parent ou tuteur', 'Mwens pase 18 an : dakò yon paran oswa responsab'),
    ];
    return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top', 'bottom']}>
      <SubpageHeader title={pick(AMBASSADOR_PITCH.title)} onBack={() => navigation.goBack()} />
      <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, paddingBottom: 24 }}>
        <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.35, color: colors.ink }}>
          {t('Représente ton école', 'Reprezante lekòl ou')}
        </Text>
        <View style={{ ...cardSurface, paddingHorizontal: 16, paddingVertical: 6, marginTop: 16 }}>
          {does.map((d) => (
            <View key={d.text} style={{ flexDirection: 'row', alignItems: 'center', gap: 14, paddingVertical: 12 }}>
              <Icon as={d.icon} size="md" color={colors.azure} />
              <Text style={{ ...text, flex: 1 }}>{d.text}</Text>
            </View>
          ))}
        </View>
        <View style={{ marginTop: 24, gap: 8 }}>
          {rules.map((r) => <Text key={r} style={muted}>{r}</Text>)}
        </View>
      </ScrollView>
      <View style={{ paddingHorizontal: 20, paddingVertical: 12 }}>
        <Button size="lg" fullWidth label={t('Postuler sur EdLight Apply', 'Aplike sou EdLight Apply')} accessibilityLabel={pick(AMBASSADOR_PITCH.cta)} onPress={() => { Linking.openURL(AMBASSADOR_APPLY_URL).catch(() => undefined); }} />
      </View>
    </SafeAreaView>;
  }

  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
    <SubpageHeader title={data?.school || t('Ambassadeur', 'Anbasadè')} onBack={() => navigation.goBack()} />
    <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 8, gap: 16, paddingBottom: 60 }}>
    {loading && <Text accessibilityLiveRegion="polite" style={text}>{t('Chargement…', 'Ap chaje…')}</Text>}
    {error != null && <View style={card}><Text accessibilityRole="alert" style={{ ...text, color: colors.dangerInk }}>{ambassadorErrorMessage(error, language)}</Text><Button label={t('Réessayer', 'Eseye ankò')} variant="secondary" disabled={loading} onPress={() => load()} /></View>}
    {data && <>
      <View style={card}>
        <SectionTitle title={t('Mon invitation', 'Envitasyon mwen')} style={{ marginTop: 0, marginBottom: 0 }} />
        {data.code ? <>
          <Text style={text}>{t('Ton code', 'Kòd ou')} : <Text style={{ fontFamily: fonts.heading, letterSpacing: 2 }}>{data.code}</Text></Text>
          <Button label={t('Inviter mon école', 'Envite lekòl mwen')} onPress={invite} />
        </> : <Text style={text}>{t('Code indisponible pour le moment. Réessaie plus tard.', 'Kòd la pa disponib kounye a. Eseye pita.')}</Text>}
      </View>
      <View style={card}>
        <SectionTitle title={t('Ce mois-ci', 'Mwa sa a')} note={data.period} style={{ marginTop: 0, marginBottom: 0 }} />
        <Figures s={data.thisPeriod} />
        <Text style={{ ...text, fontFamily: fonts.medium }}>{t('Depuis le début', 'Depi nan kòmansman')}</Text>
        <Figures s={data.total} />
        <Text style={muted}>{t(
          `Une recrue active est un nouveau compte inscrit avec ton code qui a étudié au moins ${AMBASSADOR_RULES.retainedMinDays} jours différents pendant ses ${AMBASSADOR_RULES.retentionWindowDays} premiers jours. Les chiffres sont calculés par EdLight.`,
          `Yon rekri aktif se yon nouvo kont ki enskri ak kòd ou epi ki etidye omwen ${AMBASSADOR_RULES.retainedMinDays} jou diferan pandan ${AMBASSADOR_RULES.retentionWindowDays} premye jou li yo. EdLight kalkile chif yo.`)}</Text>
        <Text style={muted}>{t('Les récompenses sont décidées et remises par l’équipe EdLight, en dehors de l’application.', 'Ekip EdLight deside epi remèt rekonpans yo, andeyò aplikasyon an.')}</Text>
      </View>
      <View style={card}>
        <SectionTitle title={t('Mon école au classement', 'Lekòl mwen nan klasman an')} style={{ marginTop: 0, marginBottom: 0 }} />
        {standing(t('Cette semaine', 'Semèn sa a'), data.schoolProgress.week)}
        {standing(t('Depuis le début', 'Depi nan kòmansman'), data.schoolProgress.allTime)}
      </View>
      <Button label={t('Actualiser', 'Rafrechi')} variant="ghost" disabled={loading} onPress={() => load()} />
    </>}
  </ScrollView></SafeAreaView>;
}
