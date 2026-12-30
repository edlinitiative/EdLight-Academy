/**
 * NightResult — the end of every Jeux round (trivia, duel, arcade game) on
 * the night (Stitch 09b, DIRECTION §9). Replaces the Jeux uses of the aurora
 * QuizResultHero, which stays as-is for the learning tabs (ChapterTest).
 *
 *  header   44 close · centred title / subtitle
 *  card     the faces (yours, and your opponent's in a duel; the winner wears
 *           a gold crown badge — earned), the gold score numeral (earned),
 *           the verdict line, and the reward chips the caller passes
 *  body     whatever the caller adds (share preview, school race, review)
 *  actions  Direction A (2026-12-28): the link as a text action and the ONE
 *           primary (icon + label, radius 14) pinned at the bottom in thumb
 *           reach over a white fade; secondaries are hairline rows with icons
 *
 * Opaque surfaces, no rings or hairlines, no glass, no gradient, sentence
 * case, 14pt floor. Motion: the card rises once; skipped for reduced motion.
 */

import React from 'react';
import { ScrollView, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { Crown } from 'lucide-react-native';
import { LinearGradient } from 'expo-linear-gradient';
import Avatar from '../arena/art/avatars/Avatar';
import { useMyAvatar } from '../../hooks/useMyAvatar';
import PopIn from '../ui/PopIn';
import { arenaBoard as C, arenaType } from '../../theme/arenaTheme';
import { fonts, radiusA, useColorScheme } from '../../theme/theme';
import { NightIconButton, nightType } from './night';
import { Press, ValueRow } from '../bd';
import Icon from '../ui/Icon';

export interface ResultPerson {
  seed: string;
  label: string;
  /** Their chosen avatar (wire string). For `me`, the signed-in student's own is used when absent. */
  avatar?: string | null;
}

export interface ResultAction {
  label: string;
  onPress: () => void;
  icon?: React.ReactNode;
  busy?: boolean;
  accessibilityHint?: string;
}

export function RewardChip({ icon, label, earned = false }: { icon?: React.ReactNode; label: string; earned?: boolean }) {
  return (
    <View style={{
      // A figure in the text, never a capsule (Boards: no pills).
      flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: 32,
    }}>
      {icon}
      <Text style={[arenaType.num, { color: C.ink }]} maxFontSizeMultiplier={1.3}>{label}</Text>
    </View>
  );
}

function Face({ person, size, winner, dim }: { person: ResultPerson; size: number; winner: boolean; dim?: boolean }) {
  return (
    <View style={{ alignItems: 'center', gap: 8, flex: 1, opacity: dim ? 0.8 : 1 }}>
      <View style={{ width: size, height: size }}>
        <View style={{ width: size, height: size, borderRadius: size / 2, backgroundColor: C.bg, alignItems: 'center', justifyContent: 'center', overflow: 'hidden' }}>
          <Avatar seed={person.seed} config={person.avatar} size={size - 6} mood={winner ? 'celebrating' : 'idle'} />
        </View>
        {winner ? (
          <View
            accessibilityLabel="Gagnant"
            style={{ position: 'absolute', right: -2, bottom: -2, width: 30, height: 30, borderRadius: 15, backgroundColor: C.gold, alignItems: 'center', justifyContent: 'center' }}
          >
            <Icon as={Crown} color={C.onGold} size="sm" />
          </View>
        ) : null}
      </View>
      <Text numberOfLines={1} style={[arenaType.name, { color: winner ? C.ink : C.inkSoft }]}>{person.label}</Text>
    </View>
  );
}

export default function NightResult({
  title, subtitle, onClose, closeLabel,
  me, opponent, winner = null,
  score, total, scoreEarned = true, scoreLine, headline,
  chips, children, primary, secondary = [], link,
}: {
  title: string;
  subtitle?: string;
  onClose?: () => void;
  closeLabel?: string;
  me: ResultPerson;
  opponent?: ResultPerson | null;
  /** Who won a duel; a solo round crowns `me` when the caller says so. */
  winner?: 'me' | 'opponent' | null;
  score: number | string;
  total?: number | string | null;
  /** Gold only when the number is a real, earned result. */
  scoreEarned?: boolean;
  /** One plain line under the numeral ("Victoire · 8 à 6 contre Daphné"). */
  scoreLine?: string | null;
  /** Optional bigger verdict above the numeral ("Excellent !"). */
  headline?: string | null;
  chips?: React.ReactNode;
  children?: React.ReactNode;
  primary?: ResultAction | null;
  secondary?: ResultAction[];
  link?: ResultAction | null;
}) {
  const insets = useSafeAreaInsets();
  const { avatar: myAvatar } = useMyAvatar();
  const dark = useColorScheme() === 'dark';
  const hasBar = !!primary || !!link;
  const barBottom = Math.max(insets.bottom, 12) + 8;
  // A hairline under the header once content scrolls under it (TF 66: the
  // share preview's title read as cut off under a bare header).
  const [scrolled, setScrolled] = React.useState(false);
  return (
    <View style={{ flex: 1, backgroundColor: C.bg }}>
      {/* Header */}
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 20, paddingTop: 8, paddingBottom: 12, backgroundColor: C.bg, borderBottomWidth: 1, borderBottomColor: scrolled ? C.hairline : 'transparent' }}>
        {onClose ? <NightIconButton onPress={onClose} label={closeLabel ?? 'Fermer'} /> : <View style={{ width: 44 }} />}
        <View style={{ flex: 1, alignItems: 'center' }}>
          <Text accessibilityRole="header" numberOfLines={1} style={[arenaType.title, { color: C.ink }]}>{title}</Text>
          {subtitle ? <Text numberOfLines={2} style={[arenaType.status, { color: C.muted }]}>{subtitle}</Text> : null}
        </View>
        <View style={{ width: 44 }} />
      </View>

      <ScrollView
        contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: hasBar ? barBottom + 52 + 32 : Math.max(insets.bottom, 20) + 24, gap: 16 }}
        showsVerticalScrollIndicator={false}
        onScroll={(e) => { const past = e.nativeEvent.contentOffset.y > 2; if (past !== scrolled) setScrolled(past); }}
        scrollEventThrottle={32}
      >
        <PopIn from={0.96}>
          <View
            accessible
            accessibilityLabel={[headline, `${score}${total != null ? ` / ${total}` : ''}`, scoreLine].filter(Boolean).join('. ')}
            style={{ padding: 20, gap: 12, backgroundColor: C.surface, borderRadius: radiusA.hero, alignItems: 'center' }}
          >
            <View style={{ flexDirection: 'row', alignItems: 'center', alignSelf: 'stretch' }}>
              <Face person={{ ...me, avatar: me.avatar ?? myAvatar }} size={opponent ? 64 : 72} winner={winner === 'me'} />
              {opponent ? (
                <>
                  <View style={{ marginBottom: 26 }}>
                    <Text style={[arenaType.status, { fontFamily: fonts.bold, color: C.inkSoft }]}>VS</Text>
                  </View>
                  <Face person={opponent} size={64} winner={winner === 'opponent'} dim={winner === 'me'} />
                </>
              ) : null}
            </View>

            {headline ? <Text style={[arenaType.title, { color: C.ink, textAlign: 'center' }]}>{headline}</Text> : null}
            <Text style={[nightType.big, { fontFamily: fonts.numeral, color: C.ink }]} maxFontSizeMultiplier={1.2}>
              {score}{total != null ? <Text style={{ fontFamily: fonts.heading, fontSize: 20, letterSpacing: -0.3, color: C.muted }}>{` / ${total}`}</Text> : null}
            </Text>
            {scoreLine ? <Text style={[arenaType.body, { fontFamily: fonts.medium, color: C.ink, textAlign: 'center' }]}>{scoreLine}</Text> : null}
            {chips ? <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'center', columnGap: 18, rowGap: 4 }}>{chips}</View> : null}
          </View>
        </PopIn>

        {children}

        {secondary.length ? (
          <View>
            {secondary.map((a, i) => (
              <ValueRow
                key={a.label}
                iconNode={a.icon}
                title={a.label}
                onPress={a.busy ? undefined : a.onPress}
                accessibilityLabel={a.label}
                last={i === secondary.length - 1}
              />
            ))}
          </View>
        ) : null}
      </ScrollView>

      {hasBar ? (
        <View pointerEvents="box-none" style={{ position: 'absolute', left: 0, right: 0, bottom: 0 }}>
          <LinearGradient
            pointerEvents="none"
            colors={[dark ? 'rgba(11,18,32,0)' : 'rgba(255,255,255,0)', C.bg, C.bg]}
            locations={[0, 0.3, 1]}
            style={{ position: 'absolute', left: 0, right: 0, bottom: 0, height: barBottom + 52 + 44 }}
          />
          <View pointerEvents="box-none" style={{ flexDirection: 'row', alignItems: 'center', justifyContent: link && primary ? 'space-between' : link ? 'flex-start' : 'flex-end', gap: 16, paddingHorizontal: 20, marginBottom: barBottom }}>
            {link ? (
              <Press
                onPress={link.onPress}
                accessibilityRole="button"
                accessibilityLabel={link.label}
                accessibilityHint={link.accessibilityHint}
                hitSlop={10}
                style={({ pressed }) => ({ flexShrink: 1, minHeight: 44, justifyContent: 'center', opacity: pressed ? 0.55 : 1 })}
              >
                <Text numberOfLines={1} style={{ fontFamily: fonts.semibold, fontSize: 15, color: C.signal }}>{link.label}</Text>
              </Press>
            ) : null}
            {primary ? (
              <Press
                onPress={primary.busy ? undefined : primary.onPress}
                accessibilityRole="button"
                accessibilityLabel={primary.label}
                accessibilityHint={primary.accessibilityHint}
                accessibilityState={{ busy: !!primary.busy }}
                style={({ pressed }) => ({ flex: link ? undefined : 1, flexShrink: 0, height: 52, borderRadius: radiusA.button, paddingHorizontal: 24, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10, backgroundColor: C.coral, opacity: pressed || primary.busy ? 0.88 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] })}
              >
                {primary.icon}
                <Text numberOfLines={1} style={{ fontFamily: fonts.semibold, fontSize: 15, color: C.onCoral }}>{primary.label}</Text>
              </Press>
            ) : null}
          </View>
        </View>
      ) : null}
    </View>
  );
}
