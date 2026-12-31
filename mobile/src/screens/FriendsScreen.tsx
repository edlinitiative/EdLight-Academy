/**
 * FriendsScreen — "Mes amis" (Ted, 2026-12-29: friends on the platform, seen
 * from the profile and a header icon, contacts import + suggestions like Tikèm).
 *
 * Order: requests to answer first (they wait on you), then add a friend (code
 * field + your code to share), contacts, your friends with "Défier", the
 * suggestions, and the requests you sent. Real data only: an empty section is
 * hidden, except the friend list, whose empty state is the page's one focal
 * illustration with one action (share your code).
 *
 * Privacy (minors): a student is added by an exact code or from a suggestion
 * the server already filtered (api/_lib/friends.ts). Rows show alias + avatar
 * + school only.
 */
import React, { useState } from 'react';
import { View, Text, ScrollView, TextInput, Alert, RefreshControl, ActivityIndicator, ActionSheetIOS, Platform, Linking } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Ellipsis } from 'lucide-react-native';
import useStore from '../contexts/store';
import { useTheme, fonts, CORNER } from '../theme/theme';
import SubpageHeader, { HeaderIconButton } from '../components/ui/SubpageHeader';
import SectionTitle from '../components/ui/SectionTitle';
import Button from '../components/ui/Button';
import EmptyState from '../components/states/EmptyState';
import FriendRow, { RowAction, displayAlias } from '../components/friends/FriendRow';
import FriendCodeCard from '../components/friends/FriendCodeCard';
import { artFor } from '../components/illustrations/slots';
import { useFriends } from '../hooks/useFriends';
import {
  answerFriendRequest, blockStudent, cancelFriendRequest, findFriendByCode, friendsErrorText, removeFriend,
  sendFriendRequest, shareFriendInvite, FriendsRequestError, type FoundStudent, type ContactMatch,
} from '../services/friendsService';
import { contactsImportAvailable, hasContactsPermission, importContacts } from '../services/contactsImport';
import { normalizeFriendCode, FRIEND_CODE_LENGTH, type FriendVia, type PublicFriendCard, type SuggestionReason } from '../../../shared/friends';
import { trackEvent } from '../services/telemetry';
import { tapLight } from '../utils/haptics';

const GUTTER = 20;

type SheetOption = { label: string; destructive?: boolean; onPress: () => void };
/** A native action menu: iOS action sheet, Android dialog. */
function chooseAction(title: string, options: SheetOption[], cancelLabel: string) {
  if (Platform.OS === 'ios') {
    const destructive = options.map((o, i) => (o.destructive ? i : -1)).filter((i) => i >= 0);
    ActionSheetIOS.showActionSheetWithOptions(
      { title, options: [...options.map((o) => o.label), cancelLabel], cancelButtonIndex: options.length, destructiveButtonIndex: destructive },
      (i) => { if (i < options.length) options[i].onPress(); },
    );
  } else {
    Alert.alert(title, undefined, [
      ...options.map((o) => ({ text: o.label, style: o.destructive ? ('destructive' as const) : ('default' as const), onPress: o.onPress })),
      { text: cancelLabel, style: 'cancel' as const },
    ]);
  }
}

const sample = (uid: string, alias: string, school: string | null) => ({ uid, alias, avatar: null, school });
const DEV_PREVIEW = {
  signedIn: true, loading: false, failed: false, suggestionsLoading: false, pendingCount: 1, friendCount: 3,
  refresh: async () => undefined,
  data: {
    code: 'K7M2QX',
    friends: [{ ...sample('dev-b', 'Bénédicte', 'Lycée Pétion'), since: 1 }, { ...sample('dev-c', 'Carl', 'Collège Canado'), since: 1 }, { ...sample('dev-d', 'Dina', null), since: 1 }],
    incoming: [{ ...sample('dev-a', 'Anaïs', 'Lycée Pétion'), id: 'dev-a_me', createdAt: 1 }],
    outgoing: [{ ...sample('dev-e', 'Emmanuel', 'Lycée Pétion'), id: 'me_dev-e', createdAt: 1 }],
    settings: { whoCanInvite: 'everyone' as const, findableByContact: false, contactIdentifiers: 0 },
  },
  suggestions: [{ ...sample('dev-f', 'Fabiola', 'Lycée Pétion'), reason: 'played' as const }, { ...sample('dev-g', 'Gaëlle', 'Lycée Pétion'), reason: 'school' as const }],
};

