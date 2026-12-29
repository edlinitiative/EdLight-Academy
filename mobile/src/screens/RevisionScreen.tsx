/**
 * Révision ("Mon espace de révision", design pack screen 10): one place for
 * everything the student owes a second look.
 *
 *   Révision                                   ← PageTitle 28
 *   ┌───────────────────────────────────────┐
 *   │   18          4           11          │  ← one tonal block, corner 10
 *   │ À revoir   Maîtrisées  Aujourd'hui    │
 *   └───────────────────────────────────────┘
 *   [■] Mes erreurs                      ›   ← 40pt tile, 17 title, 15 meta
 *       3 à revoir  /  Mathématiques
 *   [■] Fiches de révision               ›
 *   [■] À revoir                         ›
 *   [■] Révision intelligente            ›
 *                       [ ▶ Réviser maintenant ]   ← the one primary, bottom
 *
 * Every number and meta line is real (utils/revisionHub); loading shows •••.
 * Each row opens the existing feature (hooks/useRevisionHub).
 *
 * Row tiles (P3): each row leads with its 48pt illustration tile
 * (REVISION_ART); a row without one keeps the 40pt line-icon tile. Nothing
 * due: one 96pt "done" moment, one line, one link.
 */
import React from 'react';
import { View, Text, ScrollView } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { RotateCcw, Layers, Bookmark, Target, Play } from 'lucide-react-native';
import { useTheme, fonts, CORNER } from '../theme/theme';
import { BackLink, PageTitle, HeroBlock, StatNumber, Label, ValueRow, ActionBar, actionBarSpace, TextLink } from '../components/bd';
import ReviewSession from '../components/ReviewSession';
import LessonPractice from '../components/LessonPractice';
import { tapLight } from '../utils/haptics';
import { useRevisionHub } from '../hooks/useRevisionHub';
import type { RevisionRowKey } from '../utils/revisionHub';
import { IllustrationTile, type IllustrationName } from '../components/illustrations';
import AppIcon from '../components/ui/Icon';

type LucideIcon = React.ComponentType<{ color?: string; size?: number; strokeWidth?: number }>;

const GUTTER = 20;
const TILE = 40;
const LOADING = '•••';

/** One glyph per action, the app-wide ones (R10): mistakes = RotateCcw, daily = Target, saved = Bookmark. */
const ICONS: Record<RevisionRowKey, LucideIcon> = { mistakes: RotateCcw, flashcards: Layers, saved: Bookmark, smart: Target };

/** Illustrations by row: mistakes = the corrected paper, flashcards = the card
 *  stack, saved = the bookmarked sheet, smart = the rising chart. */
export const REVISION_ART: Partial<Record<RevisionRowKey, IllustrationName>> = {
  mistakes: 'bac', flashcards: 'revision', saved: 'saved', smart: 'progress',
};

/** The row's leading tile: the 48pt illustration, or a quiet 40pt fill with the line icon. */
export function RevisionTile({ icon: Icon, art }: { icon: LucideIcon; art?: IllustrationName }) {
  const { colors } = useTheme();
  if (art) return <IllustrationTile name={art} size={48} />;
  return (
    <View style={{ width: TILE, height: TILE, borderRadius: CORNER, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      <AppIcon as={Icon} color={colors.azure} size="md" />
    </View>
  );
}

export default function RevisionScreen() {
  const navigation = useNavigation<any>();
  const backLabel = (useRoute() as any).params?.backLabel as string | undefined;
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const hub = useRevisionHub(navigation);
  const t = (fr: string, h: string) => (hub.ht ? h : fr);
  const { vm } = hub;

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <ScrollView
        alwaysBounceVertical={false}
        contentContainerStyle={{ paddingHorizontal: GUTTER, paddingBottom: actionBarSpace(insets.bottom) }}
      >
        <BackLink label={backLabel || t('Retour', 'Retounen')} onPress={() => { tapLight(); navigation.goBack(); }} />
        <PageTitle>{t('Révision', 'Revizyon')}</PageTitle>

        <HeroBlock style={{ marginTop: 20, paddingVertical: 16, paddingHorizontal: 8, flexDirection: 'row' }}>
          {vm.stats.map((s) => (
            <View key={s.key} accessible accessibilityLabel={s.accessibilityLabel} style={{ flex: 1, alignItems: 'center' }}>
              <StatNumber value={s.value == null ? LOADING : s.value} size={28} color={s.value == null ? colors.muted : colors.ink} />
              <Label size={13} style={{ marginTop: 2 }}>{s.label}</Label>
            </View>
          ))}
        </HeroBlock>

        <View style={{ marginTop: 12 }}>
          {vm.rows.map((r, i) => (
            <ValueRow
              key={r.key}
              iconNode={<RevisionTile icon={ICONS[r.key]} art={REVISION_ART[r.key]} />}
              title={r.title}
              subtitle={r.meta ?? LOADING}
              onPress={() => hub.open(r.key)}
              accessibilityLabel={r.accessibilityLabel}
              last={i === vm.rows.length - 1}
            />
          ))}
        </View>

        {vm.empty ? (
          <View style={{ marginTop: 32, alignItems: 'center', gap: 12 }}>
            <IllustrationTile name="done" size={96} />
            <Text style={{ fontFamily: fonts.medium, fontSize: 17, lineHeight: 22, color: colors.ink, textAlign: 'center' }}>
              {t('Rien à réviser pour le moment', 'Anyen pou revize kounye a')}
            </Text>
            <TextLink label={t('Ouvrir une leçon', 'Louvri yon leson')} onPress={() => { tapLight(); navigation.navigate('Courses'); }} />
          </View>
        ) : null}
      </ScrollView>

      {vm.primary ? (
        <ActionBar
          primary={{
            label: vm.primary.label,
            icon: Play,
            loading: hub.busy,
            onPress: hub.startPrimary,
            accessibilityLabel: vm.primary.accessibilityLabel,
          }}
        />
      ) : null}

      <ReviewSession visible={hub.reviewOpen} onClose={hub.closeReview} isCreole={hub.ht} />
      {hub.deck ? (
        <LessonPractice
          visible={hub.deckOpen}
          onClose={hub.closeDeck}
          subjectCode={hub.deck.subjectCode}
          unitNo={hub.deck.unitNo}
          lessonNo={hub.deck.lessonNo}
          lessonId={hub.deck.lessonId}
          initialMode="flashcards"
          isCreole={hub.ht}
        />
      ) : null}
    </SafeAreaView>
  );
}
