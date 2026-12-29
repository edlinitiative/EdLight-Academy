import React from 'react';
import { Modal, View, TouchableOpacity } from 'react-native';
import { X } from 'lucide-react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import useStore from '../contexts/store';
import { useColors } from '../theme/theme';
import AuthScreen from '../screens/AuthScreen';
import { useReduceMotion } from '../utils/motion';
import Icon from './ui/Icon';

export default function AuthModal() {
  const showAuthModal = useStore((s) => s.showAuthModal);
  const isAuthenticated = useStore((s) => s.isAuthenticated);
  const guestInteractionCount = useStore((s) => s.guestInteractionCount);
  const setShowAuthModal = useStore((s) => s.setShowAuthModal);
  const language = useStore((s) => s.language);
  const colors = useColors();
  const reduce = useReduceMotion();
  // Root-provider insets (context crosses the Modal portal). The old fixed
  // top: 56 / paddingTop: 60 sat under the status bar on Dynamic Island phones.
  const insets = useSafeAreaInsets();
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);

  const visible = showAuthModal && !isAuthenticated;
  const dismissable = guestInteractionCount < 5;

  return (
    <Modal
      visible={visible}
      animationType={reduce ? 'none' : 'slide'}
      onRequestClose={dismissable ? () => setShowAuthModal(false) : undefined}
    >
      <View style={{ flex: 1, backgroundColor: colors.bg }} accessibilityViewIsModal>

        {/* Not dismissable = the guest hit the exploration limit: AuthScreen
            asks for an account in its title. */}
        <AuthScreen gated={!dismissable} />
        {/* After the screen, so the close button sits above its scroll view for touches too. */}
        {dismissable && (
          <TouchableOpacity
            onPress={() => setShowAuthModal(false)}
            style={{
              position: 'absolute',
              top: insets.top + 8,
              right: 16,
              zIndex: 100,
              width: 44,
              height: 44,
              alignItems: 'center',
              justifyContent: 'center',
            }}
            accessibilityRole="button"
            accessibilityLabel={t('Fermer', 'Fèmen')}
          >
            {/* White: it sits on AuthScreen's ink-blue brand band. */}
            <Icon as={X} color="#FFFFFF" size="lg" />
          </TouchableOpacity>
        )}
      </View>
    </Modal>
  );
}
