/**
 * Mon école (Ted, 2026-12-28): the school's week on one quiet page.
 *
 * Locked until the school has SCHOOL_PAGE_MIN_ACTIVE active students this
 * week (config/schoolPage): then only the count, what is missing and the
 * invite. Open: the school, three one-line stats, the shared goal (the one
 * tonal block), "À l’honneur" (aliases only), the school race, and the invite
 * at the bottom. Data: hooks/useSchoolPage → utils/schoolPage.
 */
import React from 'react';
import { View, Text, ScrollView, Share } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Trophy, Users, Zap, Flag, ListOrdered, UserPlus } from 'lucide-react-native';
import useStore from '../contexts/store';
import { useTheme, fonts, CORNER } from '../theme/theme';
import { BackLink, ActionBar, actionBarSpace, HeroBlock, Meter, StatNumber, Label, ValueRow } from '../components/bd';
import Avatar from '../components/ui/Avatar';
import { tapLight } from '../utils/haptics';
import { logInviteSent } from '../services/referralService';
import { useSchoolPage } from '../hooks/useSchoolPage';
import { SCHOOL_INVITE_URL } from '../config/schoolPage';
import type { Honour } from '../utils/schoolPage';

const GUTTER = 20;
const nf = (n: number) => Math.round(n).toLocaleString('fr-FR').replace(/ | /g, ' ');

