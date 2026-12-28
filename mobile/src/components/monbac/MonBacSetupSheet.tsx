/**
 * Mon Bac setup (asked once): class, then the filière (NS IV) or the école
 * visée (après le Bac). Auto-opened only for what is missing; opened from the
 * page title it shows the class and whatever that class needs.
 * Saves through the existing writers: store grade + updateUserGrade, Profil's
 * saveTrack, saveTargetSchool (signed in) or the guest's school key.
 */
import React from 'react';
import { Modal, View, Text, Pressable, ScrollView } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import AsyncStorage from '@react-native-async-storage/async-storage';
import useStore from '../../contexts/store';
import { useTheme, fonts, CORNER } from '../../theme/theme';
import { Press, TextLink } from '../bd';
import { TRACKS, TRACK_LEVEL } from '../../config/trackConfig';
import { updateUserGrade } from '../../services/firebase';
import { useProfileDetails } from '../../hooks/useProfileDetails';
import { fetchCatalogIndex } from '../../utils/examCatalog';
import { isListedExam } from '../../utils/examUtils';
import { schoolOptions, knownSchools, schoolStorageKey } from '../../utils/examSchools';
import { useReduceMotion } from '../../utils/motion';
import { tapLight } from '../../utils/haptics';

type Missing = Array<'grade' | 'track' | 'school'>;

// MB4 (7): school order, so the student finds their class where they expect it.
const CLASSES = [
  { code: '7e', fr: '7ᵉ', ht: '7yèm' },
  { code: '8e', fr: '8ᵉ', ht: '8yèm' },
  { code: '9e', fr: '9ᵉ AF', ht: '9yèm AF' },
  { code: 'NS1', fr: 'NS I', ht: 'NS I' },
  { code: 'NS2', fr: 'NS II', ht: 'NS II' },
  { code: 'NS3', fr: 'NS III', ht: 'NS III' },
  { code: 'NS4', fr: 'NS IV', ht: 'NS IV' },
  { code: 'POSTBAC', fr: 'Après le Bac', ht: 'Apre Bak' },
];
const BAC_TRACKS = TRACKS.filter((tr) => TRACK_LEVEL[tr.code] === 'baccalaureat');

/** A 40pt quiet-fill chip; the chosen one takes the ink fill (MB2: a visible selected state).
 *  MB4 (7): same face and size either way, only the fill and colour change. */
function Option({ label, on, onPress }: { label: string; on: boolean; onPress: () => void }) {
  const { colors } = useTheme();
  return (
    <Pressable
      onPress={onPress}
      accessibilityRole="radio"
      accessibilityState={{ checked: on }}
      accessibilityLabel={label}
      hitSlop={{ top: 2, bottom: 2 }}
    >
      {({ pressed }) => (
        <View style={{
          height: 40, minWidth: 56, paddingHorizontal: 14, borderRadius: CORNER, alignItems: 'center', justifyContent: 'center',
          backgroundColor: on ? colors.ink : colors.surface, opacity: pressed ? 0.7 : 1,
        }}>
          <Text style={{ fontFamily: fonts.medium, fontSize: 15, lineHeight: 20, color: on ? colors.bg : colors.ink }}>{label}</Text>
        </View>
      )}
    </Pressable>
  );
}

function Group({ label, children }: { label: string; children: React.ReactNode }) {
  const { colors } = useTheme();
  return (
    <View style={{ marginTop: 20 }} accessibilityRole="radiogroup" accessibilityLabel={label}>
      <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted }}>{label}</Text>
      <View style={{ flexDirection: 'row', flexWrap: 'wrap', gap: 8, marginTop: 8 }}>{children}</View>
    </View>
  );
}

