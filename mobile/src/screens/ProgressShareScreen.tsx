import React, { useCallback, useEffect, useState } from 'react';
import { Alert, ScrollView, Share, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import useStore from '../contexts/store';
import { useTheme } from '../theme/theme';
import { Fill } from '../components/bd';
import SubpageHeader from '../components/ui/SubpageHeader';
import SectionTitle from '../components/ui/SectionTitle';
import Button from '../components/ui/Button';
import { shareRequest } from '../services/progressShareService';
import {
  DEFAULT_SHARE_DAYS, SHARE_DURATIONS, SHARE_PRIVACY, daysLeft, shareErrorMessage, shareLink, shareMessage,
  type ShareDuration, type ShareListItem,
} from '../../../shared/progressShare';

const fmt = (ms: number) => new Date(ms).toLocaleDateString('fr-FR', { day: 'numeric', month: 'long', year: 'numeric', timeZone: 'America/Port-au-Prince' });

/**
 * "Partager mon suivi": read-only progress links for a parent
 * (shared/progressShare.ts). Boards: title, the new-link form in the page's
 * one fill block with its one solid action, active links as a sheet of rows.
 */
export default function ProgressShareScreen({ navigation }: { navigation: any }) {
  const user = useStore((s) => s.user), language = useStore((s) => s.language);
  const { colors, fonts } = useTheme();
  const isCreole = language === 'ht', t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const uid = user?.uid;
  const [shares, setShares] = useState<ShareListItem[] | null>(null);
  const [days, setDays] = useState<ShareDuration>(DEFAULT_SHARE_DAYS);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<unknown>(null);
  const [notice, setNotice] = useState('');

  const load = useCallback(async () => {
    if (!uid) return;
    setError(null);
    try { setShares((await shareRequest<{ shares: ShareListItem[] }>('list')).shares); } catch (e) { setError(e); }
  }, [uid]);
  useEffect(() => { setShares(null); setNotice(''); void load(); }, [load]);

  const create = async () => {
    setBusy(true); setError(null); setNotice('');
    try {
      const out = await shareRequest<{ token: string }>('create', { days });
      const message = shareMessage(shareLink(out.token), isCreole ? 'ht' : 'fr');
      await load();
      // The link is shown only now; the share sheet also offers "Copy".
      try { await Share.share({ message }); } catch { /* dismissed */ }
      setNotice(t('Lien créé. Tu peux le désactiver ci-dessous à tout moment.', 'Lyen an kreye. Ou ka dezaktive l anba a nenpòt lè.'));
    } catch (e) { setError(e); } finally { setBusy(false); }
  };
  const revoke = (id: string) => Alert.alert(
    t('Désactiver ce lien ?', 'Dezaktive lyen sa a?'),
    t('La personne qui l’a ne verra plus ton suivi.', 'Moun ki genyen l lan p ap wè swivi ou ankò.'),
    [{ text: t('Annuler', 'Anile'), style: 'cancel' }, { text: t('Désactiver', 'Dezaktive'), style: 'destructive', onPress: async () => {
      setBusy(true); setError(null);
      try { await shareRequest('revoke', { id }); await load(); setNotice(t('Lien désactivé.', 'Lyen an dezaktive.')); }
      catch (e) { setError(e); } finally { setBusy(false); }
    } }],
  );

  const text = { color: colors.ink, fontFamily: fonts.regular, fontSize: 15, lineHeight: 22 };
  const muted = { ...text, color: colors.muted, fontSize: 13, lineHeight: 18 };

  // Sweep 12-29: the pushed-screen header (back arrow + compact title 22).
  return <SafeAreaView style={{ flex: 1, backgroundColor: colors.bg }} edges={['top']}>
    <SubpageHeader title={t('Partager mon suivi', 'Pataje swivi mwen')} onBack={() => navigation.goBack()} />
    <ScrollView contentContainerStyle={{ paddingHorizontal: 20, paddingTop: 0, paddingBottom: 60 }}>
    {!uid ? <View style={{ marginTop: 12, gap: 16 }}>
      <Text style={text}>{t('Connecte-toi pour partager tes progrès avec un parent.', 'Konekte pou pataje pwogrè ou ak yon paran.')}</Text>
      <Button label={t('Se connecter', 'Konekte')} onPress={() => useStore.getState().setShowAuthModal(true)} style={{ alignSelf: 'flex-start' }} />
    </View> : <>
      <Text style={[text, { color: colors.muted, marginTop: 4 }]}>{t('Envoie à un parent un lien en lecture seule vers ton relevé de progression. Pas besoin de compte pour l’ouvrir.', 'Voye yon paran yon lyen pou li sèlman sou relve pwogrè ou. Li pa bezwen kont pou l ouvri l.')}</Text>
      {error != null && <View style={{ marginTop: 16 }}>
        <Text accessibilityRole="alert" style={{ ...text, color: colors.dangerInk }}>{shareErrorMessage(error, language)}</Text>
        <Button label={t('Réessayer', 'Eseye ankò')} variant="ghost" size="sm" disabled={busy} onPress={() => load()} style={{ alignSelf: 'flex-start', paddingHorizontal: 0 }} />
      </View>}
      {!!notice && <Text accessibilityLiveRegion="polite" style={[text, { marginTop: 16 }]}>{notice}</Text>}

      <Fill style={{ marginTop: 20, padding: 16, gap: 12 }}>
        <SectionTitle title={t('Nouveau lien', 'Nouvo lyen')} style={{ marginTop: 0, marginBottom: 0 }} />
        <Text style={muted}>{SHARE_PRIVACY[isCreole ? 'ht' : 'fr']}</Text>
        <Text style={{ ...text, fontFamily: fonts.medium }}>{t('Durée du lien', 'Dire lyen an')}</Text>
        <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8 }}>
          {SHARE_DURATIONS.map((d) => (
            <Button key={d} size="sm" label={`${d} ${t('jours', 'jou')}`} variant={days === d ? 'secondary' : 'ghost'} onPress={() => setDays(d)}
              accessibilityLabel={`${d} ${t('jours', 'jou')}${days === d ? t(', choisi', ', chwazi') : ''}`} />
          ))}
        </View>
        <Button label={t('Créer et partager le lien', 'Kreye epi pataje lyen an')} disabled={busy} onPress={create} fullWidth style={{ marginTop: 4 }} />
      </Fill>

      <SectionTitle title={t('Liens actifs', 'Lyen ki aktif')} style={{ marginBottom: 4 }} />
      <View>
        {shares == null && error == null && <Text style={[text, { paddingVertical: 14 }]}>{t('Chargement…', 'Ap chaje…')}</Text>}
        {shares?.length === 0 && <Text style={[text, { color: colors.muted, paddingVertical: 14, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.hairline }]}>{t('Aucun lien actif.', 'Pa gen lyen ki aktif.')}</Text>}
        {shares?.map((s) => (
          <View key={s.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.hairline }}>
            <View style={{ flex: 1, minWidth: 0 }}>
              <Text style={{ ...text, fontFamily: fonts.medium }}>{t('Créé le', 'Kreye')} {fmt(s.createdAt)} / {t(`expire dans ${daysLeft(s.expiresAt, Date.now())} j`, `ekspire nan ${daysLeft(s.expiresAt, Date.now())} jou`)}</Text>
              <Text style={[muted, { marginTop: 2 }]}>{s.views === 0 ? t('Pas encore ouvert', 'Poko ouvri') : t(`Ouvert ${s.views} fois, dernière fois le ${fmt(s.lastViewedAt || s.createdAt)}`, `Ouvri ${s.views} fwa, dènye fwa ${fmt(s.lastViewedAt || s.createdAt)}`)}</Text>
            </View>
            <Button label={t('Désactiver', 'Dezaktive')} variant="ghost" size="sm" disabled={busy} onPress={() => revoke(s.id)} />
          </View>
        ))}
      </View>
      <Text style={[muted, { marginTop: 12 }]}>{t('Pour des raisons de sécurité, un lien n’est affiché qu’à sa création. Pour en renvoyer un, crée un nouveau lien.', 'Pou sekirite, nou montre yon lyen sèlman lè ou kreye l. Pou voye youn ankò, kreye yon nouvo lyen.')}</Text>
    </>}
  </ScrollView></SafeAreaView>;
}
