import React from 'react';
import { useNavigation } from '@react-navigation/native';
import { Target, RotateCcw, FileText, Trophy } from 'lucide-react-native';
import useStore from '../../contexts/store';
import { useTrivia } from '../../hooks/useTrivia';
import { useOpenArenaTournament, useActiveArenaTournament, useArenaMyRegistration } from '../../hooks/useArena';
import { Tile, TileStrip, useTileWidth } from '../bd';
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
export default function TodayPair({ lead, onStartDaily, school, hideArena = false, hideDaily = false, reviewDue = 0, reviewPlaces = [], onOpenReview, onStartMock }: {
  /** The resume row (an exam in progress, the last activity): first row (r7). */
  lead?: React.ReactNode;
  onStartDaily: () => void;
  school?: string | null;
  /** The défi is Home's hero already. */
  hideDaily?: boolean;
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
  // A (Ted, 2026-12-28): quiet tiles instead of hairline rows; two side by
  // side, more scroll sideways.
  return (
    <TileStrip>
      {lead ?? null}
      {hideDaily ? null : <DailyRow onStart={onStartDaily} />}
      {reviewDue > 0 && onOpenReview ? <ReviewRow count={reviewDue} places={reviewPlaces} onOpen={onOpenReview} /> : null}
      {onStartMock ? <MockRow onStart={onStartMock} /> : null}
      {hideArena ? null : <ArenaRow school={school ?? null} />}
    </TileStrip>
  );
}

// Direction A (2026-12-28): hairline ValueRows — 20pt ink line icon, title,
// one grey line, and the datum on the right (+50 XP, the count).

function DailyRow({ onStart }: { onStart: () => void }) {
  const language = useStore((s) => s.language);
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);
  const w = useTileWidth();
  const { daily } = useTrivia();
  const done = !!daily.completedToday;
  const sub = done ? t('Fait', 'Fini') : t('10 questions', '10 kesyon');
  const value = done ? (daily.xpEarned > 0 ? `+${daily.xpEarned} XP` : undefined) : '+50 XP';
  return (
    <Tile width={w}
      onPress={() => { tapLight(); onStart(); }}
      accessibilityLabel={`${t('Défi du jour', 'Defi jodi a')}. ${sub}${value ? `, ${value}` : ''}`}
      icon={Target}
      title={t('Défi du jour', 'Defi jodi a')}
      meta={sub}
      value={value}
    />
  );
}

function ReviewRow({ count, places, onOpen }: { count: number; places: string[]; onOpen: () => void }) {
  const language = useStore((s) => s.language);
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);
  const w = useTileWidth();
  const title = t('Erreurs à revoir', 'Erè pou revize');
  // The grey line names where the mistakes are: the chapter, or "3 chapitres".
  const line = reviewPlacesLine(places, t);
  return (
    <Tile width={w}
      onPress={() => { tapLight(); onOpen(); }}
      accessibilityLabel={`${count} ${title}${line ? `. ${line}` : ''}`}
      icon={RotateCcw}
      title={title}
      meta={line || undefined}
      value={String(count)}
    />
  );
}

function MockRow({ onStart }: { onStart: () => void }) {
  const language = useStore((s) => s.language);
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);
  const w = useTileWidth();
  const action = t('Commencer un examen blanc', 'Kòmanse yon egzamen blan');
  return (
    <Tile width={w}
      onPress={() => { tapLight(); onStart(); }}
      accessibilityLabel={action}
      icon={FileText}
      title={action}
    />
  );
}

function ArenaRow({ school }: { school: string | null }) {
  const navigation = useNavigation<any>();
  const language = useStore((s) => s.language);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const w = useTileWidth();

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
    <Tile width={w}
      onPress={go}
      accessibilityLabel={`${t('Arène', 'Arèn')}. ${title !== t('Arène', 'Arèn') ? `${title}. ` : ''}${line}`}
      icon={Trophy}
      title={title}
      meta={line || undefined}
    />
  );
}
