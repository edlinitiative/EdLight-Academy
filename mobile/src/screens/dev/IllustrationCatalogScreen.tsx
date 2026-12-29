/**
 * DEV ONLY: every illustration on its tile, light and dark, for design review.
 * Registered in AppNavigator only under __DEV__; open with
 *   edlight://dev/illustrations            (64pt grid)
 *   edlight://dev/illustrations?size=96    (48 | 64 | 96)
 *   edlight://dev/illustrations?scheme=dark (dark panel first)
 *   edlight://dev/illustrations?group=sections (subjects | sections | covers only)
 */
import React from 'react';
import { ScrollView, Text, View, Pressable } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { lightColors, darkColors, fonts, type ColorScheme } from '../../theme/theme';
import {
  IllustrationTile,
  IllustrationCover,
  SUBJECT_ILLUSTRATIONS,
  SECTION_ILLUSTRATIONS,
  MATH_VARIANTS,
  TILE_SIZES,
  type IllustrationName,
  type TileSize,
} from '../../components/illustrations';

const LABELS: Record<IllustrationName, string> = {
  math: 'Mathématiques',
  physics: 'Physique',
  chemistry: 'Chimie',
  svt: 'SVT',
  history: 'Histoire-Géo',
  french: 'Français',
  english: 'Anglais',
  spanish: 'Espagnol',
  kreyol: 'Kreyòl',
  economics: 'Économie',
  philosophy: 'Philosophie',
  informatics: 'Informatique',
  art: 'Art & Musique',
  generic: 'Générique',
  bac: 'Bac',
  prefac: 'Préfac',
  progress: 'Progrès',
  arena: 'Arène',
  school: 'Mon école',
  revision: 'Révision',
  saved: 'Enregistré',
  series: 'Séries',
  offline: 'Hors ligne',
  empty: 'Vide',
  done: 'Terminé',
  plan: 'Plan',
  citadel: 'Citadelle',
  mountain: 'Progresser',
  duel: 'Duel',
  quiz: 'Quiz express',
  survival: 'Survie',
  interschool: 'Inter-écoles',
  cards: 'Banque de questions',
  streak: 'Régularité',
  mathCurve: 'Maths / fonctions',
  mathCompass: 'Maths / géométrie',
  mathFraction: 'Maths / nombres',
  signpost: 'Filière',
  annales: 'Annales',
  ladder: 'Mode Histoire',
  gauge: 'Niveau',
  goal: 'Objectif collectif',
  mapHaiti: "Géographie d'Haïti",
  timedPaper: 'Bac blanc',
  medal: 'Champion',
  controller: 'Jeux',
  keyChapters: 'Chapitres clés',
  allExams: 'Autres examens',
};

const SUBJECTS = [...Object.keys(SUBJECT_ILLUSTRATIONS), ...Object.keys(MATH_VARIANTS)] as IllustrationName[];
const SECTIONS = Object.keys(SECTION_ILLUSTRATIONS) as IllustrationName[];

function Grid({ names, size, scheme }: { names: IllustrationName[]; size: TileSize; scheme: ColorScheme }) {
  const c = scheme === 'dark' ? darkColors : lightColors;
  const cell = size === 96 ? 104 : size === 64 ? 80 : 72;
  return (
    <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
      {names.map((n) => (
        <View key={n} style={{ width: cell, alignItems: 'center' }}>
          <IllustrationTile name={n} size={size} scheme={scheme} />
          <Text numberOfLines={1} style={{ marginTop: 6, fontFamily: fonts.medium, fontSize: 11, color: c.muted }}>
            {LABELS[n]}
          </Text>
        </View>
      ))}
    </View>
  );
}

function Panel({ scheme, size, group }: { scheme: ColorScheme; size: TileSize; group?: string }) {
  const c = scheme === 'dark' ? darkColors : lightColors;
  const h = { fontFamily: fonts.heading, fontSize: 15, color: c.ink, marginBottom: 12 } as const;
  return (
    <View style={{ backgroundColor: c.bg, paddingHorizontal: 16, paddingVertical: 20 }}>
      {group !== 'sections' ? (
        <>
          <Text style={h}>Matières / {scheme}</Text>
          <Grid names={SUBJECTS} size={size} scheme={scheme} />
        </>
      ) : null}
      {group !== 'subjects' ? (
        <>
          <Text style={[h, group === 'sections' ? null : { marginTop: 20 }]}>Sections / {scheme}</Text>
          <Grid names={SECTIONS} size={size} scheme={scheme} />
        </>
      ) : null}
      {group === 'covers' ? (
        <>
          <Text style={h}>Couvertures / {scheme}</Text>
          <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 12 }}>
            {(['math', 'physics', 'chemistry', 'history', 'bac', 'prefac', 'progress', 'school', 'arena', 'kreyol'] as IllustrationName[]).map((n, i) => (
              <IllustrationCover key={n} name={n} width={i % 3 === 2 ? 112 : 170} aspect={i % 3 === 2 ? 'square' : i % 3 === 1 ? 'card' : 'wide'} play={i % 3 === 0} duration={i % 3 === 0 ? '10:24' : undefined} scheme={scheme} />
            ))}
          </View>
        </>
      ) : null}
    </View>
  );
}

export default function IllustrationCatalogScreen() {
  const insets = useSafeAreaInsets();
  const nav = useNavigation();
  const params = (useRoute().params ?? {}) as { size?: string; scheme?: string; group?: string };
  const n = Number(params.size);
  const size: TileSize = (TILE_SIZES as readonly number[]).includes(n) ? (n as TileSize) : 64;
  const order: ColorScheme[] = params.scheme === 'dark' ? ['dark', 'light'] : ['light', 'dark'];
  return (
    <ScrollView style={{ flex: 1, backgroundColor: lightColors.bg }} contentContainerStyle={{ paddingTop: insets.top, paddingBottom: insets.bottom + 24 }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingHorizontal: 16, paddingVertical: 8 }}>
        <Text style={{ fontFamily: fonts.heading, fontSize: 20, color: lightColors.ink }}>Illustrations / {size}</Text>
        <Pressable accessibilityRole="button" onPress={() => nav.goBack()} hitSlop={12}>
          <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: lightColors.azureInk }}>Fermer</Text>
        </Pressable>
      </View>
      <View style={{ flexDirection: 'row', gap: 16, paddingHorizontal: 16, paddingBottom: 8, alignItems: 'flex-end' }}>
        {TILE_SIZES.map((s) => (
          <IllustrationTile key={s} name="math" size={s} />
        ))}
      </View>
      {order.map((s) => (
        <Panel key={s} scheme={s} size={size} group={params.group} />
      ))}
    </ScrollView>
  );
}
