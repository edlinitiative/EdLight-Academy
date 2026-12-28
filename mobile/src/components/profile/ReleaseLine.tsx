import React, { useMemo, useState } from 'react';
import { Text, type StyleProp, type TextStyle } from 'react-native';
import { useTheme } from '../../theme/theme';
import { getBuildInfo, releaseLabel } from '../../services/telemetry';

/**
 * "Version 1.6.1" right under Profil's last row. Testers still need the exact binary
 * and OTA update: a tap reveals the full line ("1.6.1 (61) · mise à jour
 * 1a2b3c4d · runtime 1.6.1"), selectable so it can be copied.
 */
export default function ReleaseLine({ lang, style }: { lang: 'fr' | 'ht'; style?: StyleProp<TextStyle> }) {
  const { colors, typeScale } = useTheme();
  const [details, setDetails] = useState(false);
  const full = useMemo(() => releaseLabel(lang), [lang]);
  const short = useMemo(() => {
    const v = getBuildInfo().appVersion;
    return typeof v === 'string' ? v : full;
  }, [full]);
  const word = lang === 'ht' ? 'Vèsyon' : 'Version';
  return (
    <Text
      selectable
      onPress={() => setDetails((d) => !d)}
      accessibilityLabel={`${word} ${full}`}
      // Right under the last row, aligned with the rows' text; 13 muted (premium pass, round 6).
      style={[typeScale.caption, { fontSize: 13, lineHeight: 18, color: colors.muted, marginTop: 12 }, style]}
    >
      {word} {details ? full : short}
    </Text>
  );
}
