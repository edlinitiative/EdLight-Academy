/** "Rejoindre avec un PIN": its own page. The PIN up top, the button in the thumb zone. */
import React from 'react';
import { KeyboardAvoidingView, Platform, Text, TextInput, View } from 'react-native';
import { SafeAreaProvider, SafeAreaView } from 'react-native-safe-area-context';
import { ArenaButton, ArenaHeader, ARENA_GUTTER } from './ArenaKit';
import { arenaInputStyle } from './WorkspaceKit';
import { InlineError } from '../states/ErrorState';
import { arenaBoard as C } from '../../theme/arenaTheme';
import { fonts } from '../../theme/theme';

export default function TournoisJoinPage({ ht, pin, onPin, busy, error, onJoin, onClose }: {
  ht: boolean;
  pin: string;
  onPin: (value: string) => void;
  busy: boolean;
  error: string | null;
  onJoin: () => void;
  onClose: () => void;
}) {
  const t = (fr: string, creole: string) => (ht ? creole : fr);
  return (
    // A Modal is its own window: it needs its own safe-area provider.
    <SafeAreaProvider>
      <SafeAreaView style={{ flex: 1, backgroundColor: C.bg }} edges={['top', 'bottom']}>
        <ArenaHeader onBack={onClose} backLabel={t('Fermer', 'Fèmen')} title={t('Rejoindre', 'Antre')} />
        <KeyboardAvoidingView style={{ flex: 1 }} behavior={Platform.OS === 'ios' ? 'padding' : undefined}>
          <View style={{ flex: 1, paddingHorizontal: ARENA_GUTTER, paddingTop: 24, gap: 12 }}>
            <Text style={{ fontFamily: fonts.medium, fontSize: 15, color: C.muted, textAlign: 'center' }}>{t('PIN à 6 chiffres', 'PIN 6 chif')}</Text>
            <TextInput
              testID="tournois-pin"
              accessibilityLabel={t('PIN du tournoi', 'PIN tounwa a')}
              value={pin}
              onChangeText={onPin}
              keyboardType="number-pad"
              maxLength={6}
              autoFocus
              style={[arenaInputStyle, { minHeight: 64, textAlign: 'center', fontFamily: fonts.semibold, fontSize: 28, letterSpacing: 8 }]}
            />
            {error ? <InlineError message={error} /> : null}
          </View>
          <View style={{ paddingHorizontal: ARENA_GUTTER, paddingVertical: 12 }}>
            <ArenaButton
              label={t('Rejoindre', 'Antre')}
              onPress={onJoin}
              busy={busy}
              disabled={pin.trim().length < 6}
              style={{ minHeight: 52 }}
            />
          </View>
        </KeyboardAvoidingView>
      </SafeAreaView>
    </SafeAreaProvider>
  );
}