export default function MonBacSetupSheet({ visible, missing, onDone, onClose }: {
  visible: boolean;
  /** What to ask. Empty = opened by hand: ask the class and what it needs. */
  missing: Missing;
  /** Continuer: saved. */
  onDone: () => void;
  /** Plus tard / backdrop. */
  onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const { colors } = useTheme();
  const reduce = useReduceMotion();
  const { language, grade, track, setGrade, setGradeChosen } = useStore();
  const uid = useStore((s) => s.user?.uid ?? null);
  const profile = useProfileDetails(uid);
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);

  const [g, setG] = React.useState<string | null>(grade);
  const [tr, setTr] = React.useState<string | null>(track);
  const [school, setSchool] = React.useState<string | null>(null);
  // Re-seed each time the sheet opens.
  React.useEffect(() => {
    if (!visible) return;
    setG(grade);
    setTr(BAC_TRACKS.some((x) => x.code === track) ? track : null);
    setSchool(profile.targetSchool);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);
  React.useEffect(() => {
    if (visible && !uid) {
      AsyncStorage.getItem(schoolStorageKey(null)).then((v) => { if (v && v !== 'all') setSchool((cur) => cur ?? v); }).catch(() => {});
    }
  }, [visible, uid]);

  // Catalog schools with ≥ 3 papers, most first, then the rest we know.
  const [schools, setSchools] = React.useState<{ key: string; short: string }[]>(() => knownSchools());
  React.useEffect(() => {
    if (!visible) return;
    let alive = true;
    fetchCatalogIndex().then((idx) => {
      if (!alive || !Array.isArray(idx)) return;
      const univ = idx.filter((e: any) => isListedExam(e) && /univ/i.test(String(e?.level ?? '')));
      const opts = schoolOptions(univ).options;
      const seen = new Set(opts.map((o) => o.key));
      setSchools([...opts.map((o) => ({ key: o.key, short: o.short })), ...knownSchools().filter((k) => !seen.has(k.key))]);
    }).catch(() => {});
    return () => { alive = false; };
  }, [visible]);

  const byHand = missing.length === 0;
  const askGrade = byHand || missing.includes('grade');
  const askTrack = g === 'NS4' && (byHand || askGrade || missing.includes('track'));
  const askSchool = g === 'POSTBAC' && (byHand || askGrade || missing.includes('school'));
  const complete = !!g && (!askTrack || !!tr) && (!askSchool || !!school);

  const save = () => {
    if (!complete || !g) return;
    tapLight();
    if (g !== grade) {
      setGrade(g);
      if (uid) updateUserGrade(uid, g);
    }
    setGradeChosen(true);
    if (askTrack && tr && tr !== track) void profile.saveTrack(tr);
    if (askSchool && school) {
      if (uid) void profile.saveTargetSchool(school);
      else AsyncStorage.setItem(schoolStorageKey(null), school).catch(() => {});
    }
    onDone();
  };

  return (
    <Modal visible={visible} transparent animationType={reduce ? 'none' : 'slide'} onRequestClose={onClose}>
      <Pressable style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.45)' }} onPress={onClose} accessibilityRole="button" accessibilityLabel={t('Fermer', 'Fèmen')} />
      <View
        accessibilityViewIsModal
        style={{ backgroundColor: colors.bg, borderTopLeftRadius: CORNER, borderTopRightRadius: CORNER, paddingHorizontal: 20, paddingTop: 8, paddingBottom: Math.max(20, insets.bottom + 8), maxHeight: '85%' }}
      >
        <View style={{ alignSelf: 'center', width: 36, height: 4, borderRadius: 2, backgroundColor: colors.border }} />
        <ScrollView bounces={false} showsVerticalScrollIndicator={false}>
          <Text accessibilityRole="header" style={{ marginTop: 16, fontFamily: fonts.heading, fontSize: 22, lineHeight: 28, letterSpacing: -0.4, color: colors.ink }}>
            {t('Ton examen', 'Egzamen ou')}
          </Text>
          {askGrade ? (
            <Group label={t('Classe', 'Klas')}>
              {CLASSES.map((c) => <Option key={c.code} label={t(c.fr, c.ht)} on={g === c.code} onPress={() => { tapLight(); setG(c.code); }} />)}
            </Group>
          ) : null}
          {askTrack ? (
            <Group label={t('Filière', 'Filyè')}>
              {BAC_TRACKS.map((x) => <Option key={x.code} label={x.shortLabel} on={tr === x.code} onPress={() => { tapLight(); setTr(x.code); }} />)}
            </Group>
          ) : null}
          {askSchool ? (
            <Group label={t('École visée', 'Lekòl ou vize')}>
              {schools.map((s) => <Option key={s.key} label={s.short} on={school === s.key} onPress={() => { tapLight(); setSchool(s.key); }} />)}
            </Group>
          ) : null}
        </ScrollView>
        <Press
          onPress={complete ? save : undefined}
          accessibilityRole="button"
          accessibilityState={{ disabled: !complete }}
          accessibilityLabel={t('Continuer', 'Kontinye')}
          style={({ pressed }) => ({ marginTop: 20, height: 48, borderRadius: CORNER, alignItems: 'center', justifyContent: 'center', backgroundColor: complete ? colors.azureFill : colors.surfaceAlt, opacity: pressed ? 0.88 : 1 })}
        >
          <Text style={{ fontFamily: fonts.heading, fontSize: 17, color: complete ? '#FFFFFF' : colors.muted }}>{t('Continuer', 'Kontinye')}</Text>
        </Press>
        <View style={{ alignItems: 'center', marginTop: 12 }}>
          <TextLink label={t('Plus tard', 'Pita')} onPress={onClose} style={{ color: colors.muted, fontFamily: fonts.medium }} />
        </View>
      </View>
    </Modal>
  );
}
