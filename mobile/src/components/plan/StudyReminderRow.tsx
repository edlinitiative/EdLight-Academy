/**
 * "Rappel d'étude · 18h" — the daily study reminder's hour, in Réglages and
 * Mon plan (guests too: the reminders are local). Tap to open the hours; the
 * choice is saved even before permission, and choosing one asks for
 * notifications through the usual explanation sheet (askForNotifications).
 */
import React, { useCallback, useEffect, useState } from 'react';
import { View, AppState } from 'react-native';
import { AlarmClock } from 'lucide-react-native';
import useStore from '../../contexts/store';
import { Segmented, TextLink } from '../bd';
import { SettingsRow } from '../profile/SettingsCard';
import {
  getStudyReminderHour, setStudyReminder, getNotificationPermissionAction, openNotificationSettings,
} from '../../services/notificationService';
import { STUDY_REMINDER_HOURS, formatHour } from '../../settings/notificationPermission';
import { DEFAULT_REMINDER_HOUR } from '../../utils/planReminders';

type Choice = `${number}` | 'off';

export default function StudyReminderRow() {
  const language = useStore((s) => s.language);
  const ht = language === 'ht';
  const t = (fr: string, h: string) => (ht ? h : fr);
  // undefined = never chosen (18h default), null = off
  const [hour, setHour] = useState<number | null | undefined>(undefined);
  const [blocked, setBlocked] = useState(false);
  const [open, setOpen] = useState(false);
  const [busy, setBusy] = useState(false);

  const refresh = useCallback(async () => {
    const [h, action] = await Promise.all([getStudyReminderHour(), getNotificationPermissionAction()]);
    setHour(h);
    setBlocked(action === 'settings' && h !== null);
  }, []);
  useEffect(() => {
    refresh().catch(() => {});
    const sub = AppState.addEventListener('change', (s) => { if (s === 'active') refresh().catch(() => {}); });
    return () => sub.remove();
  }, [refresh]);

  const effective = hour === undefined ? DEFAULT_REMINDER_HOUR : hour;
  const value = effective == null ? t('Désactivé', 'Dezaktive') : formatHour(effective, ht);

  const choose = async (k: Choice) => {
    if (busy) return;
    const next = k === 'off' ? null : Number(k);
    setBusy(true);
    setHour(next);
    try {
      const r = await setStudyReminder(next);
      setBlocked(r === 'blocked' || r === 'denied');
    } finally {
      setBusy(false);
    }
  };

  const items: { key: Choice; label: string }[] = [
    ...STUDY_REMINDER_HOURS.map((h) => ({ key: String(h) as Choice, label: formatHour(h, ht) })),
    { key: 'off', label: t('Non', 'Non') },
  ];

  return (
    <View>
      <SettingsRow
        icon={AlarmClock}
        label={t('Rappel d’étude', 'Rapèl etid')}
        value={value}
        expanded={open}
        onPress={() => setOpen((v) => !v)}
        accessibilityLabel={`${t('Rappel d’étude', 'Rapèl etid')}, ${value}`}
      />
      {open ? (
        <View accessibilityRole="radiogroup" accessibilityLabel={t('Heure du rappel', 'Lè rapèl la')} style={{ paddingLeft: 34, paddingBottom: 8 }}>
          <Segmented items={items} value={(effective == null ? 'off' : String(effective)) as Choice} onChange={choose} style={{ gap: 14 }} />
        </View>
      ) : null}
      {blocked ? (
        <View style={{ paddingLeft: 34, paddingBottom: 8 }}>
          <TextLink small label={t('Activer dans les réglages du téléphone', 'Aktive nan paramèt telefòn nan')} onPress={openNotificationSettings} />
        </View>
      ) : null}
    </View>
  );
}
