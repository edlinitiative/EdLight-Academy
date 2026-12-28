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
 * Illustration slot: a row's tile shows a small Lucide line icon until an
 * illustration exists for it. To swap one in, add it to REVISION_ART (or pass
 * `art` to RevisionTile); it renders inside the same 40pt tile.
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

type LucideIcon = React.ComponentType<{ color?: string; size?: number; strokeWidth?: number }>;
/** An illustration for a row's tile: drawn at `size` (the tile's inner size). */
export type RevisionArt = React.ComponentType<{ size: number }>;

const GUTTER = 20;
const TILE = 40;
const LOADING = '•••';

/** One glyph per action, the app-wide ones (R10): mistakes = RotateCcw, daily = Target, saved = Bookmark. */
const ICONS: Record<RevisionRowKey, LucideIcon> = { mistakes: RotateCcw, flashcards: Layers, saved: Bookmark, smart: Target };

/** Illustrations by row, once components/illustrations has them. Empty = Lucide icons. */
export const REVISION_ART: Partial<Record<RevisionRowKey, RevisionArt>> = {};

/** The row's leading tile: a quiet fill, corner 10, the illustration or the line icon. */
export function RevisionTile({ icon: Icon, art: Art }: { icon: LucideIcon; art?: RevisionArt }) {
  const { colors } = useTheme();
  return (
    <View style={{ width: TILE, height: TILE, borderRadius: CORNER, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
      {Art ? <Art size={TILE} /> : <Icon color={colors.azure} size={20} strokeWidth={1.75} />}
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
          <View style={{ marginTop: 24, alignItems: 'flex-start', gap: 8 }}>
            <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted }}>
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
