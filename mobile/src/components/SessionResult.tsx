/**
 * The end of a practice run (Entraînement du jour, diagnostic, "3 de plus",
 * mistakes) and of any guest paper: the score, the run as a track, and one
 * fact per line. Signed in: what moved in the skill model ("Électricité
 * 32 → 45 %"). Guest: the two weakest skills of the run, kept on this phone,
 * with "Garder mon résultat" (sign-up; the guest skills join the account at
 * sign-in, services/skillStore adoptGuest). No wall, no explainer.
 */
import React from 'react';
import { View, Text, ScrollView } from 'react-native';
import { SafeAreaView, useSafeAreaInsets } from 'react-native-safe-area-context';
import { Check, ListChecks, UserPlus } from 'lucide-react-native';
import { useTheme, fonts } from '../theme/theme';
import { BackLink, StatNumber, Label, TextLink, ActionBar, actionBarSpace } from './bd';
import SessionTrack from './question/SessionTrack';
import { useContentContainerStyle } from './ui/ContentContainer';
import type { SessionSummary } from '../utils/sessionSummary';

type T = (fr: string, ht: string) => string;

export default function SessionResult({ session, title, guest, backLabel, onBack, onFinish, onKeep, onMore, moreBusy, onReview, t }: {
  session: SessionSummary;
  title: string;
  guest: boolean;
  backLabel: string;
  onBack: () => void;
  onFinish: () => void;
  /** Guest: open sign-up. */
  onKeep: () => void;
  /** "3 de plus sur mes erreurs" (only when something was missed). */
  onMore?: () => void;
  moreBusy?: boolean;
  /** Signed in: the full correction. */
  onReview?: () => void;
  t: T;
}) {
  const { colors } = useTheme();
  const insets = useSafeAreaInsets();
  const column = useContentContainerStyle('readable');
  const { correct, total, marks, moves, weak } = session;

  const rows = guest
    ? weak.map((w) => ({
      key: w.skillId,
      label: w.label,
      a11y: `${w.label}, ${w.correct} ${t('sur', 'sou')} ${w.total}`,
      value: (
        <Text style={{ fontFamily: fonts.heading, fontSize: 17, color: colors.ink, fontVariant: ['tabular-nums'] }}>
          {w.correct}<Text style={{ color: colors.faint }}>{`/${w.total}`}</Text>
        </Text>
      ),
      dot: colors.warnInk,
    }))
    : moves.map((m) => ({
      key: m.skillId,
      label: m.label,
      a11y: m.from == null
        ? `${m.label}, ${m.to} %`
        : `${m.label}, ${t('de', 'soti')} ${m.from} ${t('à', 'rive')} ${m.to} %`,
      value: (
        <Text style={{ fontFamily: fonts.heading, fontSize: 17, color: colors.ink, fontVariant: ['tabular-nums'] }}>
          {m.from != null ? <Text style={{ color: colors.faint }}>{`${m.from} → `}</Text> : null}
          {`${m.to} %`}
        </Text>
      ),
      dot: null as string | null,
    }));

  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      <View style={{ paddingHorizontal: 20 }}>
        <BackLink label={backLabel} onPress={onBack} />
      </View>
      <ScrollView
        alwaysBounceVertical={false}
        contentContainerStyle={[{ paddingHorizontal: 20, paddingTop: 16, paddingBottom: actionBarSpace(insets.bottom) }, column]}
      >
        {title ? <Label size={15}>{title}</Label> : null}
        <StatNumber
          value={correct}
          unit={`/${total}`}
          size={44}
          style={{ marginTop: 4 }}
          accessibilityLabel={`${correct} ${t('sur', 'sou')} ${total}`}
        />
        <SessionTrack marks={marks} style={{ marginTop: 16 }} />

        {rows.length ? (
          <View style={{ marginTop: 32, gap: 4 }}>
            {rows.map((r) => (
              <View key={r.key} accessible accessibilityLabel={r.a11y} style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 44 }}>
                {r.dot ? <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: r.dot }} /> : null}
                <Text numberOfLines={2} style={{ flex: 1, fontFamily: fonts.medium, fontSize: 17, lineHeight: 22, color: colors.ink }}>{r.label}</Text>
                {r.value}
              </View>
            ))}
          </View>
        ) : null}

        {onReview ? (
          <View style={{ alignSelf: 'flex-start', marginTop: rows.length ? 16 : 32 }}>
            <TextLink label={t('Voir la correction', 'Wè koreksyon an')} onPress={onReview} />
          </View>
        ) : null}
      </ScrollView>

      {guest ? (
        <ActionBar
          secondary={{ label: t('Plus tard', 'Pita'), onPress: onFinish }}
          primary={{ label: t('Garder mon résultat', 'Kenbe rezilta mwen'), icon: UserPlus, onPress: onKeep }}
        />
      ) : (
        <ActionBar
          secondary={onMore ? {
            label: t('3 de plus sur mes erreurs', '3 lòt sou erè mwen'),
            icon: ListChecks,
            loading: moreBusy,
            onPress: onMore,
            accessibilityLabel: t('3 questions de plus sur mes erreurs', '3 lòt kesyon sou erè mwen'),
          } : undefined}
          primary={{ label: t('Terminer', 'Fini'), icon: Check, onPress: onFinish }}
        />
      )}
    </SafeAreaView>
  );
}
