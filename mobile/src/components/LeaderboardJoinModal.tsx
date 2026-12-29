/**
 * LeaderboardJoinModal — join/edit the public leaderboard profile.
 * Mirrors the web form: pseudo (≥1 letter required, never fabricated),
 * optional school, and ville picked département → commune (haitiGeo) with an
 * "Autre ville…" free-text escape. Diaspora goes straight to free text.
 */

import React, { useEffect, useMemo, useState } from 'react';
import { Modal, View, Text, TextInput, TouchableOpacity, ScrollView, KeyboardAvoidingView, Platform } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import SchoolPicker from './SchoolPicker';
import { X, ShieldCheck, ChevronDown, Check } from 'lucide-react-native';
import useStore from '../contexts/store';
import { useTrivia } from '../hooks/useTrivia';
import { isValidAlias } from '../services/leaderboardService';
import { HAITI_DEPARTMENTS, OTHER_CITY, citiesOf, findCity } from '../data/haitiGeo';
import { useColors, typeScale, radius } from '../theme/theme';
import { modalAnimation, isReduceMotionOn } from '../utils/motion';
import { CORNER } from '../theme/theme';
import Icon from './ui/Icon';

function defaultAlias(name?: string | null) {
  const first = String(name || '').trim().split(/\s+/)[0] || '';
  // The auth layer substitutes "Élève"/"Elèv" when Firebase has no name —
  // that's a placeholder, not a real first name, so don't prefill with it.
  if (/^(élève|eleve|elèv|elev)$/i.test(first)) return '';
  return first;
}

/** Bottom-sheet single-select list (replaces the web <select>). */
function OptionSheet({ visible, title, options, onPick, onClose }: {
  visible: boolean; title: string; options: { value: string; label: string }[];
  onPick: (v: string) => void; onClose: () => void;
}) {
  const insets = useSafeAreaInsets();
  const colors = useColors();
  const { language } = useStore();
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);
  return (
    <Modal visible={visible} transparent animationType={modalAnimation(isReduceMotionOn(), 'slide')} onRequestClose={onClose}>
      <TouchableOpacity accessibilityRole="button" style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.55)' }} activeOpacity={1} onPress={onClose} accessibilityLabel={title} />
      <View accessibilityViewIsModal style={{ maxHeight: '70%', backgroundColor: colors.surface, borderTopLeftRadius: radius.hero, borderTopRightRadius: radius.hero, paddingBottom: Math.max(24, insets.bottom + 12) }}>
        <View style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', padding: 16, borderBottomWidth: 1, borderColor: colors.border }}>
          <Text style={[typeScale.title, { color: colors.ink }]}>{title}</Text>
          <TouchableOpacity onPress={onClose} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} accessibilityRole="button" accessibilityLabel={t('Fermer', 'Fèmen')}>
            <Icon as={X} size="md" color={colors.muted} />
          </TouchableOpacity>
        </View>
        <ScrollView>
          {options.map((o) => (
            <TouchableOpacity accessibilityRole="button"
              key={o.value}
              onPress={() => { onPick(o.value); onClose(); }}
              style={{ paddingVertical: 13, paddingHorizontal: 14, minHeight: 48, justifyContent: 'center', borderBottomWidth: 1, borderColor: colors.hairline }}
            >
              <Text style={{ fontSize: 15, color: colors.ink }}>{o.label}</Text>
            </TouchableOpacity>
          ))}
        </ScrollView>
      </View>
    </Modal>
  );
}

/** Field trigger that looks like a select. */
function SelectField({ label, value, placeholder, onPress }: { label: string; value?: string | null; placeholder: string; onPress: () => void }) {
  const colors = useColors();
  return (
    <View style={{ gap: 5 }}>
      <Text style={[typeScale.label, { color: colors.muted }]}>{label}</Text>
      <TouchableOpacity accessibilityRole="button"
        onPress={onPress}
        activeOpacity={0.7}
        style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', borderWidth: 1, borderColor: colors.border, borderRadius: CORNER, paddingHorizontal: 12, paddingVertical: 11, backgroundColor: colors.surfaceAlt }}
      >
        <Text style={{ fontSize: 15, color: value ? colors.ink : colors.faint }}>{value || placeholder}</Text>
        <Icon as={ChevronDown} size="sm" color={colors.faint} />
      </TouchableOpacity>
    </View>
  );
}

