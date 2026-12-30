/**
 * TournoisCreateForm — the native "new tournament" page (Ted, TF 2026-12-30:
 * "a premium dedicated page … set templates, designs, so each tournament can
 * have a unique identity"). A poster that fills in as you type, a rail of
 * templates that set everything, then one row per setting; a row opens a sheet.
 *
 * Every web option is here (src/pages/tournois/TournoisCreate.tsx). The body is
 * built by shared/tournois/creationInput (the same mapping the web uses) and
 * checked with the server's own validator before any request; the end date is
 * the server's buildSchedule. TournoisPinCard is what the organiser sees after
 * creating a private or unlisted room.
 */
import React, { useEffect, useRef, useState } from 'react';
import { KeyboardAvoidingView, Platform, Pressable, ScrollView, Share, Switch, Text, TextInput, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { setStatusBarStyle } from 'expo-status-bar';
import { Check, ChevronRight, X } from 'lucide-react-native';
import { ArenaButton, ArenaPanel, ARENA_GUTTER } from './ArenaKit';
import TournamentPoster, { useTemplateFill } from './TournamentPoster';
import TournamentDateSheet, { clock } from './TournamentDateSheet';
import ProfileOptionSheet, { type SheetOption } from '../profile/ProfileOptionSheet';
import PressableScale from '../ui/PressableScale';
import AppIcon from '../ui/Icon';
import SectionTitle from '../ui/SectionTitle';
import { gameArtSpec, gameMotif } from '../games/gameArt';
import { arenaBoard as C, arenaType } from '../../theme/arenaTheme';
import { TRIVIA_CATEGORIES } from '../../data/triviaData';
import {
  LIMITS,
  SECONDS_PER_QUESTION,
  formatPin,
  type TeamRule,
  type TournamentFormat,
  type Visibility,
} from '../../../../shared/tournois/config';
import {
  CREATION_CHOICES,
  defaultDraft,
  type TournamentDraft,
} from '../../../../shared/tournois/creationInput';
import { TOURNAMENT_TEMPLATES, templateFor, type TournamentTemplate } from '../../../../shared/tournois/themes';
import { buildSchedule } from '../../../../shared/tournois/schedule';
import { checkCreation, formatLabel, shareUrl } from '../../services/tournoisService';
import { CORNER, fonts, useTheme } from '../../theme/theme';

type T = (fr: string, ht: string) => string;

/** "In ten minutes", measured when the creation is sent. */
export const SOON_MS = 10 * 60_000;

const DAYS = [
  ['dim.', 'lun.', 'mar.', 'mer.', 'jeu.', 'ven.', 'sam.'],
  ['dim', 'len', 'mad', 'mèk', 'jed', 'van', 'sam'],
];
const MONTHS = [
  ['janv.', 'févr.', 'mars', 'avr.', 'mai', 'juin', 'juil.', 'août', 'sept.', 'oct.', 'nov.', 'déc.'],
  ['janv', 'fevriye', 'mas', 'avril', 'me', 'jen', 'jiyè', 'out', 'sept', 'okt', 'nov', 'des'],
];

/** "ven. 2 janv." on the device's own calendar. */
export function dayLabel(ms: number, ht: boolean): string {
  const d = new Date(ms);
  const l = ht ? 1 : 0;
  return `${DAYS[l][d.getDay()]} ${d.getDate()} ${MONTHS[l][d.getMonth()]}`;
}
type SheetId =
  | 'format' | 'categories' | 'count' | 'window' | 'rounds'
  | 'roundHours' | 'players' | 'teamRule' | 'teamSize' | 'visibility';

type Sheet = {
  grid?: boolean;
  title: string;
  options: SheetOption[];
  value: string[];
  max?: number;
  next?: (first: string) => { title: string; options: SheetOption[]; value: string[]; grid?: boolean } | null;
  save: (keys: string[]) => void;
};

function Row({
  label,
  value,
  onPress,
  error,
  first,
  testID,
}: {
  label: string;
  value: string;
  onPress: () => void;
  error?: string | null;
  first?: boolean;
  testID: string;
}) {
  return (
    <Pressable testID={testID} onPress={onPress} accessibilityRole="button" accessibilityLabel={value ? `${label}, ${value}` : label}>
      {({ pressed }) => (
        <View style={{ paddingHorizontal: 14, paddingVertical: 8, minHeight: 52, justifyContent: 'center', borderTopWidth: first ? 0 : 1, borderTopColor: C.bg, opacity: pressed ? 0.6 : 1 }}>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 12 }}>
            <Text style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: C.ink }}>{label}</Text>
            <Text numberOfLines={1} ellipsizeMode="tail" style={{ flex: 1, textAlign: 'right', fontFamily: fonts.semibold, fontSize: 15, lineHeight: 20, color: C.ink }}>{value}</Text>
            <AppIcon as={ChevronRight} color={C.muted} size="sm" />
          </View>
          {error ? <Text accessibilityRole="alert" style={{ marginTop: 4, fontFamily: fonts.regular, fontSize: 13, color: C.danger }}>{error}</Text> : null}
        </View>
      )}
    </Pressable>
  );
}