export default function MySchoolScreen({ navigation, route }: { navigation: any; route: any }) {
  const language = useStore((s: any) => s.language);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const { page, isLoading } = useSchoolPage({ preview: route?.params?.preview, school: route?.params?.school });

  const back = () => { tapLight(); navigation.goBack(); };
  const schoolName = page.state === 'none' ? '' : page.name;
  const invite = async () => {
    tapLight();
    const message = schoolName
      ? t(`Rejoins ${schoolName} sur EdLight Academy : ${SCHOOL_INVITE_URL}`, `Vin rejwenn ${schoolName} sou EdLight Academy : ${SCHOOL_INVITE_URL}`)
      : t(`Viens apprendre avec moi sur EdLight Academy : ${SCHOOL_INVITE_URL}`, `Vin aprann avè m sou EdLight Academy : ${SCHOOL_INVITE_URL}`);
    try { await Share.share({ message }); logInviteSent('other'); } catch { /* dismissed */ }
  };

  const header = page.state === 'none' ? null : (
    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 14, marginTop: 8 }}>
      <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants"
        style={{ width: 56, height: 56, borderRadius: CORNER, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center' }}>
        <Text numberOfLines={1} adjustsFontSizeToFit style={{ fontFamily: fonts.numeral, fontSize: page.monogram.length > 3 ? 15 : 20, letterSpacing: 0.2, color: colors.azure, paddingHorizontal: 4 }}>{page.monogram}</Text>
      </View>
      <View style={{ flex: 1, minWidth: 0 }}>
        <Text accessibilityRole="header" numberOfLines={3} style={{ fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.4, color: colors.ink }}>{page.name}</Text>
        {page.city ? <Label size={15} style={{ marginTop: 2 }}>{page.city}</Label> : null}
      </View>
    </View>
  );

  const statLine = (Icon: typeof Trophy, value: string, rest: string, key: string) => (
    <View key={key} accessible accessibilityLabel={`${value} ${rest}`} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 32 }}>
      <Icon color={colors.azure} size={18} strokeWidth={1.75} />
      <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted }}>
        <Text style={{ fontFamily: fonts.heading, fontSize: 17, color: colors.ink, fontVariant: ['tabular-nums'] }}>{value}</Text>
        {` ${rest}`}
      </Text>
    </View>
  );

  const honourLabel = (h: Honour) => h.kind === 'champion' ? t('Champion de la semaine', 'Chanpyon semèn nan')
    : h.kind === 'progress' ? t('Plus grande progression', 'Pi gwo pwogrè')
      : t('Le plus régulier', 'Pi regilye a');
  const honourValue = (h: Honour) => h.kind === 'champion' ? `${nf(h.value)} XP`
    : h.kind === 'progress' ? `+${nf(h.value)} XP`
      : t(`${h.value} j`, `${h.value} j`);

  let body: React.ReactNode = null;
  if (page.state === 'none') {
    body = <Label size={15} style={{ marginTop: 16 }}>{t('Aucune école sur ton profil.', 'Pa gen lekòl sou pwofil ou.')}</Label>;
  } else if (isLoading) {
    body = <Label size={15} style={{ marginTop: 28 }}>{'•••'}</Label>;
  } else if (page.state === 'locked') {
    body = (
      <View style={{ marginTop: 32 }} accessible
        accessibilityLabel={t(`${page.active} ${page.active === 1 ? 'élève actif' : 'élèves actifs'} cette semaine. Encore ${page.need} pour débloquer la page de l’école.`, `${page.active} elèv aktif semèn sa a. Ankò ${page.need} pou debloke paj lekòl la.`)}>
        <View style={{ flexDirection: 'row', alignItems: 'baseline', gap: 8 }}>
          <StatNumber value={page.active} size={28} />
          <Label size={15}>{page.active === 1 ? t('élève actif cette semaine', 'elèv aktif semèn sa a') : t('élèves actifs cette semaine', 'elèv aktif semèn sa a')}</Label>
        </View>
        <Meter value={(page.active / page.min) * 100} height={6} onSurface={false} style={{ marginTop: 12 }} />
        <Label size={15} style={{ marginTop: 10 }}>
          {page.need === 1
            ? t("Encore 1 pour débloquer la page de l’école", 'Ankò 1 pou debloke paj lekòl la')
            : t(`Encore ${page.need} pour débloquer la page de l’école`, `Ankò ${page.need} pou debloke paj lekòl la`)}
        </Label>
      </View>
    );
  } else {
    const rankText = page.rank ? t(`${page.rank}e`, `${page.rank}${page.rank === 1 ? 'ye' : 'yèm'}`) : null;
    body = (
      <>
        <View style={{ marginTop: 24, gap: 4 }}>
          {rankText ? statLine(Trophy, rankText, t(`sur ${page.of} écoles cette semaine`, `sou ${page.of} lekòl semèn sa a`), 'rank') : null}
          {statLine(Users, String(page.active), t('élèves actifs cette semaine', 'elèv aktif semèn sa a'), 'active')}
          {statLine(Zap, nf(page.weekXp), t('XP gagnés cette semaine', 'XP genyen semèn sa a'), 'xp')}
        </View>

        <HeroBlock style={{ marginTop: 24 }}
          accessibilityLabel={t(`${nf(page.goal.target)} XP ensemble : ${nf(page.goal.done)} sur ${nf(page.goal.target)}`, `${nf(page.goal.target)} XP ansanm : ${nf(page.goal.done)} sou ${nf(page.goal.target)}`)}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Flag color={colors.azure} size={18} strokeWidth={1.75} />
            <Text numberOfLines={1} style={{ flex: 1, fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, letterSpacing: -0.2, color: colors.ink }}>
              {t(`${nf(page.goal.target)} XP ensemble`, `${nf(page.goal.target)} XP ansanm`)}
            </Text>
            <Text style={{ fontFamily: fonts.regular, fontSize: 15, color: colors.muted, fontVariant: ['tabular-nums'] }}>
              <Text style={{ fontFamily: fonts.heading, color: colors.ink }}>{nf(page.goal.done)}</Text>{` / ${nf(page.goal.target)}`}
            </Text>
          </View>
          <Meter value={(page.goal.done / page.goal.target) * 100} height={8} style={{ marginTop: 14 }} />
        </HeroBlock>

        {page.honours.length ? (
          <>
            <Text accessibilityRole="header" style={{ marginTop: 32, marginBottom: 4, fontFamily: fonts.heading, fontSize: 20, lineHeight: 26, letterSpacing: -0.4, color: colors.ink }}>
              {t("À l’honneur", 'Nan lonè')}
            </Text>
            {page.honours.map((h) => (
              <ValueRow key={h.kind} last
                iconNode={<Avatar seed={h.uid} name={h.alias} config={h.avatar} size={36} />}
                title={h.alias}
                subtitle={honourLabel(h)}
                value={honourValue(h)}
                valueTone={h.kind === 'progress' ? 'accent' : 'ink'}
                style={{ paddingVertical: 8, minHeight: 52 }}
                accessibilityLabel={`${honourLabel(h)}, ${h.alias}, ${honourValue(h)}`}
              />
            ))}
          </>
        ) : null}

        <ValueRow icon={ListOrdered} last title={t('Classement des écoles', 'Klasman lekòl yo')}
          onPress={() => { tapLight(); navigation.navigate('Leaderboard'); }}
          style={{ marginTop: 20, paddingVertical: 10 }}
          accessibilityLabel={t('Classement des écoles', 'Klasman lekòl yo')} />
      </>
    );
  }

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView contentContainerStyle={{ paddingHorizontal: GUTTER, paddingBottom: actionBarSpace(insets.bottom, false) }}>
        <BackLink label={t('Accueil', 'Akèy')} onPress={back} />
        {header}
        {body}
      </ScrollView>
      {page.state !== 'none' ? (
        <ActionBar tabBar={false} primary={{ label: t('Inviter mes camarades', 'Envite kamarad mwen'), icon: UserPlus, onPress: invite }} />
      ) : null}
    </SafeAreaView>
  );
}
