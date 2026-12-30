/**
 * Réglages › Confidentialité: "Apparaître parmi les meilleurs de mon école".
 * Default on (the leaderboard's opt-out model). Off: the nightly Mon école
 * snapshot never lists the student by alias (they still count, anonymously,
 * in the school's totals), and today's list drops them at once.
 * The classement switch ("Apparaître dans le classement") stays the master:
 * hidden there means hidden here too, whatever this row says.
 */
import React from 'react';
import { Medal } from 'lucide-react-native';
import useStore from '../../contexts/store';
import { SettingsRow, SettingsSwitch } from '../profile/SettingsCard';
import { useShowInSchoolTop } from '../../hooks/useSchoolStats';

export default function SchoolTopPrivacyRow() {
  const isCreole = useStore((s: any) => s.language) === 'ht';
  const uid = useStore((s: any) => s.user?.uid ?? null);
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const { show, saving, setShow } = useShowInSchoolTop();
  if (!uid) return null;
  return (
    <SettingsRow
      icon={Medal}
      label={t('Apparaître parmi les meilleurs de mon école', 'Parèt pami pi bon lekòl mwen')}
      sublabel={t('Ton pseudo sur la page Mon école', 'Pseudo ou sou paj Lekòl mwen')}
      accessory={<SettingsSwitch value={show} disabled={saving} onValueChange={(v: boolean) => { setShow(v).catch(() => {}); }}
        accessibilityLabel={t('Apparaître parmi les meilleurs de mon école', 'Parèt pami pi bon lekòl mwen')} />}
    />
  );
}
