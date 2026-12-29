/**
 * "Mesurer mon niveau": builds the 20-question diagnostic (hooks/
 * usePracticeSessions useDiagnostic) and replaces itself with the take flow,
 * immediate feedback, no timer. While building it shows ••• under a back
 * button; when no paper can be built it says so in one line.
 */
import React, { useEffect, useRef, useState } from 'react';
import { View, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import useStore from '../contexts/store';
import { useTheme, fonts } from '../theme/theme';
import { useDiagnostic } from '../hooks/usePracticeSessions';
import type { ExamsParamList } from '../navigation/ExamsNavigator';
import SubpageHeader from '../components/exams/SubpageHeader';
import { Skeleton, SkeletonGroup } from '../components/StateViews';

type Nav = NativeStackNavigationProp<ExamsParamList, 'Diagnostic'>;

export default function DiagnosticScreen() {
  const navigation = useNavigation<Nav>();
  const { colors } = useTheme();
  const isCreole = useStore((s: any) => s.language === 'ht');
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const diagnostic = useDiagnostic();
  const [failed, setFailed] = useState(false);
  const started = useRef(false);

  useEffect(() => {
    if (started.current) return;
    started.current = true;
    diagnostic.start((examId, level) => {
      navigation.replace('ExamTake', {
        level, examId, autostart: true, feedbackMode: 'immediate', paperName: t('Mesurer mon niveau', 'Mezire nivo mwen'),
      });
    }).then((ok) => { if (!ok) setFailed(true); }).catch(() => setFailed(true));
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  const goBack = () => (navigation.canGoBack() ? navigation.goBack() : navigation.navigate('ExamLanding'));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <SubpageHeader crumb={t('Examens', 'Egzamen')} onBack={goBack} title={t('Mesurer mon niveau', 'Mezire nivo mwen')} />
      <View style={{ flex: 1, alignItems: 'center', justifyContent: failed ? 'center' : 'flex-start', paddingHorizontal: failed ? 32 : 20, paddingTop: failed ? 0 : 24 }}>
        {failed ? (
          <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.muted, textAlign: 'center' }}>
            {t('Pas encore de questions pour ta classe.', 'Poko gen kesyon pou klas ou.')}
          </Text>
        ) : (
          // The paper being assembled: a skeleton shaped like the question to come.
          <SkeletonGroup style={{ alignSelf: 'stretch', gap: 12 }} label={t('Chargement', 'Chajman')}>
            <Skeleton width="40%" height={13} />
            <Skeleton width="100%" height={18} />
            <Skeleton width="80%" height={18} />
            {[0, 1, 2, 3].map((i) => <Skeleton key={i} width="100%" height={48} radius={10} style={{ marginTop: i ? 0 : 8 }} />)}
          </SkeletonGroup>
        )}
      </View>
    </SafeAreaView>
  );
}
