/**
 * The Compétitions landing. Content still comes from the shared builder
 * (shared/competition/workspace); this draws it for a phone: two doors first,
 * then only the sections that have something in them, filled rows instead of
 * text links, one empty state when there is no event, and school search last.
 */
import React, { useState } from 'react';
import { Text, TextInput, View } from 'react-native';
import { ChevronDown, ChevronRight, ChevronUp } from 'lucide-react-native';
import { ArenaButton } from './ArenaKit';
import { WorkspaceLink, WorkspaceRow, arenaInputStyle } from './WorkspaceKit';
import { ARENA_BAND } from './ArenaBandHeader';
import { GameArt } from '../games/gameArt';
import PressableScale from '../ui/PressableScale';
import Icon from '../ui/Icon';
import { arenaBoard as C, arenaType } from '../../theme/arenaTheme';
import { CORNER, fonts } from '../../theme/theme';
import { copyFor, type Panel, type Task } from '../../../../shared/competition/workspace';
import { formatInviteCode } from '../../../../shared/competition/labels';

const DISCOVER = 'Découvrir une compétition';
const SCHOOLS = 'Parcourir une école';
const ACTIVITY = 'Mon activité';
/** Sections after the events, in reading order; any other (requests, moderation) follows. */
const ORDER = [ACTIVITY, 'Mes équipes', 'Mon école', 'Organiser'];

/** A navy card that opens another page. */
export function DoorCard({ art, title, onPress, testID }: { art: string; title: string; onPress: () => void; testID?: string }) {
  return (
    <PressableScale
      testID={testID}
      onPress={onPress}
      pressedScale={0.98}
      accessibilityRole="button"
      accessibilityLabel={title}
      style={{ flexDirection: 'row', alignItems: 'center', gap: 14, minHeight: 88, padding: 16, borderRadius: CORNER, backgroundColor: ARENA_BAND.navy }}
    >
      <GameArt gameId={art} size={52} />
      <Text style={{ flex: 1, fontFamily: fonts.semibold, fontSize: 17, lineHeight: 23, color: ARENA_BAND.text }}>{title}</Text>
      <Icon as={ChevronRight} color={ARENA_BAND.gold} size="md" />
    </PressableScale>
  );
}

const Heading = ({ children }: { children: string }) => (
  <Text accessibilityRole="header" style={[arenaType.title, { color: C.ink }]}>{children}</Text>
);

