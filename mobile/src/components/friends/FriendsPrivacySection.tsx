/**
 * FriendsPrivacySection — Réglages › Confidentialité for Mes amis:
 *  - "Me trouver par mon email" (default OFF): when on, the server
 *    indexes a hash of the VERIFIED email / phone on your account so friends
 *    who import their contacts can find you. Off removes it at once.
 *  - "Qui peut m'inviter": tout le monde / mon école / personne.
 *  - "Bloqués": the students you blocked (from Mes amis), each with Débloquer.
 *    Unblocking does not restore a friendship.
 * Saved server-side (api/friends settings); nothing here is device-local.
 */
import React, { useState } from 'react';
import { Alert, Text, View } from 'react-native';
import { useQueryClient } from '@tanstack/react-query';
import { Contact, UserCheck, Ban, Check } from 'lucide-react-native';
import useStore from '../../contexts/store';
import { useTheme, CORNER } from '../../theme/theme';
import PressableScale from '../ui/PressableScale';
import Icon from '../ui/Icon';
import { SettingsCard, SettingsRow, SettingsSwitch } from '../profile/SettingsCard';
import { useFriends, useBlockedStudents } from '../../hooks/useFriends';
import FriendRow, { RowAction, displayAlias } from './FriendRow';
import { queryKeys } from '../../lifecycle/queryKeys';
import { saveFriendsSettings, friendsErrorText, unblockStudent, FriendsRequestError } from '../../services/friendsService';
import type { InvitePolicy, FriendsOverview } from '../../../../shared/friends';
import SchoolTopPrivacyRow from '../school/SchoolTopPrivacyRow';

/**
 * `leading` (R7): rows Réglages puts first in this card — the "Apparaître
 * dans le classement" switch, so both visibility switches sit together.
 */
export default function FriendsPrivacySection({ style, leading }: { style?: any; leading?: React.ReactNode }) {
  const isCreole = useStore((s: any) => s.language) === 'ht';
  const uid = useStore((s: any) => s.user?.uid ?? null);
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const qc = useQueryClient();
  const { colors, fonts } = useTheme();
  const { signedIn, data } = useFriends();
  const [saving, setSaving] = useState(false);
  const [showBlocked, setShowBlocked] = useState(false);
  const [unblocking, setUnblocking] = useState<string | null>(null);
  const blocks = useBlockedStudents(signedIn);
  if (!signedIn) return null;
  // Mon école's "meilleurs de l'école" switch lives here too; it does not
  // depend on the friends data, so it shows while that loads or fails.
  if (!data) return <SettingsCard title={t('Confidentialité', 'Konfidansyalite')} style={style}>{leading}<SchoolTopPrivacyRow /></SettingsCard>;
  const s = data.settings;

  async function save(patch: { whoCanInvite?: InvitePolicy; findableByContact?: boolean }) {
    setSaving(true);
    try {
      const next = await saveFriendsSettings(patch);
      qc.setQueryData(queryKeys.myFriends(uid), (old: FriendsOverview | undefined) => (old ? { ...old, settings: next } : old));
      if (patch.findableByContact && next.contactIdentifiers === 0) {
        Alert.alert(t('Aucun email vérifié sur ton compte : personne ne pourra encore te trouver ainsi.', 'Pa gen imèl verifye sou kont ou : pèsonn poko ka jwenn ou konsa.'));
      }
    } catch (err) {
      Alert.alert(friendsErrorText(err instanceof FriendsRequestError ? err.code : 'unknown', t));
    } finally {
      setSaving(false);
    }
  }

  async function unblock(uidToFree: string) {
    setUnblocking(uidToFree);
    try {
      await unblockStudent(uidToFree);
      await Promise.all([
        qc.invalidateQueries({ queryKey: queryKeys.blockedStudents(uid) }),
        qc.invalidateQueries({ queryKey: queryKeys.friendSuggestions(uid) }),
      ]);
    } catch (err) {
      Alert.alert(friendsErrorText(err instanceof FriendsRequestError ? err.code : 'unknown', t));
    } finally {
      setUnblocking(null);
    }
  }
  const n = blocks.blocked.length;
  const policies: { key: InvitePolicy; label: string }[] = [
    { key: 'everyone', label: t('Tout le monde', 'Tout moun') },
    { key: 'school', label: t('Mon école', 'Lekòl mwen') },
    { key: 'nobody', label: t('Personne', 'Pèsonn') },
  ];

  return (
    <SettingsCard title={t('Confidentialité', 'Konfidansyalite')} style={style}>
      {leading}
      <SchoolTopPrivacyRow />
      <SettingsRow
        icon={Contact}
        label={t('Me trouver par mon email', 'Jwenn mwen ak imèl mwen')}
        sublabel={t('Pour les amis qui importent leurs contacts', 'Pou zanmi ki enpòte kontak yo')}
        accessory={<SettingsSwitch value={s.findableByContact} disabled={saving} onValueChange={(v) => save({ findableByContact: v })}
          accessibilityLabel={t('Me trouver par mon email', 'Jwenn mwen ak imèl mwen')} />}
      />
      <SettingsRow icon={UserCheck} label={t('Qui peut m’inviter', 'Ki moun ki ka envite m')} />
      {/* TF 2026-12-31: one filled block of radio rows, so it reads as a single choice. */}
      <View accessibilityRole="radiogroup" accessibilityLabel={t('Qui peut m’inviter', 'Ki moun ki ka envite m')}
        style={{ backgroundColor: colors.surface, borderRadius: CORNER, paddingHorizontal: 14, marginBottom: 8 }}>
        {policies.map((p) => {
          const on = s.whoCanInvite === p.key;
          return (
            <PressableScale key={p.key} testID={`invite-policy-${p.key}`} pressedScale={1}
              accessibilityRole="radio" accessibilityState={{ checked: on, disabled: saving }} accessibilityLabel={p.label}
              onPress={() => { if (!on && !saving) save({ whoCanInvite: p.key }); }}>
              <View style={{ flexDirection: 'row', alignItems: 'center', minHeight: 48, gap: 12 }}>
                <Text style={{ flex: 1, fontFamily: on ? fonts.medium : fonts.regular, fontSize: 15, lineHeight: 21, color: colors.ink }}>{p.label}</Text>
                {on ? <Icon as={Check} size="md" color={colors.azure} /> : null}
              </View>
            </PressableScale>
          );
        })}
      </View>
      <SettingsRow
        icon={Ban}
        label={t('Bloqués', 'Bloke')}
        value={blocks.loading ? null : n ? String(n) : t('Personne', 'Pèsonn')}
        expanded={n ? showBlocked : undefined}
        chevronInset={!n}
        onPress={n ? () => setShowBlocked((v) => !v) : undefined}
        accessibilityLabel={t(`Bloqués, ${n}`, `Bloke, ${n}`)}
      />
      {showBlocked ? blocks.blocked.map((b) => (
        <FriendRow key={b.uid} card={b} t={t} meta={b.school} testID={`blocked-${b.uid}`}
          right={<RowAction label={t('Débloquer', 'Debloke')} disabled={unblocking !== null}
            accessibilityLabel={t(`Débloquer ${displayAlias(b, t)}`, `Debloke ${displayAlias(b, t)}`)} onPress={() => unblock(b.uid)} />} />
      )) : null}
    </SettingsCard>
  );
}
