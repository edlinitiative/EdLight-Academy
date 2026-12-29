/**
 * Start one Bac blanc paper (W2): the paper, its time and points, the ONE
 * sentence the decision needs ("Le chrono ne s'arrête pas."), Commencer,
 * Plus tard. On Mon Bac's small sheet (corner 10 on top, no card inside).
 */
import React from 'react';
import { View, Text, ActivityIndicator } from 'react-native';
import { Timer } from 'lucide-react-native';
import { useTheme, fonts, CORNER } from '../../theme/theme';
import { Press, TextLink, metaLine } from '../bd';
import MonBacSheet from '../monbac/MonBacSheet';
import type { PaperView } from './types';
import { minutesLabel, paperTitle, ptsLabel } from './format';
import Icon from '../ui/Icon';

type T = (fr: string, ht: string) => string;

export default function StartSheet({ paper, t, busy, onStart, onClose }: {
  paper: PaperView | null;
  t: T;
  busy?: boolean;
  onStart: () => void;
  onClose: () => void;
}) {
  const { colors } = useTheme();
  const p = paper;
  const meta = p ? metaLine(minutesLabel(p.minutes, t) || t('sans chrono', 'san kwonomèt'), p.points ? ptsLabel(p.points, t) : '') : '';
  return (
    <MonBacSheet visible={!!p} title={p ? paperTitle(p.subject, p.year) : ''} onClose={onClose}>
      {p ? (
        <View>
          <View style={{ flexDirection: 'row', alignItems: 'center', gap: 6, marginTop: 4 }}>
            <Icon as={Timer} color={colors.muted} size="sm" />
            <Text style={{ fontFamily: fonts.regular, fontSize: 13, lineHeight: 18, color: colors.muted, fontVariant: ['tabular-nums'] }}>{meta}</Text>
          </View>
          {p.minutes ? (
            <Text style={{ marginTop: 12, fontFamily: fonts.regular, fontSize: 15, lineHeight: 22, color: colors.ink }}>
              {t('Le chrono ne s’arrête pas.', 'Kwonomèt la p ap kanpe.')}
            </Text>
          ) : null}
          <Press
            onPress={busy ? undefined : onStart}
            accessibilityRole="button"
            accessibilityLabel={t(`Commencer ${paperTitle(p.subject, p.year)}`, `Kòmanse ${paperTitle(p.subject, p.year)}`)}
            accessibilityState={{ busy: !!busy }}
            style={({ pressed }) => ({ marginTop: 20, height: 48, borderRadius: CORNER, backgroundColor: colors.azureFill, alignItems: 'center', justifyContent: 'center', opacity: pressed ? 0.88 : 1, transform: [{ scale: pressed ? 0.98 : 1 }] })}
          >
            {busy ? <ActivityIndicator color="#FFFFFF" /> : (
              <Text style={{ fontFamily: fonts.headingBold, fontSize: 15, color: '#FFFFFF' }}>{t('Commencer', 'Kòmanse')}</Text>
            )}
          </Press>
          <View style={{ alignItems: 'center', marginTop: 8 }}>
            <TextLink label={t('Plus tard', 'Pita')} onPress={onClose} />
          </View>
        </View>
      ) : null}
    </MonBacSheet>
  );
}
