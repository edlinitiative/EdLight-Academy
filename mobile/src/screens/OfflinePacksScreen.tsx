/**
 * OfflinePacksScreen — "Hors ligne / San entènèt": revision packs to keep on
 * the phone (exams and practice, never video).
 *
 *   • every pack shows its size BEFORE download ("≈ 1,2 Mo"), and the data it
 *     costs when the build measured it;
 *   • download, update ("Mise à jour disponible") and remove, one by one or
 *     all at once (with a confirmation); nothing is removed without a tap and
 *     a pack that does not fit is refused, never squeezed in by evicting one;
 *   • storage used against the budget, and a "Wi-Fi seulement" switch.
 *
 * Reached from the Exams landing and from Practice (QuizzesScreen). Packs are
 * shared by every account on the phone; results never live in them.
 */
import React, { useCallback, useEffect, useMemo, useState } from 'react';
import { View, Text, ScrollView, Pressable, Alert, ActivityIndicator, StyleSheet } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { useNavigation, useRoute } from '@react-navigation/native';
import { Download, RefreshCw, Trash2, CircleCheck, Wifi } from 'lucide-react-native';
import useStore from '../contexts/store';
import { useColors, typeScale, fonts } from '../theme/theme';
import { SettingsRow, SettingsSwitch } from '../components/profile/SettingsCard';
import { Tabs, TextLink, HeroBlock, StatNumber, Label, Meter, Segmented } from '../components/bd';
import SectionTitle from '../components/ui/SectionTitle';
import SubpageHeader from '../components/ui/SubpageHeader';
import { SubjectTile } from '../components/illustrations/IllustrationTile';
import { useContentContainerStyle } from '../components/ui/ContentContainer';
import { ListSkeleton, EmptyState } from '../components/StateViews';
import { tapLight } from '../utils/haptics';
import {
  formatPackSize,
  packYearsLabel,
  PackError,
  type PackEntry,
  type PackKind,
  type PackManifest,
  type StoredPack,
} from '../../../shared/offlinePacks';
import {
  downloadExamPack,
  getWifiOnly,
  listPracticePacks,
  loadPackManifest,
  PACK_BUDGET_BYTES,
  packLibrary,
  packStorageKind,
  removeAllPacks,
  removePack,
  savePracticePack,
  setWifiOnly,
} from '../services/offlinePacks';
import AppIcon from '../components/ui/Icon';

type Translate = (fr: string, ht: string) => string;

const LEVELS = [
  { key: 'baccalaureat', fr: 'Bac', ht: 'Bak' },
  { key: '9eme_af', fr: '9e AF', ht: '9e AF' },
  { key: 'universite', fr: 'Université', ht: 'Inivèsite' },
] as const;

export function packTitle(p: Pick<PackEntry, 'title' | 'subject' | 'volume' | 'volumes' | 'years'>, ht: boolean): string {
  const years = packYearsLabel(p.years, ht ? 'ht' : 'fr');
  const part = p.volume && p.volumes ? (ht ? ` (pati ${p.volume} sou ${p.volumes})` : ` (partie ${p.volume} sur ${p.volumes})`) : '';
  return `${p.title || p.subject}${years ? ` / ${years}` : ''}${part}`;
}

export function packErrorMessage(err: unknown, t: Translate): string {
  const code = err instanceof PackError ? err.code : 'network';
  switch (code) {
    case 'budget':
    case 'too_large':
      return t('Pas assez de place pour ce paquet. Supprime un paquet pour libérer de l’espace.', 'Pa gen ase plas pou pake sa a. Efase yon pake pou libere plas.');
    case 'offline':
      return t('Tu es hors ligne. Connecte-toi pour télécharger.', 'Ou pa sou entènèt. Konekte pou telechaje.');
    case 'wifi_required':
      return t('« Wi-Fi seulement » est activé : connecte-toi au Wi-Fi pour télécharger.', '« Wi-Fi sèlman » aktive : konekte sou Wi-Fi pou telechaje.');
    case 'storage':
      return t('Pas assez d’espace libre sur ce téléphone.', 'Pa gen ase plas lib sou telefòn sa a.');
    default:
      return t('Le téléchargement a échoué. Réessaie.', 'Telechajman an echwe. Eseye ankò.');
  }
}