function Group({ title, children }: { title: string; children: React.ReactNode }) {
  return (
    <View>
      <SectionTitle title={title} style={{ marginTop: 20 }} />
      <View style={{ borderRadius: CORNER, overflow: 'hidden', backgroundColor: C.surface }}>{children}</View>
    </View>
  );
}

/** The unfinished creation, so closing the page loses nothing. */
export type CreationMemory = {
  current: {
    draft: TournamentDraft;
    startsAt: number | null;
    pending: TournamentDraft | null;
    touched?: Array<keyof TournamentDraft>;
  } | null;
};

export default function TournoisCreateForm({
  ht,
  busy,
  serverFields,
  error,
  onSubmit,
  onClose,
  keep,
  onEdit,
  now = Date.now,
}: {
  ht: boolean;
  busy: boolean;
  /** Fields the API refused (`invalid` + `fields`), shown like local errors. */
  serverFields?: string[];
  /** A request failure, already worded. */
  error?: string | null;
  /** Resolves true once the tournament exists. */
  onSubmit: (draft: TournamentDraft) => Promise<boolean>;
  onClose: () => void;
  keep?: CreationMemory;
  /** Something changed: a past failure no longer describes the page. */
  onEdit?: () => void;
  now?: () => number;
}) {
  const t: T = (fr, creole) => (ht ? creole : fr);
  const insets = useSafeAreaInsets();
  const { isDark } = useTheme();
  // The landing's navy band asks for light status text; this page is not on it.
  useEffect(() => {
    setStatusBarStyle(isDark ? 'light' : 'dark');
  }, [isDark]);
  const [more, setMore] = useState(false);
  const [draft, setDraft] = useState<TournamentDraft>(() => keep?.current?.draft ?? {
    ...defaultDraft(now()),
    ...TOURNAMENT_TEMPLATES[0].preset,
    theme: TOURNAMENT_TEMPLATES[0].id,
  });
  /** null = in ten minutes. */
  const [startsAt, setStartsAt] = useState<number | null>(keep?.current?.startsAt ?? null);
  const [sheet, setSheet] = useState<SheetId | null>(null);
  const [when, setWhen] = useState(false);
  const [tried, setTried] = useState(false);
  /**
   * The exact draft of an unconfirmed submission: a retry after a lost
   * receipt resends it unchanged (same operation id), any edit drops it.
   */
  const pending = useRef<TournamentDraft | null>(keep?.current?.pending ?? null);
  /** Settings the organiser chose by hand; a template leaves them alone. */
  const touched = useRef(new Set<keyof TournamentDraft>(keep?.current?.touched));
  if (keep) keep.current = { draft, startsAt, pending: pending.current, touched: [...touched.current] };
  const page = useRef<ScrollView>(null);
  const nameField = useRef<TextInput>(null);
  const nameTop = useRef(0);
  // The server refused it, so nothing was created: the next tap builds anew.
  useEffect(() => {
    if (!serverFields?.length) return;
    pending.current = null;
    if (keep?.current) keep.current.pending = null;
  }, [serverFields, keep]);

  const edit = (patch: Partial<TournamentDraft>) => {
    pending.current = null;
    onEdit?.();
    setDraft((d) => ({ ...d, ...patch }));
  };
  /** An edit from a settings row. */
  const set = (patch: Partial<TournamentDraft>, ...kept: Array<keyof TournamentDraft>) => {
    kept.forEach((k) => touched.current.add(k));
    edit(patch);
  };
  /**
   * A template sets the look and how it plays; the name, the date and every
   * setting picked by hand stay yours.
   */
  const pick = (template: TournamentTemplate) => {
    const next: Partial<TournamentDraft> = { ...template.preset };
    touched.current.forEach((k) => delete next[k]);
    const format = next.format ?? draft.format;
    const count = next.questionCount ?? draft.questionCount;
    const roundHours = next.roundHours ?? draft.roundHours;
    edit({
      ...next,
      questionCount: format !== 'live' ? Math.min(count, LIMITS.roundQuestions.max) : count,
      roundHours: format === 'bracket' ? Math.min(roundHours, LIMITS.bracketRoundHours.max) : roundHours,
      theme: template.id,
    });
  };

  const template = templateFor(draft);
  const full: TournamentDraft = { ...draft, startsAt: startsAt ?? now() + SOON_MS };
  const verdict = checkCreation(full, now());
  const bad = new Set([...(verdict.ok ? [] : verdict.errors), ...(serverFields || [])]);
  // The end date does not wait for a name.
  const timing = verdict.ok ? verdict : checkCreation({ ...full, title: 'Aperçu' }, now());
  const endsAt = timing.ok && draft.format !== 'live' ? buildSchedule(timing.config).endsAt : null;

  const errorFor = (field: string): string | null => {
    // A chosen time that has passed says so without waiting for a tap.
    const late = field === 'startsAt' && startsAt !== null;
    if (!bad.has(field) || (!tried && !late && !serverFields?.includes(field))) return null;
    switch (field) {
      case 'title':
        return t(`Donne un nom (${LIMITS.titleMin} à ${LIMITS.titleMax} lettres).`, `Bay yon non (${LIMITS.titleMin} a ${LIMITS.titleMax} lèt).`);
      case 'categories':
        return t('Choisis au moins un thème.', 'Chwazi omwen yon tèm.');
      case 'startsAt':
        return t('Choisis une date à venir.', 'Chwazi yon dat ki poko pase.');
      default:
        return t('Choisis une autre valeur.', 'Chwazi yon lòt valè.');
    }
  };

  const submit = async () => {
    setTried(true);
    // "In ten minutes" counts from this tap, not from the last redraw.
    const full: TournamentDraft = { ...draft, startsAt: startsAt ?? now() + SOON_MS };
    const verdict = checkCreation(full, now());
    // A missing name is shown where it is typed, not beside the button.
    if (!pending.current && !verdict.ok && verdict.errors.includes('title')) {
      page.current?.scrollTo({ y: nameTop.current, animated: true });
      nameField.current?.focus();
    }
    if ((!pending.current && !verdict.ok) || busy) return;
    pending.current ??= full;
    if (keep) keep.current = { draft, startsAt, pending: pending.current, touched: [...touched.current] };
    if (await onSubmit(pending.current)) {
      pending.current = null;
      if (keep) keep.current = null;
    }
  };

  const hours = (h: number) =>
    h % 168 === 0
      ? t(`${h / 168} semaine${h > 168 ? 's' : ''}`, `${h / 168} semèn`)
      : h % 24 === 0
        ? t(`${h / 24} jour${h > 24 ? 's' : ''}`, `${h / 24} jou`)
        : t(`${h} heure${h > 1 ? 's' : ''}`, `${h} èdtan`);
  const categoryName = (id: string) => {
    const c = TRIVIA_CATEGORIES.find((x) => x.id === id);
    return c ? (ht ? c.nameHt : c.name) : id;
  };
  // One theme by name; several as a count, so the row never cuts a name off.
  const categoryValue =
    draft.categories.length > 1
      ? t(`${draft.categories.length} thèmes choisis`, `${draft.categories.length} tèm chwazi`)
      : draft.categories.length
        ? categoryName(draft.categories[0])
        : t('Aucun', 'Okenn');
  const teamName: Record<TeamRule, string> = {
    solo: t('Chacun pour soi', 'Chak moun pou tèt li'),
    school: t('École contre école', 'Lekòl kont lekòl'),
    grade: t('Classe contre classe', 'Klas kont klas'),
    class: t('Classe vérifiée', 'Klas verifye'),
  };
  const visibilityName: Record<Visibility, string> = {
    public: t('Public', 'Piblik'),
    unlisted: t('Non listé', 'Pa nan lis'),
    private: t('Privé (PIN)', 'Prive (PIN)'),
  };
  const startLabel =
    startsAt === null ? t('Dans 10 min', 'Nan 10 minit') : `${dayLabel(startsAt, ht)}, ${clock(startsAt)}`;
  const bracket = draft.format === 'bracket';
  const roundHours = bracket ? Math.min(draft.roundHours, LIMITS.bracketRoundHours.max) : draft.roundHours;

  const num = (values: readonly number[], label: (n: number) => string): SheetOption[] =>
    values.map((n) => ({ key: String(n), label: label(n) }));
  const buildSheet = (id: SheetId): Sheet => {
    switch (id) {
      case 'format':
        return {
          title: t('Format', 'Fòma'),
          options: ([
            ['live', t('Tous en même temps', 'Tout moun an menm tan')],
            ['window', t('Chacun quand il veut', 'Chak moun lè li vle')],
            ['rounds', t('Les points s’additionnent', 'Pwen yo adisyone')],
            ['bracket', t('Des duels, le gagnant avance', 'Dyèl, moun ki genyen an avanse')],
          ] as Array<[TournamentFormat, string]>).map(([key, sub]) => ({ key, sub, label: formatLabel(key, ht) })),
          value: [draft.format],
          save: ([format]) =>
            set({
              format: format as TournamentFormat,
              // Live allows 30 questions, the other formats 20.
              questionCount: format !== 'live' ? Math.min(draft.questionCount, LIMITS.roundQuestions.max) : draft.questionCount,
              roundHours: format === 'bracket' ? Math.min(draft.roundHours, 48) : draft.roundHours,
            }, 'format'),
        };
      case 'categories':
        return {
          title: t('Thèmes des questions', 'Tèm kesyon yo'),
          options: TRIVIA_CATEGORIES.map((c) => ({ key: c.id, label: ht ? c.nameHt : c.name })),
          value: draft.categories,
          max: LIMITS.categoriesMax,
          save: (categories) => set({ categories }, 'categories'),
        };
      case 'count':
        return {
          grid: true,
          title: draft.format === 'live' ? t('Nombre de questions', 'Kantite kesyon') : bracket ? t('Questions par tour', 'Kesyon pa tou') : t('Questions par manche', 'Kesyon pa manch'),
          options: num(draft.format === 'live' ? CREATION_CHOICES.liveQuestionCounts : CREATION_CHOICES.roundQuestionCounts, String),
          value: [String(draft.questionCount)],
          next: () => ({
            grid: true,
            title: t('Temps par question', 'Tan pa kesyon'),
            options: num(SECONDS_PER_QUESTION, (n) => `${n} s`),
            value: [String(draft.secondsPerQuestion)],
          }),
          save: ([n, sec]) => set({ questionCount: Number(n), ...(sec ? { secondsPerQuestion: Number(sec) } : {}) }, 'questionCount', 'secondsPerQuestion'),
        };
      case 'window':
        return {
          title: t('Ouvert pendant', 'Louvri pandan'),
          options: num(CREATION_CHOICES.windowHours, hours),
          value: [String(draft.windowHours)],
          save: ([n]) => set({ windowHours: Number(n) }, 'windowHours'),
        };
      case 'rounds':
        return {
          grid: true,
          title: t('Nombre de manches', 'Kantite manch'),
          options: num(CREATION_CHOICES.roundCounts, String),
          value: [String(draft.roundCount)],
          save: ([n]) => set({ roundCount: Number(n) }, 'roundCount'),
        };
      case 'roundHours':
        return {
          title: bracket ? t('Durée de chaque tour', 'Dire chak tou') : t('Durée de chaque manche', 'Dire chak manch'),
          options: num(bracket ? CREATION_CHOICES.bracketRoundHours : CREATION_CHOICES.roundHours, hours),
          value: [String(roundHours)],
          save: ([n]) => set({ roundHours: Number(n) }, 'roundHours'),
        };
      case 'players':
        return {
          grid: true,
          title: t('Joueurs maximum', 'Maksimòm jwè'),
          options: num(CREATION_CHOICES.bracketPlayers, String),
          value: [String(draft.maxPlayers)],
          save: ([n]) => set({ maxPlayers: Number(n) }, 'maxPlayers'),
        };
      case 'teamRule':
        return {
          title: t('Qui affronte qui ?', 'Kiyès kont kiyès ?'),
          options: (Object.keys(teamName) as TeamRule[]).map((key) => ({ key, label: teamName[key] })),
          value: [draft.teamRule],
          save: ([rule]) => edit({ teamRule: rule as TeamRule }),
        };
      case 'teamSize':
        return {
          title: t('Joueurs comptés par équipe', 'Jwè ki konte pa ekip'),
          options: num(CREATION_CHOICES.teamSizes, (n) => t(`${n} meilleurs`, `${n} pi bon`)),
          value: [String(draft.teamSize)],
          save: ([n]) => edit({ teamSize: Number(n) }),
        };
      case 'visibility':
        return {
          title: t('Qui peut le voir ?', 'Kiyès ki ka wè l ?'),
          options: [
            { key: 'public', label: visibilityName.public, sub: t('Listé dans Tournois', 'Parèt nan Tounwa') },
            { key: 'unlisted', label: visibilityName.unlisted, sub: t('Avec le lien ou le PIN', 'Ak lyen an oswa PIN nan') },
            { key: 'private', label: visibilityName.private, sub: t('Seulement les joueurs inscrits', 'Sèlman jwè ki enskri') },
          ],
          value: [draft.visibility],
          save: ([v]) => edit({ visibility: v as Visibility }),
        };
    }
  };
  const open = sheet ? buildSheet(sheet) : null;
  const titleError = errorFor('title');
  const fill = useTemplateFill(template);
  // The finale is black and gold; on a dark page its black needs the gold.
  const gold = isDark && template.id === 'finale';
  const accent = gold ? template.accent : fill;
  const onAccent = gold ? '#17171B' : '#FFFFFF';
  const moreOpen = more || draft.teamRule !== 'solo' || !draft.creatorPlays || !!draft.description || !!errorFor('description');

  return (
    <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : 'height'} style={{ flex: 1, backgroundColor: C.bg, paddingTop: insets.top }}>
      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 50, paddingHorizontal: ARENA_GUTTER - 12 }}>
        <PressableScale
          testID="tournois-create-close"
          onPress={onClose}
          pressedScale={0.94}
          accessibilityRole="button"
          accessibilityLabel={t('Fermer', 'Fèmen')}
          style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center' }}
        >
          <AppIcon as={X} color={C.ink} size="lg" />
        </PressableScale>
        <Text accessibilityRole="header" style={{ fontFamily: fonts.semibold, fontSize: 17, lineHeight: 22, color: C.ink }}>
          {t('Nouveau tournoi', 'Nouvo tounwa')}
        </Text>
      </View>

      <ScrollView
        ref={page}
        keyboardShouldPersistTaps="handled"
        keyboardDismissMode="on-drag"
        contentContainerStyle={{ paddingHorizontal: ARENA_GUTTER, paddingTop: 4, paddingBottom: 24 }}
      >
        <TournamentPoster
          testID="tournois-poster"
          template={template}
          title={draft.title.trim() || t('Ton tournoi', 'Tounwa ou')}
          lines={[
            t(`${formatLabel(draft.format, ht)} / ${draft.questionCount} questions / ${draft.secondsPerQuestion} s`, `${formatLabel(draft.format, ht)} / ${draft.questionCount} kesyon / ${draft.secondsPerQuestion} s`),
            [startLabel, endsAt ? t(`jusqu’au ${dayLabel(endsAt, ht)}`, `jiska ${dayLabel(endsAt, ht)}`) : ''].filter(Boolean).join(', '),
          ]}
        />

        <View onLayout={(e) => { nameTop.current = e.nativeEvent.layout.y; }} />
        <SectionTitle title={t('Nom du tournoi', 'Non tounwa a')} style={{ marginTop: 20 }} />
        <TextInput
          ref={nameField}
          accessibilityLabel={t('Nom du tournoi', 'Non tounwa a')}
          placeholder={t(`Ex. ${template.example[0]}`, `Egz. ${template.example[1]}`)}
          placeholderTextColor={C.muted}
          value={draft.title}
          onChangeText={(title) => edit({ title })}
          maxLength={LIMITS.titleMax}
          returnKeyType="done"
          selectionColor={isDark ? template.accent : fill}
          style={{ minHeight: 52, paddingHorizontal: 14, borderRadius: CORNER, backgroundColor: C.surface, fontFamily: draft.title ? fonts.semibold : fonts.regular, fontSize: 17, color: C.ink }}
        />
        {titleError ? <Text accessibilityRole="alert" style={{ marginTop: 6, fontFamily: fonts.regular, fontSize: 13, color: C.danger }}>{titleError}</Text> : null}

        <SectionTitle title={t('Modèle', 'Modèl')} style={{ marginTop: 20 }} />
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', rowGap: 10 }}>
          {TOURNAMENT_TEMPLATES.map((tpl) => {
            const on = tpl.id === template.id;
            const Motif = gameMotif(tpl.art);
            return (
              <PressableScale
                key={tpl.id}
                testID={`tournois-template-${tpl.id}`}
                onPress={() => pick(tpl)}
                pressedScale={0.96}
                accessibilityRole="button"
                accessibilityState={{ selected: on }}
                accessibilityLabel={ht ? tpl.name[1] : tpl.name[0]}
                style={{ width: '31.5%', gap: 6 }}
              >
                <View style={{ height: 68, borderRadius: CORNER, backgroundColor: isDark ? tpl.raised : tpl.bg, alignItems: 'center', justifyContent: 'center' }}>
                  <Motif size={56} tone={gameArtSpec(tpl.art).tone} />
                  {on ? (
                    <View style={{ position: 'absolute', top: 6, right: 6, width: 18, height: 18, borderRadius: 9, backgroundColor: '#FFFFFF', alignItems: 'center', justifyContent: 'center' }}>
                      <Check size={12} strokeWidth={3} color={tpl.bg} />
                    </View>
                  ) : null}
                </View>
                <Text numberOfLines={1} adjustsFontSizeToFit minimumFontScale={0.85} style={{ textAlign: 'center', fontFamily: on ? fonts.semibold : fonts.regular, fontSize: 13, lineHeight: 18, color: on ? C.ink : C.muted }}>
                  {ht ? tpl.name[1] : tpl.name[0]}
                </Text>
              </PressableScale>
            );
          })}
        </View>

        <Group title={t('Réglages', 'Reglaj')}>
          <Row first testID="tournois-row-format" label={t('Format', 'Fòma')} value={formatLabel(draft.format, ht)} onPress={() => setSheet('format')} />
          <Row testID="tournois-row-categories" label={t('Thèmes', 'Tèm')} value={categoryValue} error={errorFor('categories')} onPress={() => setSheet('categories')} />
          <Row testID="tournois-row-count" label={t('Questions', 'Kesyon')} value={`${draft.questionCount} / ${draft.secondsPerQuestion} s`} error={errorFor('questionCount')} onPress={() => setSheet('count')} />
          <Row testID="tournois-row-start" label={t('Début', 'Kòmansman')} value={startLabel} error={errorFor('startsAt')} onPress={() => setWhen(true)} />
          {draft.format === 'window' ? (
            <Row testID="tournois-row-window" label={t('Ouvert pendant', 'Louvri pandan')} value={hours(draft.windowHours)} onPress={() => setSheet('window')} />
          ) : null}
          {draft.format === 'rounds' ? (
            <Row testID="tournois-row-rounds" label={t('Manches', 'Manch')} value={String(draft.roundCount)} onPress={() => setSheet('rounds')} />
          ) : null}
          {draft.format === 'rounds' || bracket ? (
            <Row testID="tournois-row-roundHours" label={bracket ? t('Durée d’un tour', 'Dire yon tou') : t('Durée d’une manche', 'Dire yon manch')} value={hours(roundHours)} onPress={() => setSheet('roundHours')} />
          ) : null}
          {bracket ? (
            <Row testID="tournois-row-players" label={t('Joueurs maximum', 'Maksimòm jwè')} value={String(draft.maxPlayers)} onPress={() => setSheet('players')} />
          ) : null}
          <Row testID="tournois-row-visibility" label={t('Visibilité', 'Vizibilite')} value={visibilityName[draft.visibility]} onPress={() => setSheet('visibility')} />
          {!moreOpen ? (
            <Row testID="tournois-row-more" label={t('Plus d’options', 'Plis opsyon')} value="" onPress={() => setMore(true)} />
          ) : (
            <>
              {!bracket ? (
                <Row testID="tournois-row-teamRule" label={t('Mode', 'Mòd')} value={teamName[draft.teamRule]} onPress={() => setSheet('teamRule')} />
              ) : null}
              {!bracket && draft.teamRule !== 'solo' ? (
                <Row testID="tournois-row-teamSize" label={t('Comptés par équipe', 'Konte pa ekip')} value={t(`${draft.teamSize} meilleurs`, `${draft.teamSize} pi bon`)} onPress={() => setSheet('teamSize')} />
              ) : null}
              <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 52, paddingHorizontal: 14, borderTopWidth: 1, borderTopColor: C.bg }}>
                <Text style={{ flex: 1, fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: C.ink }}>{t('Je joue aussi', 'M ap jwe tou')}</Text>
                {/* The iOS switch reports a smaller box than it draws; hold its height. */}
                <View style={{ height: 31, justifyContent: 'center' }}>
                  <Switch
                    testID="tournois-plays"
                    accessibilityLabel={t('Je joue aussi', 'M ap jwe tou')}
                    value={draft.creatorPlays}
                    trackColor={{ true: isDark ? '#3D7BF2' : '#142440' }}
                    onValueChange={(creatorPlays) => set({ creatorPlays }, 'creatorPlays')}
                  />
                </View>
              </View>
              <TextInput
                accessibilityLabel={t('Message aux joueurs', 'Mesaj pou jwè yo')}
                placeholder={t('Message aux joueurs (facultatif)', 'Mesaj pou jwè yo (si ou vle)')}
                placeholderTextColor={C.muted}
                value={draft.description}
                onChangeText={(description) => edit({ description })}
                maxLength={LIMITS.descriptionMax}
                multiline
                returnKeyType="done"
                submitBehavior="blurAndSubmit"
                // It is the last field: bring it above the keyboard.
                onFocus={() => setTimeout(() => page.current?.scrollToEnd({ animated: true }), 250)}
                style={{ minHeight: 52, paddingHorizontal: 14, paddingTop: 16, paddingBottom: 12, borderTopWidth: 1, borderTopColor: C.bg, fontFamily: fonts.regular, fontSize: 15, color: C.ink }}
              />
            </>
          )}
        </Group>
      </ScrollView>

      <View style={{ paddingHorizontal: ARENA_GUTTER, paddingTop: 10, paddingBottom: Math.max(16, insets.bottom), gap: 8, borderTopWidth: 1, borderTopColor: C.surface }}>
        {error || (tried && [...bad].some((f) => f !== 'title')) ? (
          <Text accessibilityRole="alert" style={{ fontFamily: fonts.regular, fontSize: 13, color: C.danger, textAlign: 'center' }}>
            {error || errorFor([...bad].find((f) => f !== 'title') as string) || t('Vérifie les champs signalés.', 'Verifye chan ki make yo.')}
          </Text>
        ) : null}
        <PressableScale
          testID="tournois-submit"
          onPress={() => {
            void submit();
          }}
          disabled={busy}
          pressedScale={0.98}
          accessibilityRole="button"
          accessibilityState={{ busy }}
          style={{ minHeight: 52, borderRadius: CORNER, alignItems: 'center', justifyContent: 'center', backgroundColor: accent, opacity: busy ? 0.7 : 1 }}
        >
          <Text style={{ fontFamily: fonts.semibold, fontSize: 17, color: onAccent }}>
            {busy ? t('Création…', 'Ap kreye…') : t('Créer le tournoi', 'Kreye tounwa a')}
          </Text>
        </PressableScale>
      </View>

      <ProfileOptionSheet
        visible={!!open}
        title={open?.title ?? ''}
        options={open?.options ?? []}
        value={open?.value ?? []}
        max={open?.max}
        grid={open?.grid}
        next={open?.next}
        isCreole={ht}
        onSave={(keys) => open?.save(keys)}
        onClose={() => setSheet(null)}
      />
      <TournamentDateSheet
        visible={when}
        value={startsAt}
        ht={ht}
        accent={accent}
        onAccent={onAccent}
        now={now}
        dayLabel={dayLabel}
        onSave={(ms) => {
          pending.current = null;
          onEdit?.();
          setStartsAt(ms);
        }}
        onClose={() => setWhen(false)}
      />
    </KeyboardAvoidingView>
  );
}