export default function LeaderboardJoinModal({ visible, onClose }: { visible: boolean; onClose: () => void }) {
  const insets = useSafeAreaInsets();
  const { user, language } = useStore();
  const colors = useColors();
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const { profile, setLeaderboardOptIn } = useTrivia();

  const [alias, setAlias] = useState('');
  const [school, setSchool] = useState('');
  const [department, setDepartment] = useState('');
  const [cityChoice, setCityChoice] = useState('');
  const [customCity, setCustomCity] = useState('');
  const [saving, setSaving] = useState(false);
  const [sheet, setSheet] = useState<null | 'dept' | 'city'>(null);
  const [schoolPicker, setSchoolPicker] = useState(false);

  // Seed from the saved profile every time the modal opens; legacy free-typed
  // cities snap onto the canonical commune when they match one.
  useEffect(() => {
    if (!visible) return;
    const lb: any = profile?.leaderboard || {};
    setAlias(lb.displayName || defaultAlias(user?.name));
    setSchool(lb.school || '');
    const known = lb.city ? findCity(lb.city) : null;
    if (known) {
      setDepartment(known.department);
      setCityChoice(known.city);
      setCustomCity('');
    } else {
      setDepartment(lb.department || '');
      setCityChoice(lb.city ? OTHER_CITY : '');
      setCustomCity(lb.city || '');
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [visible]);

  const deptCities = useMemo(() => citiesOf(department), [department]);
  const aliasOk = isValidAlias(alias.trim());

  const pickDepartment = (name: string) => {
    setDepartment(name);
    // Diaspora has no commune list → jump straight to the free-text field.
    setCityChoice(name && citiesOf(name).length === 0 ? OTHER_CITY : '');
    setCustomCity('');
  };

  const save = async () => {
    if (!aliasOk || saving) return;
    setSaving(true);
    try {
      const city = cityChoice === OTHER_CITY ? customCity.trim() : cityChoice;
      await setLeaderboardOptIn({
        optedIn: true,
        displayName: alias.trim().slice(0, 24),
        school: school.trim() || null,
        city: city || null,
        department: department || null,
      });
      onClose();
    } finally {
      setSaving(false);
    }
  };

  return (
    <Modal visible={visible} transparent animationType={modalAnimation(isReduceMotionOn(), 'slide')} onRequestClose={onClose}>
      <KeyboardAvoidingView behavior={Platform.OS === 'ios' ? 'padding' : undefined} style={{ flex: 1 }}>
        <TouchableOpacity accessibilityRole="button" style={{ flex: 1, backgroundColor: 'rgba(15,23,42,0.55)' }} activeOpacity={1} onPress={onClose} accessibilityLabel={t('Fermer', 'Fèmen')} />
        <View accessibilityViewIsModal style={{ backgroundColor: colors.bg, borderTopLeftRadius: radius.hero, borderTopRightRadius: radius.hero, padding: 14, paddingBottom: Math.max(30, insets.bottom + 12), gap: 14 }}>
          {/* grabber — decorative, hidden from screen readers */}
          <View
            accessibilityElementsHidden
            importantForAccessibility="no-hide-descendants"
            style={{ alignSelf: 'center', width: 40, height: 4, borderRadius: 2, backgroundColor: colors.border, marginTop: -4, marginBottom: 2 }}
          />
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 8 }}>
            <Icon as={ShieldCheck} size="md" color={colors.successInk} />
            <Text style={[typeScale.title, { flex: 1, color: colors.ink }]}>
              {t('Mon profil de classement', 'Pwofil klasman mwen')}
            </Text>
            <TouchableOpacity onPress={onClose} hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }} accessibilityRole="button" accessibilityLabel={t('Fermer', 'Fèmen')}>
              <Icon as={X} size="md" color={colors.muted} />
            </TouchableOpacity>
          </View>
          <Text style={[typeScale.caption, { color: colors.muted, marginTop: -6 }]}>
            {t(
              'Vous apparaissez avec un pseudo. Vous restez anonyme.',
              'Ou parèt ak yon ti non. Ou rete anonim.',
            )}
          </Text>

          <View style={{ gap: 5 }}>
            <Text style={[typeScale.label, { color: colors.muted }]}>{t('Pseudo affiché', 'Ti non pou afiche')}</Text>
            <TextInput
              value={alias}
              onChangeText={setAlias}
              maxLength={24}
              placeholder={t('Votre pseudo', 'Ti non ou')}
              placeholderTextColor={colors.faint}
              style={{ borderWidth: 1, borderColor: aliasOk || !alias ? colors.border : colors.warn, borderRadius: CORNER, paddingHorizontal: 12, paddingVertical: 11, fontSize: 15, backgroundColor: colors.surfaceAlt, color: colors.ink }}
            />
            {!aliasOk && (
              <Text style={[typeScale.micro, { color: colors.warnInk }]}>
                {t(
                  'Choisissez un pseudo (au moins une lettre) pour apparaître dans le classement.',
                  'Chwazi yon ti non (omwen yon lèt) pou parèt nan klasman an.',
                )}
              </Text>
            )}
          </View>

          {/* Picked from a list, never typed: the school board groups by name,
              so three spellings of one school are three schools with a third
              of the points each — the same reason ville is a dropdown. */}
          <SelectField
            label={t('École (optionnel)', 'Lekòl (opsyonèl)')}
            value={school}
            placeholder={t('Chercher votre école…', 'Chèche lekòl ou…')}
            onPress={() => setSchoolPicker(true)}
          />

          <SelectField
            label={t('Département (optionnel)', 'Depatman (opsyonèl)')}
            value={department}
            placeholder={t('Choisir…', 'Chwazi…')}
            onPress={() => setSheet('dept')}
          />

          {!!department && deptCities.length > 0 && (
            <SelectField
              label={t('Ville (optionnel)', 'Vil (opsyonèl)')}
              value={cityChoice === OTHER_CITY ? t('Autre ville…', 'Lòt vil…') : cityChoice}
              placeholder={t('Choisir…', 'Chwazi…')}
              onPress={() => setSheet('city')}
            />
          )}

          {cityChoice === OTHER_CITY && (
            <TextInput
              value={customCity}
              onChangeText={setCustomCity}
              maxLength={60}
              placeholder={t('Nom de votre ville', 'Non vil ou')}
              placeholderTextColor={colors.faint}
              style={{ borderWidth: 1, borderColor: colors.border, borderRadius: CORNER, paddingHorizontal: 12, paddingVertical: 11, fontSize: 15, backgroundColor: colors.surfaceAlt, color: colors.ink }}
            />
          )}

          <TouchableOpacity
            onPress={save}
            disabled={saving || !aliasOk}
            activeOpacity={0.85}
            accessibilityRole="button"
            accessibilityLabel={t('Confirmer', 'Konfime')}
            accessibilityState={{ disabled: saving || !aliasOk }}
            style={{ flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 8, backgroundColor: colors.azureFill, opacity: saving || !aliasOk ? 0.5 : 1, borderRadius: CORNER, paddingVertical: 14, marginTop: 4 }}
          >
            <Icon as={Check} size="sm" color="#fff" />
            <Text style={[typeScale.titleSm, { color: '#fff' }]}>
              {saving ? '…' : t('Confirmer', 'Konfime')}
            </Text>
          </TouchableOpacity>
        </View>
      </KeyboardAvoidingView>

      <OptionSheet
        visible={sheet === 'dept'}
        title={t('Département', 'Depatman')}
        options={HAITI_DEPARTMENTS.map((d) => ({ value: d.name, label: d.name }))}
        onPick={pickDepartment}
        onClose={() => setSheet(null)}
      />
      <OptionSheet
        visible={sheet === 'city'}
        title={t('Ville', 'Vil')}
        options={[
          ...deptCities.map((c) => ({ value: c, label: c })),
          { value: OTHER_CITY, label: t('Autre ville…', 'Lòt vil…') },
        ]}
        onPick={(v) => { setCityChoice(v); if (v !== OTHER_CITY) setCustomCity(''); }}
        onClose={() => setSheet(null)}
      />
      {/* The ville already chosen scopes the search, which is what actually
          stops duplicates: a national list becomes a handful of names, so the
          school someone is about to re-add is right in front of them. */}
      <SchoolPicker
        visible={schoolPicker}
        commune={cityChoice === OTHER_CITY ? customCity : cityChoice}
        onSelect={(s) => setSchool(s.name)}
        onClose={() => setSchoolPicker(false)}
      />
    </Modal>
  );
}