type Row = { entry: PackEntry; text?: string };

/** A 44pt icon action on a pack row (download / update / remove). */
function IconButton({ icon: Icon, color, onPress, label, disabled }: {
  icon: React.ComponentType<{ color?: string; size?: number; strokeWidth?: number }>; color: string; onPress: () => void; label: string; disabled?: boolean;
}) {
  return (
    <Pressable onPress={disabled ? undefined : onPress} accessibilityRole="button" accessibilityLabel={label} accessibilityState={{ disabled: !!disabled }} hitSlop={4}>
      {({ pressed }) => (
        <View style={{ width: 44, height: 44, alignItems: 'center', justifyContent: 'center', opacity: disabled ? 0.4 : pressed ? 0.55 : 1 }}>
          <AppIcon as={Icon} color={color} size="lg" />
        </View>
      )}
    </Pressable>
  );
}

export default function OfflinePacksScreen() {
  const navigation = useNavigation<any>();
  const route = useRoute<any>();
  const { language } = useStore();
  const ht = language === 'ht';
  const t: Translate = (fr, k) => (ht ? k : fr);
  const colors = useColors();
  const column = useContentContainerStyle('readable');

  const [kind, setKind] = useState<PackKind>(route.params?.kind === 'practice' ? 'practice' : 'exam');
  const [level, setLevel] = useState<string>(route.params?.level || 'baccalaureat');
  const [manifest, setManifest] = useState<PackManifest | null | undefined>(undefined);
  const [practice, setPractice] = useState<Row[] | null>(null);
  const [stored, setStored] = useState<StoredPack[]>([]);
  const [busy, setBusy] = useState<string | null>(null);
  const [message, setMessage] = useState<string | null>(null);
  const [wifiOnly, setWifiOnlyState] = useState(false);

  useEffect(() => {
    let alive = true;
    packLibrary.list().then((p) => { if (alive) setStored(p); });
    getWifiOnly().then((v) => { if (alive) setWifiOnlyState(v); });
    const off = packLibrary.subscribe((p) => { if (alive) setStored(p); });
    return () => { alive = false; off(); };
  }, []);

  useEffect(() => {
    let alive = true;
    if (kind === 'exam' && manifest === undefined) {
      loadPackManifest().then(({ manifest: m }) => { if (alive) setManifest(m); });
    }
    if (kind === 'practice' && practice === null) {
      listPracticePacks().then((rows) => { if (alive) setPractice(rows); }, () => { if (alive) setPractice([]); });
    }
    return () => { alive = false; };
  }, [kind, manifest, practice]);

  const rows: Row[] | null = useMemo(() => {
    if (kind === 'exam') {
      if (manifest === undefined) return null;
      return (manifest?.packs || []).filter((p) => p.kind === 'exam' && p.level === level).map((entry) => ({ entry }));
    }
    return practice;
  }, [kind, manifest, practice, level]);

  const retired = useMemo(() => {
    if (kind === 'exam') return packLibrary.retired(manifest ?? null, stored, 'exam').filter((p) => p.level === level);
    if (!practice) return [];
    const ids = new Set(practice.map((r) => r.entry.id));
    return stored.filter((p) => p.kind === 'practice' && !ids.has(p.id));
  }, [kind, manifest, practice, stored, level]);

  const used = stored.reduce((s, p) => s + p.sizeBytes, 0);
  const pct = Math.min(100, Math.round((used / PACK_BUDGET_BYTES) * 100));

  const act = useCallback(async (id: string, fn: () => Promise<unknown>, done: string) => {
    setBusy(id);
    setMessage(null);
    try {
      await fn();
      setMessage(done);
    } catch (err) {
      setMessage(packErrorMessage(err, t));
    } finally {
      setBusy(null);
    }
  // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [ht]);

  const confirmRemoveAll = () => {
    Alert.alert(
      t('Tout supprimer ?', 'Efase tout?'),
      t('Les paquets seront retirés de ce téléphone. Tes résultats restent sur ton compte.', 'Pake yo ap retire sou telefòn sa a. Rezilta ou yo rete sou kont ou.'),
      [
        { text: t('Annuler', 'Anile'), style: 'cancel' },
        { text: t('Tout supprimer', 'Efase tout'), style: 'destructive', onPress: () => act('all', removeAllPacks, t('Tous les paquets sont supprimés.', 'Tout pake yo efase.')) },
      ],
    );
  };

  const renderRow = ({ entry, text }: Row) => {
    const status = packLibrary.statusOf(entry, stored);
    const title = packTitle(entry, ht);
    const count = entry.kind === 'exam'
      ? t(`${entry.items} sujet${entry.items > 1 ? 's' : ''}`, `${entry.items} sijè`)
      : t(`${entry.items} questions`, `${entry.items} kesyon`);
    const size = entry.downloadBytes
      ? t(`${formatPackSize(entry.sizeBytes)} sur le téléphone / téléchargement ${formatPackSize(entry.downloadBytes)}`, `${formatPackSize(entry.sizeBytes)} sou telefòn nan / telechajman ${formatPackSize(entry.downloadBytes)}`)
      : formatPackSize(entry.sizeBytes);
    const download = () => act(entry.id,
      () => (entry.kind === 'exam' ? downloadExamPack(entry) : savePracticePack({ entry, text: text as string })),
      t('Paquet prêt hors ligne.', 'Pake a pare pou san entènèt.'));
    const disabled = busy !== null;
    return (
      <View key={entry.id} style={{ flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 12, minHeight: 64, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }}>
        {/* Sweep 12-29: the pack's subject art, 40pt, as on the pack's downloads page. */}
        <SubjectTile subject={entry.subject} size={40} />
        <View style={{ flex: 1, minWidth: 0 }}>
          <Text numberOfLines={2} style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, color: colors.ink }}>{title}</Text>
          <Text numberOfLines={1} style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, marginTop: 1, fontVariant: ['tabular-nums'] }}>
            {count} / {formatPackSize(entry.sizeBytes)}
          </Text>
          {status === 'update' ? (
            <Text style={{ fontFamily: fonts.medium, fontSize: 13, lineHeight: 18, color: colors.azure, marginTop: 2 }}>{t('Mise à jour', 'Mizajou')}</Text>
          ) : null}
        </View>
        {busy === entry.id ? <View style={{ width: 44, alignItems: 'center' }}><ActivityIndicator size="small" color={colors.azure} /></View> : (
          <>
            {status !== 'absent' ? (
              <IconButton
                icon={Trash2}
                color={colors.muted}
                disabled={disabled}
                onPress={() => act(entry.id, () => removePack(entry.id), t('Paquet supprimé.', 'Pake a efase.'))}
                label={`${t('Supprimer', 'Efase')} : ${title}`}
              />
            ) : null}
            {status === 'current' ? (
              <View accessible accessibilityLabel={t('Sur ce téléphone', 'Sou telefòn sa a')} style={{ width: 44, alignItems: 'center' }}>
                <AppIcon as={CircleCheck} color={colors.azure} size="lg" />
              </View>
            ) : (
              <IconButton
                icon={status === 'update' ? RefreshCw : Download}
                color={colors.azure}
                disabled={disabled}
                onPress={download}
                label={`${status === 'update' ? t('Mettre à jour', 'Mete ajou') : t('Télécharger', 'Telechaje')} : ${title}, ${size}`}
              />
            )}
          </>
        )}
      </View>
    );
  };

  return (
    <SafeAreaView className="flex-1" style={{ backgroundColor: colors.bg }} edges={['top']}>
      {/* Sweep 12-29: the pushed-screen header (back arrow + compact title 22). */}
      <SubpageHeader title={t('Hors ligne', 'San entènèt')} onBack={() => { tapLight(); navigation.goBack(); }} style={column} />

      <ScrollView contentContainerStyle={[{ paddingHorizontal: 20, paddingTop: 4, paddingBottom: 120, gap: 16 }, column]}>

        {/* Direction A: the one tonal hero — packs kept and the space they take. */}
        <HeroBlock>
          <View accessible accessibilityLabel={t(`${stored.length} paquets, ${formatPackSize(used)} sur ${formatPackSize(PACK_BUDGET_BYTES)}`, `${stored.length} pake, ${formatPackSize(used)} sou ${formatPackSize(PACK_BUDGET_BYTES)}`)}>
            <View style={{ flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-between' }}>
              <View>
                <Label size={15}>{t('Paquets', 'Pake')}</Label>
                <StatNumber value={stored.length} size={34} style={{ marginTop: 2 }} />
              </View>
              <View style={{ alignItems: 'flex-end', paddingBottom: 4 }}>
                <StatNumber value={formatPackSize(used).replace('≈ ', '')} size={17} />
                <Label>/ {formatPackSize(PACK_BUDGET_BYTES).replace('≈ ', '')}{packStorageKind === 'async-storage' ? '*' : ''}</Label>
              </View>
            </View>
            <Meter value={pct} style={{ marginTop: 14 }} />
          </View>
        </HeroBlock>

        <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }}>
          <SettingsRow
            icon={Wifi}
            label={t('Wi-Fi seulement', 'Wi-Fi sèlman')}
            accessory={(
              <SettingsSwitch
                value={wifiOnly}
                onValueChange={(v) => { setWifiOnlyState(v); void setWifiOnly(v); }}
                accessibilityLabel={t('Télécharger en Wi-Fi seulement', 'Telechaje sou Wi-Fi sèlman')}
              />
            )}
          />
          {stored.length > 0 ? (
            <SettingsRow
              icon={Trash2}
              tone="danger"
              chevron={false}
              label={t('Tout supprimer', 'Efase tout')}
              onPress={busy !== null ? undefined : confirmRemoveAll}
            />
          ) : null}
        </View>

        <View style={{ marginTop: 8, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border }}>
          <Tabs<string>
            items={[
              { key: 'exam', label: t('Examens', 'Egzamen') },
              { key: 'practice', label: t('Pratique', 'Pratik') },
            ]}
            value={kind}
            onChange={(k) => { setMessage(null); setKind(k as PackKind); }}
            style={{ marginBottom: -1 }}
          />
        </View>
        {kind === 'exam' ? (
          <Segmented
            items={LEVELS.map((l) => ({ key: l.key as string, label: ht ? l.ht : l.fr }))}
            value={level}
            onChange={setLevel}
          />
        ) : null}

        {message ? (
          <Text accessibilityLiveRegion="polite" style={[typeScale.bodyMd, { color: colors.ink }]}>{message}</Text>
        ) : null}

        {rows === null ? (
          <ListSkeleton rows={4} />
        ) : rows.length === 0 ? (
          <EmptyState
            inline
            illustration="offline"
            title={kind === 'exam'
              ? t('Liste des paquets indisponible', 'Lis pake yo pa disponib')
              : t('Pas encore sur ce téléphone', 'Poko sou telefòn sa a')}
            description={kind === 'exam'
              ? t('Connecte-toi une fois pour la charger.', 'Konekte yon fwa pou chaje l.')
              : t('Connecte-toi une fois pour les charger.', 'Konekte yon fwa pou chaje yo.')}
          />
        ) : (
          <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }}>{rows.map(renderRow)}</View>
        )}

        {retired.length > 0 ? (
          <View>
            <SectionTitle title={t('Plus publiés', 'Pa pibliye ankò')} style={{ marginTop: 8, marginBottom: 10 }} />
            <View style={{ borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border }} />
            {retired.map((p) => (
              <View key={p.id} style={{ paddingVertical: 14, gap: 6, borderBottomWidth: 1, borderBottomColor: colors.border }}>
                <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 21, color: colors.ink }}>{packTitle(p, ht)}</Text>
                <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.faint }}>
                  {formatPackSize(p.sizeBytes)}
                </Text>
                <View style={{ alignSelf: 'flex-start', minHeight: 32, justifyContent: 'center', opacity: busy !== null ? 0.5 : 1 }} pointerEvents={busy !== null ? 'none' : 'auto'}>
                  <TextLink
                    small
                    onPress={() => act(p.id, () => removePack(p.id), t('Paquet supprimé.', 'Pake a efase.'))}
                    label={t('Supprimer', 'Efase')}
                    accessibilityLabel={`${t('Supprimer', 'Efase')} : ${packTitle(p, ht)}`}
                    style={{ color: colors.muted }}
                  />
                </View>
              </View>
            ))}
          </View>
        ) : null}
      </ScrollView>
    </SafeAreaView>
  );
}
