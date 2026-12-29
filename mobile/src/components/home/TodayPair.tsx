import React from 'react';
import { useNavigation } from '@react-navigation/native';
import { View } from 'react-native';
import { RotateCcw, FileText, Trophy, Target, Gauge, Calendar } from 'lucide-react-native';
import type { TodayTask } from './accueil';
import useStore from '../../contexts/store';
import { useOpenArenaTournament, useActiveArenaTournament, useArenaMyRegistration } from '../../hooks/useArena';
import { ValueRow } from '../bd';
import type { ArenaTournament, ArenaRegistration } from '../../services/arenaService';
import SectionTitle from '../ui/SectionTitle';
import { HOME_SECTION } from './HomeSections';
import { tapLight } from '../../utils/haptics';
import { arenaTile, reviewPlacesLine } from './homeLayout';

/**
 * "Pour aujourd’hui": two or three plain rows, no sideways scroll, no
 * hairlines (Home uses spacing). Line icon, title, one grey line, the datum on
 * the right. Real state only: the resume row when something is in progress,
 * the missed questions when some are due, the mock exam while none is scored,
 * and the Arène only when a championship is actually scheduled or live.
 * The trivia Défi du jour is not here: it lives in Arène / Jeux (Ted, 2026-12-28).
 *
 * (Kept under its old name so the import site stays stable.)
 */
export default function TodayPair({ title, lead, school, hideArena = false, reviewDue = 0, reviewPlaces = [], onOpenReview, onStartMock, mockMeta }: {
  /** The section title (none under the carousel); the whole section hides with no row. */
  title?: string;
  /** The resume row (an exam in progress, the last activity): first row (r7). */
  lead?: React.ReactNode;
  school?: string | null;
  /** The Arène event is already the first block on Home (SpotlightCard). */
  hideArena?: boolean;
  /** Missed questions due today; the row hides at 0. */
  reviewDue?: number;
  /** Every distinct chapter the due questions come from (the review row's value line). */
  reviewPlaces?: string[];
  onOpenReview?: () => void;
  /** Bac track with no scored mock exam yet: the "Examen blanc" row. */
  onStartMock?: (() => void) | null;
  /** The mock row's grey line: subject and duration ("Physique / 2 h"). */
  mockMeta?: string | null;
}) {
  // Same three reads, in the same unconditional order, as ArenaAnnounceCard.
  const { data: open } = useOpenArenaTournament();
  const { data: active } = useActiveArenaTournament();
  const activeId = !open && active ? active.id : null;
  const { data: myRegistration } = useArenaMyRegistration(activeId);
  // Nothing scheduled or live: no row (an empty state is not something to do today).
  const arena = !hideArena && (!!open || (!!active && !!myRegistration));
  const review = reviewDue > 0 && !!onOpenReview;
  if (!lead && !review && !onStartMock && !arena) return null;
  return (
    <View>
      {title ? <SectionTitle style={HOME_SECTION} title={title} /> : null}
      {lead ?? null}
      {review ? <ReviewRow count={reviewDue} places={reviewPlaces} onOpen={onOpenReview!} /> : null}
      {onStartMock ? <MockRow onStart={onStartMock} meta={mockMeta ?? null} /> : null}
      {arena ? <ArenaRow school={school ?? null} open={open} active={active} myRegistration={myRegistration} /> : null}
    </View>
  );
}

/** Home's row spec: a bd ValueRow without its hairline (Ted: no rules on Home). */
export const HOME_ROW = { borderBottomWidth: 0, paddingVertical: 10 } as const;

/**
 * P4-R4, ONE today: the task the bar's button starts, named the same way
 * (accueil todayTaskOf: Mon plan's day-row title + its meta). It opens the
 * same start (useToday.start), so row, bar and Examens' today line agree.
 */
export function TodayTaskRow({ task, busy, onPress }: { task: TodayTask; busy?: boolean; onPress?: () => void }) {
  const language = useStore((s) => s.language);
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);
  const icon = task.done ? Calendar : task.kind === 'mock' || task.kind === 'bacBlanc' ? FileText
    : task.kind === 'diagnostic' || task.kind === 'diagnostic-resume' ? Gauge : Target;
  return (
    <ValueRow compact style={HOME_ROW}
      onPress={busy || !onPress ? undefined : () => { tapLight(); onPress(); }}
      accessibilityLabel={task.accessibilityLabel}
      icon={icon}
      title={task.title}
      subtitle={busy ? t('Préparation…', 'N ap prepare…') : (task.meta || undefined)}
    />
  );
}

function ReviewRow({ count, places, onOpen }: { count: number; places: string[]; onOpen: () => void }) {
  const language = useStore((s) => s.language);
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);
  const title = t('Mes erreurs', 'Erè mwen yo');
  // The grey line names where the mistakes are (the chapter, or "3
  // chapitres"), then the time a session takes (10 questions).
  const line = [reviewPlacesLine(places, t), '5 min'].filter(Boolean).join(' / ');
  return (
    <ValueRow compact style={HOME_ROW}
      onPress={() => { tapLight(); onOpen(); }}
      accessibilityLabel={`${count} ${title}${line ? `. ${line}` : ''}`}
      icon={RotateCcw}
      title={title}
      subtitle={line || undefined}
      value={String(count)}
    />
  );
}

function MockRow({ onStart, meta }: { onStart: () => void; meta: string | null }) {
  const language = useStore((s) => s.language);
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);
  const title = t('Examen blanc', 'Egzamen blan');
  return (
    <ValueRow compact style={HOME_ROW}
      onPress={() => { tapLight(); onStart(); }}
      accessibilityLabel={[t('Commencer un examen blanc', 'Kòmanse yon egzamen blan'), meta].filter(Boolean).join('. ')}
      icon={FileText}
      title={title}
      subtitle={meta || undefined}
    />
  );
}

function ArenaRow({ school, open, active, myRegistration }: {
  school: string | null; open: ArenaTournament | null | undefined; active: ArenaTournament | null | undefined; myRegistration: ArenaRegistration | null | undefined;
}) {
  const navigation = useNavigation<any>();
  const language = useStore((s) => s.language);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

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
  // P4-R3: one separator on Home (' / ').
  const line = [tile.line, school].filter(Boolean).join(' / ');

  return (
    <ValueRow compact style={HOME_ROW}
      onPress={go}
      accessibilityLabel={`${t('Arène', 'Arèn')}. ${title !== t('Arène', 'Arèn') ? `${title}. ` : ''}${line}`}
      icon={Trophy}
      title={title}
      subtitle={line || undefined}
    />
  );
}