export default function FriendsScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { colors } = useTheme();
  const isCreole = useStore((s: any) => s.language) === 'ht';
  const lang: 'fr' | 'ht' = isCreole ? 'ht' : 'fr';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const setShowAuthModal = useStore((s: any) => s.setShowAuthModal);

  const live = useFriends({ suggestions: true });
  // DEV ONLY: edlight://amis?preview=1 shows sample data (screenshots before
  // the API is deployed). Never in release builds.
  const f = __DEV__ && route?.params?.preview ? DEV_PREVIEW : live;
  const [codeInput, setCodeInput] = useState<string>(() => normalizeFriendCode(route?.params?.code) ?? '');
  const [found, setFound] = useState<FoundStudent | null>(null);
  const [findNote, setFindNote] = useState<string | null>(null);
  const [searching, setSearching] = useState(false);
  const [busy, setBusy] = useState<string | null>(null);
  const [contactMatches, setContactMatches] = useState<ContactMatch[] | null>(null);
  const [contactNote, setContactNote] = useState<string | null>(null);
  const [importing, setImporting] = useState(false);
  const [contactsDenied, setContactsDenied] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const canImport = contactsImportAvailable();

  const fail = (err: unknown) => Alert.alert(friendsErrorText(err instanceof FriendsRequestError ? err.code : 'unknown', t));

  async function run(key: string, fn: () => Promise<unknown>) {
    setBusy(key);
    try { await fn(); await f.refresh(); } catch (err) { fail(err); } finally { setBusy(null); }
  }

  async function search() {
    const code = normalizeFriendCode(codeInput);
    setFound(null);
    if (!code) { setFindNote(t(`Un code a ${FRIEND_CODE_LENGTH} caractères.`, `Yon kòd gen ${FRIEND_CODE_LENGTH} karaktè.`)); return; }
    setSearching(true); setFindNote(null);
    try {
      const r = await findFriendByCode(code);
      if (r.self) setFindNote(t('C’est ton propre code.', 'Se pwòp kòd ou.'));
      else if (!r.match) setFindNote(t('Aucun élève avec ce code.', 'Pa gen elèv ak kòd sa a.'));
      else setFound(r.match);
    } catch (err) {
      setFindNote(friendsErrorText(err instanceof FriendsRequestError ? err.code : 'unknown', t));
    } finally { setSearching(false); }
  }

  const add = (card: PublicFriendCard, via: FriendVia) => run(`add:${card.uid}`, async () => {
    tapLight();
    const { outcome } = await sendFriendRequest(card.uid, via);
    trackEvent('friends_request_sent', { via, outcome });
    if (found?.uid === card.uid) setFound({ ...found, relation: outcome === 'accepted' || outcome === 'already_friends' ? 'friend' : 'outgoing' });
    setContactMatches((m) => m?.map((x) => (x.uid === card.uid ? { ...x, relation: outcome === 'accepted' ? 'friend' : 'outgoing' } : x)) ?? null);
  });

  const confirmBlock = (card: PublicFriendCard, after?: () => void) => {
    const name = displayAlias(card, t);
    Alert.alert(
      t(`Bloquer ${name} ?`, `Bloke ${name} ?`),
      t('Vous ne serez plus amis. Cette personne ne pourra plus t’inviter ni te défier. Elle n’est pas prévenue.',
        'Nou p ap zanmi ankò. Moun sa a p ap ka envite w ni defye w. Yo p ap avèti l.'),
      [
        { text: t('Annuler', 'Anile'), style: 'cancel' },
        { text: t('Bloquer', 'Bloke'), style: 'destructive', onPress: () => run(`block:${card.uid}`, async () => {
          await blockStudent(card.uid);
          trackEvent('friends_blocked');
          if (found?.uid === card.uid) setFound({ ...found, relation: 'none', canInvite: false, blockedByMe: true });
          setContactMatches((m) => m?.filter((x) => x.uid !== card.uid) ?? null);
          after?.();
        }) },
      ],
    );
  };

  const friendMenu = (card: PublicFriendCard) => {
    tapLight();
    chooseAction(displayAlias(card, t), [
      { label: t('Défier', 'Defye'), onPress: () => challenge(card) },
      { label: t('Retirer de mes amis', 'Retire nan zanmi mwen'), onPress: () => confirmRemove(card) },
      { label: t('Bloquer', 'Bloke'), destructive: true, onPress: () => confirmBlock(card) },
    ], t('Annuler', 'Anile'));
  };

  const declineMenu = (r: { id: string } & PublicFriendCard) => {
    chooseAction(t(`Demande de ${displayAlias(r, t)}`, `Demann ${displayAlias(r, t)}`), [
      { label: t('Refuser', 'Refize'), onPress: () => run(`no:${r.id}`, () => answerFriendRequest(r.id, false)) },
      { label: t('Refuser et bloquer', 'Refize epi bloke'), destructive: true, onPress: () => confirmBlock(r) },
    ], t('Annuler', 'Anile'));
  };

  const confirmRemove = (card: PublicFriendCard) => {
    Alert.alert(
      t(`Retirer ${displayAlias(card, t)} de tes amis ?`, `Retire ${displayAlias(card, t)} nan zanmi ou ?`),
      undefined,
      [
        { text: t('Annuler', 'Anile'), style: 'cancel' },
        { text: t('Retirer', 'Retire'), style: 'destructive', onPress: () => run(`rm:${card.uid}`, () => removeFriend(card.uid)) },
      ],
    );
  };

  // The existing challenge-a-friend flow (Trivia, intent 'challenge'); the
  // friend rides along so the redesigned duel flow can address them directly.
  const challenge = (card: PublicFriendCard) => {
    tapLight();
    trackEvent('friends_challenge_tap');
    navigation.navigate('Main', { screen: 'Trivia', params: { intent: 'challenge', nonce: Date.now(), friend: { uid: card.uid, alias: card.alias } } });
  };

  async function runImport() {
    setImporting(true); setContactNote(null); setContactsDenied(false);
    try {
      const r = await importContacts();
      if (r.status === 'denied') setContactsDenied(true);
      else if (r.status === 'error') setContactNote(friendsErrorText(r.code, t));
      else if (r.status === 'ok') {
        setContactMatches(r.matches.filter((m) => m.relation !== 'friend'));
        trackEvent('friends_contacts_search');
      }
    } catch {
      setContactNote(friendsErrorText('unknown', t));
    } finally { setImporting(false); }
  }

  // Nothing is read before this tap. The first time, say what is sent and wait
  // for a yes (also Google Play's "prominent disclosure"), then the OS asks.
  async function findFromContacts() {
    if (await hasContactsPermission()) return runImport();
    Alert.alert(
      t('Utiliser tes contacts ?', 'Sèvi ak kontak ou yo ?'),
      t('Les adresses email de tes contacts sont envoyées codées à EdLight pour trouver tes amis. Elles ne sont pas enregistrées.',
        'Nou voye adrès imèl kontak ou yo bay EdLight ak yon kòd pou jwenn zanmi ou. Nou pa anrejistre yo.'),
      [
        { text: t('Annuler', 'Anile'), style: 'cancel' },
        { text: t('Continuer', 'Kontinye'), onPress: () => { runImport(); } },
      ],
    );
  }

  const onRefresh = async () => { setRefreshing(true); await f.refresh(); setRefreshing(false); };
  const share = () => { if (f.data?.code) shareFriendInvite(f.data.code, lang); };
  const reasonText = (r: SuggestionReason) =>
    r === 'played' ? t('Défi joué ensemble', 'Defi jwe ansanm') : r === 'contact' ? t('Dans tes contacts', 'Nan kontak ou') : t('Ton école', 'Lekòl ou');

  const header = (
    <SubpageHeader
      title={t('Mes amis', 'Zanmi mwen')}
      backLabel={t('Retour', 'Retounen')}
    />
  );

  if (!f.signedIn) {
    return (
      <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
        {header}
        <EmptyState illustration={artFor('amis.vide')} title={t('Connecte-toi pour ajouter tes amis.', 'Konekte pou w ajoute zanmi ou.')}
          ctaLabel={t('Se connecter', 'Konekte')} ctaVariant="primary" onCta={() => setShowAuthModal?.(true)} />
      </SafeAreaView>
    );
  }

  const d = f.data;
  return (
    <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
      {header}
      <ScrollView
        alwaysBounceVertical={false}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={{ paddingHorizontal: GUTTER, paddingBottom: 48 }}
        refreshControl={<RefreshControl refreshing={refreshing} onRefresh={onRefresh} tintColor={colors.muted} />}
      >
        {f.loading ? (
          <View style={{ paddingVertical: 48, alignItems: 'center' }}><ActivityIndicator color={colors.muted} /></View>
        ) : f.failed ? (
          <EmptyState inline title={t('Impossible de charger tes amis.', 'Nou pa ka chaje zanmi ou yo.')} ctaLabel={t('Réessayer', 'Eseye ankò')} onCta={f.refresh} />
        ) : d ? (
          <>
            {d.incoming.length ? (
              <>
                <SectionTitle first title={t('Demandes reçues', 'Demann ou resevwa')} note={String(d.incoming.length)} />
                {d.incoming.map((r) => (
                  <FriendRow key={r.id} card={r} t={t} meta={r.school} testID={`incoming-${r.uid}`}
                    right={
                      <View style={{ flexDirection: 'row', alignItems: 'center', gap: 4 }}>
                        <RowAction label={t('Refuser', 'Refize')} tone="muted" disabled={busy !== null} onPress={() => declineMenu(r)} />
                        <RowAction label={t('Accepter', 'Aksepte')} tone="filled" disabled={busy !== null} onPress={() => run(`ok:${r.id}`, () => answerFriendRequest(r.id, true))} />
                      </View>
                    } />
                ))}
              </>
            ) : null}

            <SectionTitle first={!d.incoming.length} title={t('Ajouter un ami', 'Ajoute yon zanmi')} />
            <View style={{ flexDirection: 'row', gap: 8 }}>
              <TextInput
                value={codeInput}
                onChangeText={(v) => { setCodeInput(v.toUpperCase().replace(/[^A-Z0-9]/g, '').slice(0, FRIEND_CODE_LENGTH)); setFindNote(null); setFound(null); }}
                onSubmitEditing={search}
                placeholder={t('Code ami', 'Kòd zanmi')}
                placeholderTextColor={colors.faint}
                autoCapitalize="characters"
                autoCorrect={false}
                returnKeyType="search"
                accessibilityLabel={t('Code ami de ton ami', 'Kòd zanmi ou')}
                style={{ flex: 1, height: 48, borderRadius: CORNER, backgroundColor: colors.surface, paddingHorizontal: 14, fontFamily: fonts.medium, fontSize: 17, letterSpacing: codeInput ? 2 : 0, color: colors.ink }}
              />
              <Button label={t('Chercher', 'Chèche')} variant="secondary" onPress={search} loading={searching} disabled={codeInput.length !== FRIEND_CODE_LENGTH} />
            </View>
            {findNote ? <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, marginTop: 8 }}>{findNote}</Text> : null}
            {found ? (
              <FriendRow card={found} t={t} meta={found.school} testID="found"
                right={found.blockedByMe ? <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted }}>{t('Bloqué', 'Bloke')}</Text>
                  : found.relation === 'friend' ? <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted }}>{t('Déjà ami', 'Deja zanmi')}</Text>
                  : found.relation === 'outgoing' ? <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted }}>{t('Envoyée', 'Voye')}</Text>
                  : found.canInvite || found.relation === 'incoming' ? <RowAction label={found.relation === 'incoming' ? t('Accepter', 'Aksepte') : t('Ajouter', 'Ajoute')} tone={found.relation === 'incoming' ? 'filled' : 'accent'} disabled={busy !== null} onPress={() => add(found, 'code')} />
                  : <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted }}>{t('N’accepte pas d’invitations', 'Pa aksepte envitasyon')}</Text>} />
            ) : null}

            {/* Your own code (+ its QR): the thing a friend types or scans, and what the share button sends. */}
            <FriendCodeCard code={d.code} onShare={share} t={t} />

            {canImport ? (
              <>
                <SectionTitle title={t('Tes contacts', 'Kontak ou')} />
                {contactsDenied ? (
                  <EmptyState inline title={t('Accès aux contacts refusé.', 'Ou pa bay aksè ak kontak yo.')}
                    ctaLabel={t('Ouvrir les réglages', 'Louvri paramèt yo')} ctaVariant="primary" onCta={() => { setContactsDenied(false); Linking.openSettings(); }} />
                ) : contactMatches === null ? (
                  <Button label={t('Trouver mes amis', 'Jwenn zanmi mwen yo')} fullWidth loading={importing} onPress={findFromContacts} />
                ) : contactMatches.length === 0 ? (
                  <EmptyState inline title={t('Aucun nouvel ami dans tes contacts.', 'Pa gen nouvo zanmi nan kontak ou.')}
                    ctaLabel={t('Inviter un ami', 'Envite yon zanmi')} ctaVariant="primary" onCta={share} />
                ) : contactMatches.map((m) => (
                  <FriendRow key={m.uid} card={m} t={t} meta={m.school} testID={`contact-${m.uid}`}
                    right={m.relation === 'outgoing' ? <Text style={{ fontFamily: fonts.regular, fontSize: 13, color: colors.muted }}>{t('Envoyée', 'Voye')}</Text>
                      : <RowAction label={m.relation === 'incoming' ? t('Accepter', 'Aksepte') : t('Ajouter', 'Ajoute')} tone={m.relation === 'incoming' ? 'filled' : 'accent'} disabled={busy !== null} onPress={() => add(m, 'contact')} />} />
                ))}
                {contactNote ? <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, marginTop: 8 }}>{contactNote}</Text> : null}
              </>
            ) : null}

            <SectionTitle title={t('Tes amis', 'Zanmi ou')} note={d.friends.length ? String(d.friends.length) : undefined} />
            {d.friends.length ? d.friends.map((fr) => (
              <FriendRow key={fr.uid} card={fr} t={t} meta={fr.school} testID={`friend-${fr.uid}`} onLongPress={() => friendMenu(fr)}
                right={
                  <View style={{ flexDirection: 'row', alignItems: 'center', marginRight: -12 }}>
                    <RowAction label={t('Défier', 'Defye')} accessibilityLabel={t(`Défier ${displayAlias(fr, t)}`, `Defye ${displayAlias(fr, t)}`)} onPress={() => challenge(fr)} />
                    <HeaderIconButton icon={Ellipsis} color={colors.muted} testID={`friend-menu-${fr.uid}`} accessibilityLabel={t(`Options pour ${displayAlias(fr, t)}`, `Opsyon pou ${displayAlias(fr, t)}`)} onPress={() => friendMenu(fr)} />
                  </View>
                } />
            )) : (
              <EmptyState inline illustration={artFor('amis.vide')}
                title={t('Ajoute tes amis pour vous défier.', 'Ajoute zanmi ou pou nou defye youn lòt.')}
                ctaLabel={t('Partager mon code', 'Pataje kòd mwen')} onCta={share} />
            )}

            {f.suggestions.length ? (
              <>
                <SectionTitle title={t('Suggestions', 'Sijesyon')} />
                {f.suggestions.map((s) => (
                  <FriendRow key={s.uid} card={s} t={t} meta={s.school && s.reason !== 'school' ? `${reasonText(s.reason)} / ${s.school}` : s.school ?? reasonText(s.reason)} testID={`suggestion-${s.uid}`}
                    right={<RowAction label={t('Ajouter', 'Ajoute')} disabled={busy !== null} onPress={() => add(s, 'suggestion')} />} />
                ))}
              </>
            ) : null}

            {d.outgoing.length ? (
              <>
                <SectionTitle title={t('Demandes envoyées', 'Demann ou voye')} note={String(d.outgoing.length)} />
                {d.outgoing.map((r) => (
                  <FriendRow key={r.id} card={r} t={t} meta={r.school} testID={`outgoing-${r.uid}`}
                    right={<RowAction label={t('Annuler', 'Anile')} tone="muted" disabled={busy !== null} onPress={() => run(`cancel:${r.id}`, () => cancelFriendRequest(r.id))} />} />
                ))}
              </>
            ) : null}
          </>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