/** After creating a private or unlisted room: the PIN, big, with copy/share. */
export function TournoisPinCard({
  tid,
  pin,
  title,
  visibility,
  ht,
}: {
  tid: string;
  pin: string;
  title: string;
  visibility: Visibility;
  ht: boolean;
}) {
  const t: T = (fr, creole) => (ht ? creole : fr);
  const link = shareUrl({ id: tid, pin, visibility });
  const spoken = pin.split('').join(' ');
  return (
    <ArenaPanel style={{ gap: 12 }}>
      <Text accessibilityRole="header" style={[arenaType.title, { color: C.ink }]}>
        {visibility === 'private'
          ? t('Salle privée créée', 'Sal prive a kreye')
          : t('Tournoi non listé créé', 'Tounwa ki pa nan lis la kreye')}
      </Text>
      <Text style={[arenaType.label, { color: C.inkSoft }]}>
        {t('PIN du tournoi', 'PIN tounwa a')}
      </Text>
      <Text
        selectable
        testID="tournament-pin"
        accessibilityLabel={`PIN ${spoken}`}
        maxFontSizeMultiplier={1.3}
        style={[arenaType.score, { color: C.gold, textAlign: 'center' }]}
      >
        {formatPin(pin)}
      </Text>
      <Text selectable style={[arenaType.status, { color: C.signal }]}>
        {link}
      </Text>
      <ArenaButton
        label={t('Copier ou partager le PIN', 'Kopye oswa pataje PIN nan')}
        accessibilityHint={t(
          'Ouvre le menu de partage, qui permet aussi de copier.',
          'Louvri meni pataj la, ki pèmèt kopye tou.',
        )}
        onPress={() => {
          void Share.share({ message: pin });
        }}
      />
      <ArenaButton
        variant="secondary"
        label={t('Partager le lien d’invitation', 'Pataje lyen envitasyon an')}
        onPress={() => {
          void Share.share({
            message: t(
              `Rejoins mon tournoi « ${title} » avec le PIN ${formatPin(pin)} : ${link}`,
              `Vin jwe nan tounwa mwen "${title}" ak PIN ${formatPin(pin)} : ${link}`,
            ),
          });
        }}
      />
    </ArenaPanel>
  );
}
