import React from 'react';
import { Linking, Text, View } from 'react-native';
import { useNavigation, useRoute } from '@react-navigation/native';
import * as WebBrowser from 'expo-web-browser';
import { ExternalLink, MonitorPlay, Trophy } from 'lucide-react-native';
import { BackLink, PageTitle } from '../../components/bd';
import useStore from '../../contexts/store';
import { ArenaScreen, ArenaButton } from '../../components/arena/ArenaKit';
import ArenaArcade from '../../components/arena/ArenaArcade';
import { ARENA_DEMO_URL } from '../../navigation/arenaLinks';
import { arenaBoard as C, arenaType } from '../../theme/arenaTheme';
import { TEAM_SIZE } from '../../../../shared/leaderboardAgg';
import type { TriviaIntent } from '../../utils/triviaIntent';
import Icon from '../../components/ui/Icon';

/**
 * The Arena hub as a root route — where /arena deep links, "Retour à l'Arène"
 * actions and every unsupported Arena destination land (see
 * navigation/arenaLinks.ts). Same content as the Jeux tab's Arène segment:
 * one component (ArenaArcade), two hosts, so they can never disagree.
 *
 * A back link and the title, then the arcade (ranking strip, lobby, rows).
 */
export default function ArenaHubScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const section = route?.params?.section;
  const isCreole = useStore((s) => s.language) === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  const toJeux = () => navigation.navigate('Main', { screen: 'Trivia' });
  // The intent rides along as a tab param: "Défier un ami" opens the duel
  // path directly, not the generic practice picker (M1).
  const toTrivia = (intent: TriviaIntent) =>
    navigation.navigate('Main', { screen: 'Trivia', params: { intent, nonce: Date.now() } });
  // The demo is a web simulation with fictional schools (M7). The app opens
  // it as itself — in an in-app browser — and never as a real event.
  const openDemo = () => {
    WebBrowser.openBrowserAsync(ARENA_DEMO_URL).catch(() => Linking.openURL(ARENA_DEMO_URL).catch(() => undefined));
  };
  const back = () => (navigation.canGoBack() ? navigation.goBack() : toJeux());

  return (
    <ArenaScreen world={false}>
      {/* One back (bd BackLink), then the pushed-screen title (PageTitle). */}
      <View style={{ paddingHorizontal: 16, paddingTop: 4, paddingBottom: 12, gap: 4 }}>
        <BackLink label={t('Retour', 'Retounen')} onPress={back} />
        <PageTitle>{t('Arène', 'Arèn')}</PageTitle>
      </View>
      {/* The arcade owns the scroll view and pins its primary at the
          bottom (round 6); the demo / championship note rides as its header. */}
      <ArenaArcade
        onPractice={() => toTrivia('practice')}
        onDuel={() => toTrivia('challenge')}
        onMiniGames={toJeux}
        tabBar={false}
        header={
          <>
            {section === 'demo' || section === 'championnat' ? (
              <View accessible={false} style={{ margin: 16, marginBottom: 0, padding: 16, gap: 10, backgroundColor: C.surface }}>
                {section === 'demo' ? (
                  <>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Icon as={MonitorPlay} color={C.signal} size="md" />
                      <Text style={[arenaType.name, { color: C.ink, flex: 1 }]}>{t('La démo du championnat', 'Demo chanpyona a')}</Text>
                    </View>
                    <Text style={[arenaType.body, { color: C.muted }]}>
                      {t(
                        'C’est une simulation sur le web, avec des écoles fictives. Elle ne montre pas un vrai championnat.',
                        'Se yon similasyon sou entènèt, ak lekòl ki pa egziste. Li pa montre yon vre chanpyona.',
                      )}
                    </Text>
                  </>
                ) : (
                  <>
                    <View style={{ flexDirection: 'row', alignItems: 'center', gap: 10 }}>
                      <Icon as={Trophy} color={C.coral} size="md" />
                      <Text accessibilityRole="header" style={[arenaType.name, { color: C.ink, flex: 1 }]}>{t('Le championnat inter-écoles', 'Chanpyona ant lekòl yo')}</Text>
                    </View>
                    <Text style={[arenaType.body, { color: C.inkSoft }]}>
                      {t(
                        'Une soirée par mois, toutes les écoles en direct, ici dans l’application. Les mêmes questions pour tout le monde, au même moment.',
                        'Yon swa chak mwa, tout lekòl yo an dirèk, isit la nan aplikasyon an. Menm kesyon pou tout moun, an menm tan.',
                      )}
                    </Text>
                    <Text style={[arenaType.body, { color: C.muted }]}>
                      {t(
                        `Une école est classée quand ${TEAM_SIZE} de ses élèves sont présents. Les inscriptions ouvrent quand la date est annoncée.`,
                        `Yon lekòl klase lè ${TEAM_SIZE} nan elèv li yo prezan. Enskripsyon ouvri lè yo anonse dat la.`,
                      )}
                    </Text>
                  </>
                )}
                <ArenaButton
                  variant="secondary"
                  label={t('Ouvrir la démo sur le web', 'Louvri demo a sou entènèt')}
                  accessibilityHint={t('S’ouvre dans un navigateur', 'L ap louvri nan yon navigatè')}
                  onPress={openDemo}
                  icon={<Icon as={ExternalLink} color={C.ink} size="sm" />}
                  style={{ backgroundColor: C.surfaceRaised }}
                />
              </View>
            ) : null}
            {section ? <View style={{ height: 16 }} /> : null}
          </>
        }
      />
    </ArenaScreen>
  );
}
