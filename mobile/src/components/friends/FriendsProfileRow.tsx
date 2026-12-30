/**
 * FriendsProfileRow — Profil's "Mes amis (n)" row; the sublabel names waiting
 * requests. Signed-in only (guests have no friends list).
 */
import React from 'react';
import { useNavigation } from '@react-navigation/native';
import { Users } from 'lucide-react-native';
import useStore from '../../contexts/store';
import { SettingsRow } from '../profile/SettingsCard';
import { useFriends } from '../../hooks/useFriends';

export default function FriendsProfileRow() {
  const navigation = useNavigation<any>();
  const isCreole = useStore((s: any) => s.language) === 'ht';
  const { signedIn, friendCount, pendingCount, data } = useFriends();
  if (!signedIn) return null;
  const label = `${isCreole ? 'Zanmi mwen' : 'Mes amis'}${data ? ` (${friendCount})` : ''}`;
  const sub = pendingCount
    ? isCreole ? `${pendingCount} demann ap tann ou` : `${pendingCount} demande${pendingCount > 1 ? 's' : ''} en attente`
    : null;
  return <SettingsRow icon={Users} label={label} sublabel={sub} onPress={() => navigation.navigate('Friends')} />;
}
