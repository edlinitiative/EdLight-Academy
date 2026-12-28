import React from 'react';
import { View, Text, TouchableOpacity } from 'react-native';
import { ValueRow, SectionTitle } from '../bd';
import useStore from '../../contexts/store';
import PressableScale from '../ui/PressableScale';
import { useTheme, radiusA } from '../../theme/theme';
import { select, tapLight } from '../../utils/haptics';
import { updateUserGrade } from '../../services/firebase';

/** The four classes the video catalogue covers, as the student reads them. */
const COVERED = [
  { code: 'NS1', label: 'NS I' },
  { code: 'NS2', label: 'NS II' },
  { code: 'NS3', label: 'NS III' },
  { code: 'NS4', label: 'NS IV' },
];

/**
 * "Quelle classe ?" inline (Stitch 02): for a student with no class yet, Home
 * asks right where the content will appear instead of hiding the question in
 * a modal. One tap sets the class (store + user doc, same as
 * WelcomeGradeModal.finish) and Home re-renders for it. The full list (7e–9e,
 * après le Bac) stays one link away in the existing sheet.
 *
 * Tiles carry the NS level alone — no invented old-system names (§0.7).
 */
export default function ClassPickerCard() {
  const { colors, fonts } = useTheme();
  const language = useStore((s) => s.language);
  const user = useStore((s) => s.user);
  const grade = useStore((s) => s.grade);
  const setGrade = useStore((s) => s.setGrade);
  const setGradeChosen = useStore((s) => s.setGradeChosen);
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);

  const choose = (code: string) => {
    select();
    setGrade(code);
    setGradeChosen(true);
    // Fire-and-forget; guests are backfilled at sign-in (App.tsx AuthGate).
    if (user?.uid) updateUserGrade(user.uid, code);
  };

  return (
    <View>
      <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: 20, lineHeight: 24, letterSpacing: -0.4, color: colors.ink }}>
        {t('Quelle classe ?', 'Ki klas ou ?')}
      </Text>
      {/* Four classes in one row of quiet segments; the chosen one is ink blue. */}
      <View accessibilityRole="radiogroup" style={{ flexDirection: 'row', gap: 8, marginTop: 14 }}>
        {COVERED.map((g) => {
          const on = grade === g.code;
          return (
            <PressableScale
              key={g.code}
              onPress={() => choose(g.code)}
              pressedScale={0.97}
              haptic={false}
              accessibilityRole="radio"
              accessibilityState={{ selected: on, checked: on }}
              accessibilityLabel={g.label}
              style={{
                flex: 1, minHeight: 52, alignItems: 'center', justifyContent: 'center',
                borderRadius: radiusA.tile,
                backgroundColor: on ? colors.azureFill : colors.surface,
              }}
            >
              <Text maxFontSizeMultiplier={1.4} style={{ fontFamily: fonts.heading, fontSize: 17, lineHeight: 22, color: on ? '#ffffff' : colors.ink }}>
                {g.label}
              </Text>
            </PressableScale>
          );
        })}
      </View>
      <TouchableOpacity
        onPress={() => { tapLight(); setGradeChosen(false); }}
        accessibilityRole="button"
        accessibilityLabel={t('Autre classe : 7e, 8e, 9e ou après le Bac', 'Lòt klas : 7yèm, 8yèm, 9yèm oswa apre Bak')}
        style={{ minHeight: 44, justifyContent: 'center', alignSelf: 'flex-start', marginTop: 4 }}
      >
        <Text style={{ fontFamily: fonts.bold, fontSize: 15, lineHeight: 19, color: colors.azure }}>
          {t('Autre classe (7e à 9e, après le Bac)', 'Lòt klas (7yèm rive 9yèm, apre Bak)')}
        </Text>
      </TouchableOpacity>
    </View>
  );
}

/** "Comment ça marche" — the three rungs of the ladder, for a first visit. */
export function HowItWorksCard() {
  const { colors, fonts } = useTheme();
  const language = useStore((s) => s.language);
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);
  const steps = [
    { title: t('Regarde la leçon', 'Gade leson an'), body: t('Des vidéos courtes sur le programme du nouveau secondaire', 'Videyo kout sou pwogram nouvo segondè a') },
    { title: t('Pratique', 'Pratike'), body: t('Des questions ciblées pour vérifier que tu as compris', 'Kesyon ki vize pou verifye ou konprann') },
    { title: t('Maîtrise le chapitre', 'Metrize chapit la'), body: t('Le test du chapitre confirme ce que tu sais', 'Tès chapit la konfime sa ou konnen') },
  ];
  return (
    <View>
      <SectionTitle title={t('Comment ça marche', 'Kijan sa mache')} style={{ marginTop: 0 }} />
      {/* A real sequence, so the rows are numbered (Plus Jakarta 800, ink). */}
      {steps.map(({ title, body }, i) => (
        <ValueRow
          key={title}
          accessibilityLabel={`${title}. ${body}`}
          iconNode={(
            <Text style={{ width: 20, textAlign: 'center', fontFamily: fonts.numeral, fontSize: 17, lineHeight: 22, color: colors.azure, fontVariant: ['tabular-nums'] }}>{i + 1}</Text>
          )}
          title={title}
          subtitle={<Text numberOfLines={2} style={{ fontFamily: fonts.regular, fontSize: 15, lineHeight: 20, color: colors.muted, marginTop: 1 }}>{body}</Text>}
          last={i === steps.length - 1}
        />
      ))}
    </View>
  );
}