export default function CompetitionsHome({
  panels, ht, inviteCode, schools, failed, onRetry, onOpen, renderTask, department, onDepartment,
}: {
  panels: Panel[];
  ht: boolean;
  inviteCode?: string | null;
  schools: Array<{ key: string; name: string }>;
  /** Part of the event list did not load: the empty state offers a retry. */
  failed: boolean;
  onRetry: () => void;
  onOpen: (path: string) => void;
  renderTask: (task: Task) => React.ReactNode;
  /** The applied department filter. */
  department: string;
  onDepartment: (value: string) => void;
}) {
  const t = (fr: string, creole: string) => (ht ? creole : fr);
  const [searching, setSearching] = useState(false);
  const [query, setQuery] = useState('');
  const [typedDepartment, setTypedDepartment] = useState(department);

  const events = panels.find((p) => p.title[0] === DISCOVER)?.links ?? [];
  const rank = (p: Panel) => { const i = ORDER.indexOf(p.title[0]); return i < 0 ? ORDER.length : i; };
  // The code only shows while the builder says it is useful (its one paragraph).
  const showCode = !!inviteCode && !!panels.find((p) => p.title[0] === ACTIVITY)?.paragraphs?.length;
  const sections = panels
    .filter((p) => p.title[0] !== DISCOVER && p.title[0] !== SCHOOLS)
    .filter((p) => p.rows?.length || p.links?.length || p.tasks?.length || (p.title[0] === ACTIVITY && showCode))
    .sort((a, b) => rank(a) - rank(b));
  const needle = query.trim().toLowerCase();
  const found = needle ? schools.filter((s) => s.name.toLowerCase().includes(needle)).slice(0, 6) : [];

  return (
    <View style={{ gap: 24 }}>
      {events.length ? (
        <View testID="competitions-events" style={{ gap: 10 }}>
          <Heading>{t('Événements', 'Evènman')}</Heading>
          {events.map((link) => (
            <WorkspaceLink key={link.path} label={copyFor(link.label, ht)} tone={C.surface} onPress={() => onOpen(link.path)} />
          ))}
        </View>
      ) : (
        <View testID="competitions-empty" style={{ alignItems: 'center', gap: 12, paddingVertical: 28, paddingHorizontal: 16, borderRadius: CORNER, backgroundColor: C.surface }}>
          <GameArt gameId="arena-live" size={64} />
          <Text style={[arenaType.name, { color: C.ink, textAlign: 'center' }]}>
            {failed
              ? t('Les événements n’ont pas tous chargé', 'Tout evènman yo pa chaje')
              : t('Pas d’événement pour le moment', 'Pa gen evènman pou kounye a')}
          </Text>
          {failed ? <ArenaButton variant="choice" label={t('Réessayer', 'Eseye ankò')} onPress={onRetry} /> : null}
        </View>
      )}

      {sections.map((panel) => (
        <View key={panel.title[0]} style={{ gap: 10 }}>
          <Heading>{copyFor(panel.title, ht)}</Heading>
          {panel.title[0] === ACTIVITY && showCode ? (
            <View accessible style={{ gap: 2, padding: 14, borderRadius: CORNER, backgroundColor: C.surface }}>
              <Text style={[arenaType.label, { color: C.muted }]}>{t('Mon code d’invitation', 'Kòd envitasyon mwen')}</Text>
              <Text selectable style={[arenaType.title, { color: C.ink, fontVariant: ['tabular-nums'] }]}>{formatInviteCode(inviteCode!)}</Text>
            </View>
          ) : null}
          {panel.rows?.map((row, i) => (
            <View key={i} style={{ padding: 14, borderRadius: CORNER, backgroundColor: C.surface }}>
              <WorkspaceRow row={row} ht={ht} />
            </View>
          ))}
          {panel.links?.map((link) => (
            <WorkspaceLink key={link.path} label={copyFor(link.label, ht)} tone={C.surface} onPress={() => onOpen(link.path)} />
          ))}
          {panel.tasks?.map((task) => renderTask(task))}
        </View>
      ))}

      <View style={{ gap: 10 }}>
        <PressableScale
          testID="competitions-search"
          onPress={() => setSearching((v) => !v)}
          pressedScale={0.98}
          accessibilityRole="button"
          accessibilityState={{ expanded: searching }}
          style={{ flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 56, paddingHorizontal: 14, borderRadius: CORNER, backgroundColor: C.surface }}
        >
          <Text style={{ flex: 1, fontFamily: fonts.medium, fontSize: 15, color: C.ink }}>{t('Chercher une école', 'Chèche yon lekòl')}</Text>
          <Icon as={searching ? ChevronUp : ChevronDown} color={C.muted} size="sm" />
        </PressableScale>
        {searching ? (
          <>
            <TextInput
              accessibilityLabel={t('Nom de l’école', 'Non lekòl la')}
              placeholder={t('Nom de l’école', 'Non lekòl la')}
              placeholderTextColor={C.muted}
              value={query}
              onChangeText={setQuery}
              autoCorrect={false}
              style={arenaInputStyle}
            />
            {found.map((s) => (
              <WorkspaceLink key={s.key} label={s.name} tone={C.surface} onPress={() => onOpen(`/arena/ecoles/${encodeURIComponent(s.key)}`)} />
            ))}
            <TextInput
              accessibilityLabel={t('Département', 'Depatman')}
              placeholder={t('Département', 'Depatman')}
              placeholderTextColor={C.muted}
              value={typedDepartment}
              onChangeText={setTypedDepartment}
              autoCorrect={false}
              returnKeyType="search"
              onSubmitEditing={() => onDepartment(typedDepartment.trim())}
              style={arenaInputStyle}
            />
            <ArenaButton variant="choice" label={t('Filtrer les événements', 'Filtre evènman yo')} onPress={() => onDepartment(typedDepartment.trim())} />
          </>
        ) : null}
      </View>
    </View>
  );
}
