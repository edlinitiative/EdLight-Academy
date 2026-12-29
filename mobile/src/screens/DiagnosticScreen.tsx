/**
 * "Mesurer mon niveau": builds the 20-question diagnostic (hooks/
 * usePracticeSessions useDiagnostic) and replaces itself with the take flow,
 * immediate feedback, no timer. While building it shows ••• under a back
 * button; when no paper can be built it says so in one line.
 */
import React, { useEffect, useRef, useState } from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation } from '@react-navigation/native';
import { NativeStackNavigationProp } from '@react-navigation/native-stack';
import { ChevronLeft } from 'lucide-react-native';
import useStore from '../contexts/store';
import { useTheme, fonts } from '../theme/theme';
import { useDiagnostic } from '../hooks/usePracticeSessions';
import type { ExamsParamList } from '../navigation/ExamsNavigator';
import Icon from '../components/ui/Icon';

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
      <View style={{ flexDirection: 'row', alignItems: 'center', paddingLeft: 6, paddingVertical: 6 }}>
        <TouchableOpacity onPress={goBack} style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }} hitSlop={{ top: 8, bottom: 8, left: 8, right: 8 }} accessibilityRole="button" accessibilityLabel={t('Retour', 'Retounen')}>
          <Icon as={ChevronLeft} color={colors.azure} size="lg" />
        </TouchableOpacity>
        <Text style={{ fontFamily: fonts.heading, fontSize: 17, color: colors.ink }} numberOfLines={1}>{t('Mesurer mon niveau', 'Mezire nivo mwen')}</Text>
      </View>
      <View style={{ flex: 1, alignItems: 'center', justifyContent: 'center', paddingHorizontal: 32 }}>
        {failed ? (
          <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.muted, textAlign: 'center' }}>
            {t('Pas encore de questions pour ta classe.', 'Poko gen kesyon pou klas ou.')}
          </Text>
        ) : (
          <Text accessibilityLabel={t('Chargement', 'Chajman')} style={{ fontFamily: fonts.heading, fontSize: 22, letterSpacing: 4, color: colors.muted }}>•••</Text>
        )}
      </View>
    </SafeAreaView>
  );
}
