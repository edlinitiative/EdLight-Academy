import React from 'react';
import { View, Text } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { ChevronRight } from 'lucide-react-native';
import useStore from '../../contexts/store';
import { useTrivia } from '../../hooks/useTrivia';
import { useOpenArenaTournament, useActiveArenaTournament, useArenaMyRegistration } from '../../hooks/useArena';
import { Sheet, Row } from '../bd';
import { useTheme } from '../../theme/theme';
import { tapLight } from '../../utils/haptics';
import { arenaTile } from './homeLayout';

/** Row dots, as on the web dashboard: blue = learning, amber = review, violet = Arène. */
const DOT = { review: '#D97706', arena: '#7C3AED' } as const;

/**
 * "Pour aujourd'hui" (Boards, web dashboard): one sheet of rows — the daily
 * challenge, the missed questions due today, and the Arène. Each row is a
 * coloured dot, a title, one honest line and a chevron; no tiles, no night
 * card. Real state only: the challenge says "Fait" once today's run is
 * recorded, the review row appears only when questions are due, and the
 * Arène line names a real tournament date or says none is planned.
 *
 * (Kept under its old name so the import site stays stable.)
 */
export default function TodayPair({ onStartDaily, school, hideArena = false, reviewDue = 0, onOpenReview }: {
  onStartDaily: () => void;
  school?: string | null;
  /** The Arène event is already the first block on Home (SpotlightCard). */
  hideArena?: boolean;
  /** Missed questions due today; the row hides at 0. */
  reviewDue?: number;
  onOpenReview?: () => void;
}) {
  return (
    <Sheet>
      <DailyRow onStart={onStartDaily} />
      {reviewDue > 0 && onOpenReview ? <ReviewRow count={reviewDue} onOpen={onOpenReview} /> : null}
      {hideArena ? null : <ArenaRow school={school ?? null} />}
    </Sheet>
  );
}

function Dot({ color }: { color: string }) {
  return <View style={{ width: 8, height: 8, borderRadius: 4, backgroundColor: color }} />;
}

function Chevron() {
  const { colors } = useTheme();
  return <ChevronRight color={colors.faint} size={18} />;
}

function DailyRow({ onStart }: { onStart: () => void }) {
  const { colors, fonts } = useTheme();
  const language = useStore((s) => s.language);
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);
  const { daily } = useTrivia();
  const done = !!daily.completedToday;
  const meta = done
    ? (daily.xpEarned > 0 ? t(`Fait, +${daily.xpEarned} XP. Reviens demain`, `Fini, +${daily.xpEarned} XP. Tounen demen`) : t('Fait. Reviens demain', 'Fini. Tounen demen'))
    : t('Quiz éclair, 2 min', 'Quiz rapid, 2 min');
  return (
    <Row
      onPress={() => { tapLight(); onStart(); }}
      accessibilityLabel={`${t('Défi du jour', 'Defi jodi a')}. ${meta}`}
      left={<Dot color={done ? colors.success : colors.azure} />}
      title={t('Défi du jour', 'Defi jodi a')}
      subtitle={<Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: colors.faint, marginTop: 2 }}>{meta}</Text>}
      right={<Chevron />}
    />
  );
}

function ReviewRow({ count, onOpen }: { count: number; onOpen: () => void }) {
  const { colors, fonts } = useTheme();
  const language = useStore((s) => s.language);
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);
  const title = count === 1 ? t('1 erreur à revoir', '1 erè pou revize') : t(`${count} erreurs à revoir`, `${count} erè pou revize`);
  const meta = count === 1 ? t('Elle revient aujourd’hui', 'Li tounen jodi a') : t('Elles reviennent aujourd’hui', 'Yo tounen jodi a');
  return (
    <Row
      onPress={() => { tapLight(); onOpen(); }}
      accessibilityLabel={`${title}. ${meta}`}
      left={<Dot color={DOT.review} />}
      title={title}
      subtitle={<Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: colors.faint, marginTop: 2 }}>{meta}</Text>}
      right={<Chevron />}
    />
  );
}

function ArenaRow({ school }: { school: string | null }) {
  const navigation = useNavigation<any>();
  const { colors, fonts, isDark } = useTheme();
  const language = useStore((s) => s.language);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  // Same three reads, in the same unconditional order, as ArenaAnnounceCard.
  const { data: open } = useOpenArenaTournament();
  const { data: active } = useActiveArenaTournament();
  const activeId = !open && active ? active.id : null;
  const { data: myRegistration } = useArenaMyRegistration(activeId);

  const tile = arenaTile({
    open, active, myRegistration, now: Date.now(), t,
    formatDate: (ms) => new Intl.DateTimeFormat(isCreole ? 'fr-HT' : 'fr-FR', { weekday: 'long', day: 'numeric', month: 'long' }).format(new Date(ms)),
  });

  const go = () => {
    tapLight();
    const { screen, ...params } = tile.target as any;
    navigation.navigate(screen, Object.keys(params).length ? params : undefined);
  };
  const title = tile.title || t('Arène', 'Arèn');
  const line = [tile.line, school].filter(Boolean).join(', ');

  return (
    <Row
      onPress={go}
      accessibilityLabel={`${t('Arène', 'Arèn')}. ${title !== t('Arène', 'Arèn') ? `${title}. ` : ''}${line}`}
      left={<Dot color={tile.live ? (isDark ? colors.coral : '#E0532F') : DOT.arena} />}
      title={title}
      subtitle={<Text numberOfLines={2} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: colors.faint, marginTop: 2 }}>{line}</Text>}
      right={<Chevron />}
    />
  );
}
