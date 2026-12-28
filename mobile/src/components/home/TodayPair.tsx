import React from 'react';
import { Text } from 'react-native';
import { useNavigation } from '@react-navigation/native';
import { ChevronRight, CalendarCheck, RotateCcw, FileText, Trophy } from 'lucide-react-native';
import useStore from '../../contexts/store';
import { useTrivia } from '../../hooks/useTrivia';
import { useOpenArenaTournament, useActiveArenaTournament, useArenaMyRegistration } from '../../hooks/useArena';
import { Sheet, Row } from '../bd';
import { useTheme } from '../../theme/theme';
import { tapLight } from '../../utils/haptics';
import { arenaTile, reviewPlacesLine } from './homeLayout';

/**
 * "Pour aujourd’hui" (Boards, web dashboard): one sheet of rows — the daily
 * challenge, the missed questions due today, and the Arène. Each row is a
 * title, at most one value line and a chevron — no dots, no tiles (one
 * action colour). Real state only: the challenge says "Fait" once today's run
 * is recorded, the review row appears only when questions are due, and the
 * Arène row appears only when a championship is actually scheduled or live.
 *
 * (Kept under its old name so the import site stays stable.)
 */
export default function TodayPair({ lead, onStartDaily, school, hideArena = false, reviewDue = 0, reviewPlaces = [], onOpenReview, onStartMock }: {
  /** The resume row (an exam in progress, the last activity): first row (r7). */
  lead?: React.ReactNode;
  onStartDaily: () => void;
  school?: string | null;
  /** The Arène event is already the first block on Home (SpotlightCard). */
  hideArena?: boolean;
  /** Missed questions due today; the row hides at 0. */
  reviewDue?: number;
  /** Every distinct chapter the due questions come from (the review row's value line). */
  reviewPlaces?: string[];
  onOpenReview?: () => void;
  /** Bac track with no scored mock exam yet: the "Commencer un examen blanc" row. */
  onStartMock?: (() => void) | null;
}) {
  return (
    <Sheet>
      {lead ?? null}
      <DailyRow onStart={onStartDaily} />
      {reviewDue > 0 && onOpenReview ? <ReviewRow count={reviewDue} places={reviewPlaces} onOpen={onOpenReview} /> : null}
      {onStartMock ? <MockRow onStart={onStartMock} /> : null}
      {hideArena ? null : <ArenaRow school={school ?? null} />}
    </Sheet>
  );
}

function Chevron() {
  const { colors } = useTheme();
  return <ChevronRight color={colors.faint} size={18} />;
}

/** r12: the small leading line icon of each row (20pt, muted, stroke 2). */
function Lead({ Icon }: { Icon: React.ComponentType<{ size?: number; color?: string; strokeWidth?: number }> }) {
  const { colors } = useTheme();
  return <Icon size={20} color={colors.muted} strokeWidth={2} />;
}

function DailyRow({ onStart }: { onStart: () => void }) {
  const { colors, fonts } = useTheme();
  const language = useStore((s) => s.language);
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);
  const { daily } = useTrivia();
  const done = !!daily.completedToday;
  const meta = done
    ? (daily.xpEarned > 0 ? t(`Fait · +${daily.xpEarned} XP`, `Fini · +${daily.xpEarned} XP`) : t('Fait', 'Fini'))
    // One descriptor app-wide (Jeux, Arène): "10 questions · +50 XP".
    : t('10 questions · +50 XP', '10 kesyon · +50 XP');
  return (
    <Row
      onPress={() => { tapLight(); onStart(); }}
      accessibilityLabel={`${t('Défi du jour', 'Defi jodi a')}. ${meta}`}
      left={<Lead Icon={CalendarCheck} />}
      title={t('Défi du jour', 'Defi jodi a')}
      subtitle={<Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: colors.faint, marginTop: 2 }}>{meta}</Text>}
      right={<Chevron />}
    />
  );
}

function ReviewRow({ count, places, onOpen }: { count: number; places: string[]; onOpen: () => void }) {
  const { colors, fonts } = useTheme();
  const language = useStore((s) => s.language);
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);
  const title = count === 1 ? t('1 erreur à revoir', '1 erè pou revize') : t(`${count} erreurs à revoir`, `${count} erè pou revize`);
  // The value line names where the mistakes are, so the row matches its
  // neighbours' height: the chapter, or "3 chapitres" when several (r7).
  const line = reviewPlacesLine(places, t);
  return (
    <Row
      onPress={() => { tapLight(); onOpen(); }}
      accessibilityLabel={line ? `${title}. ${line}` : title}
      left={<Lead Icon={RotateCcw} />}
      title={title}
      subtitle={line ? <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: colors.faint, marginTop: 2 }}>{line}</Text> : undefined}
      right={<Chevron />}
      style={{ minHeight: 52 }}
    />
  );
}

function MockRow({ onStart }: { onStart: () => void }) {
  const language = useStore((s) => s.language);
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);
  const action = t('Commencer un examen blanc', 'Kòmanse yon egzamen blan');
  return (
    <Row
      onPress={() => { tapLight(); onStart(); }}
      accessibilityLabel={action}
      left={<Lead Icon={FileText} />}
      title={action}
      right={<Chevron />}
      style={{ minHeight: 52 }}
    />
  );
}

function ArenaRow({ school }: { school: string | null }) {
  const navigation = useNavigation<any>();
  const { colors, fonts } = useTheme();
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
  // Nothing scheduled or live: no row (an empty state is not something to do today).
  const hasEvent = !!open || (!!active && !!myRegistration);
  if (!hasEvent) return null;
  const title = tile.title || t('Arène', 'Arèn');
  const line = [tile.line, school].filter(Boolean).join(', ');

  return (
    <Row
      onPress={go}
      accessibilityLabel={`${t('Arène', 'Arèn')}. ${title !== t('Arène', 'Arèn') ? `${title}. ` : ''}${line}`}
      left={<Lead Icon={Trophy} />}
      title={title}
      subtitle={<Text numberOfLines={2} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 17, color: colors.faint, marginTop: 2 }}>{line}</Text>}
      right={<Chevron />}
    />
  );
}
