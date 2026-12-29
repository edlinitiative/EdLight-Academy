import React, { useState } from 'react';
import {
  View, Text, TextInput, TouchableOpacity, ScrollView, Pressable,
  KeyboardAvoidingView, Platform, StatusBar,
} from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import * as WebBrowser from 'expo-web-browser';
import * as Google from 'expo-auth-session/providers/google';
import * as AppleAuthentication from 'expo-apple-authentication';
import * as Crypto from 'expo-crypto';
import { Eye, EyeOff, Check, AlertCircle, ChevronDown, ChevronUp, PartyPopper, ThumbsUp } from 'lucide-react-native';
import useStore from '../contexts/store';
import { useTheme, touch, CORNER } from '../theme/theme';
import Button from '../components/ui/Button';
import { Press } from '../components/bd';
import AuthBrandBand from '../components/auth/AuthBrandBand';
import {
  loginWithEmailPassword,
  registerWithEmailPassword,
  loginWithGoogleCredential,
  loginWithAppleCredential,
  sendPasswordReset,
} from '../services/authService';
import { redeemReferral, type RedeemResult } from '../services/referralService';
import Confetti from '../components/ui/Confetti';
import PopIn from '../components/ui/PopIn';
import { useContentContainerStyle } from '../components/ui/ContentContainer';
import * as haptics from '../utils/haptics';
import Icon from '../components/ui/Icon';

WebBrowser.maybeCompleteAuthSession();

/**
 * Sign in / sign up. `gated`: the guest hit the exploration limit, so the
 * screen can't be dismissed and asks for an account (AuthModal).
 */
export default function AuthScreen({ gated = false }: { gated?: boolean }) {
  const { setUser, setActiveTab, activeTab, language } = useStore();
  const { colors, fonts, isDark } = useTheme();
  const dangerInk = isDark ? colors.danger : '#B91C1C';
  // Rendered only inside AuthModal (an RN Modal): pad by the root provider's
  // insets instead of a native SafeAreaView, which can measure 0 in a Modal.
  const insets = useSafeAreaInsets();
  const centerColumn = useContentContainerStyle('form');
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  // Themed aliases so the card/text/fields adapt to light + dark.
  const AZURE = colors.azure;
  const INK = colors.ink;
  const MUTED = colors.muted;

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [showPw, setShowPw] = useState(false);
  const [loading, setLoading] = useState(false);
  const [resetSent, setResetSent] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const [focused, setFocused] = useState<'name' | 'email' | 'password' | 'referral' | null>(null);

  // Optional referral code entered at signup (collapsible / secondary).
  const [referralCode, setReferralCode] = useState('');
  const [showReferral, setShowReferral] = useState(false);
  // When a code was redeemed at signup we hold the result + the pending user and
  // show a brief overlay BEFORE flipping auth state (which unmounts this screen).
  const [celebration, setCelebration] = useState<{ result: RedeemResult; user: any } | null>(null);

  // Google OAuth client IDs from the edlight-academy Firebase project.
  // webClientId is the audience Firebase expects for the returned idToken.
  // androidClientId is the OAuth client registered against the Play App
  // Signing SHA-1 (Play-store installs are re-signed with that key). A second
  // Android client (...-8h16t4sk) exists for the upload-key cert if a
  // sideloaded/dev build ever needs it.
  const [, response, promptAsync] = Google.useAuthRequest({
    iosClientId: '618990331083-7snnbt287h2k9b82mkoufloj6um0epl4.apps.googleusercontent.com',
    androidClientId: '618990331083-mk0sbf8s32qtkm9bisvfht0pps351fh4.apps.googleusercontent.com',
    webClientId: '618990331083-lq461c7uqjr6sk389qi1tarcdrgfcobj.apps.googleusercontent.com',
  });

  React.useEffect(() => {
    if (response?.type === 'success') {
      const { authentication } = response;
      if (authentication?.idToken) {
        handleGoogleToken(authentication.idToken, authentication.accessToken ?? undefined);
      }
    }
  }, [response]);

  async function handleGoogleToken(idToken: string, accessToken?: string) {
    setError(null);
    setLoading(true);
    try {
      const user = await loginWithGoogleCredential(idToken, accessToken);
      setUser(user);
    } catch (e: any) {
      setError(e?.message || t('Connexion Google impossible.', 'Koneksyon Google echwe.'));
    } finally {
      setLoading(false);
    }
  }

  // Sign in with Apple — iOS only, and only when the device supports it. The
  // button follows the app theme (isDark), a manual setting, not the OS.
  const [appleAvailable, setAppleAvailable] = useState(false);
  React.useEffect(() => {
    if (Platform.OS !== 'ios') return;
    AppleAuthentication.isAvailableAsync().then(setAppleAvailable).catch(() => setAppleAvailable(false));
  }, []);

  async function handleAppleSignIn() {
    setError(null);
    try {
      // Firebase verifies Apple's token against the SHA-256 of a nonce; we send
      // the hash to Apple and the raw value to Firebase.
      const rawNonce = Array.from(await Crypto.getRandomBytesAsync(16))
        .map((b) => b.toString(16).padStart(2, '0'))
        .join('');
      const hashedNonce = await Crypto.digestStringAsync(Crypto.CryptoDigestAlgorithm.SHA256, rawNonce);
      const credential = await AppleAuthentication.signInAsync({
        requestedScopes: [
          AppleAuthentication.AppleAuthenticationScope.FULL_NAME,
          AppleAuthentication.AppleAuthenticationScope.EMAIL,
        ],
        nonce: hashedNonce,
      });
      if (!credential.identityToken) {
        setError(t('Connexion Apple impossible.', 'Koneksyon Apple echwe.'));
        return;
      }
      const fullName = [credential.fullName?.givenName, credential.fullName?.familyName]
        .filter(Boolean)
        .join(' ');
      setLoading(true);
      const user = await loginWithAppleCredential(credential.identityToken, rawNonce, fullName || undefined);
      setUser(user);
    } catch (e: any) {
      // The user cancelling the native sheet is not an error.
      if (e?.code === 'ERR_REQUEST_CANCELED') return;
      setError(e?.message || t('Connexion Apple impossible.', 'Koneksyon Apple echwe.'));
    } finally {
      setLoading(false);
    }
  }

  async function handleSubmit() {
    if (!email.trim() || !password.trim() || (!isSignIn && !name.trim())) {
      setError(t('Remplis tous les champs.', 'Ranpli tout kaz yo.'));
      return;
    }
    setError(null);
    setLoading(true);
    try {
      if (activeTab === 'signin') {
        const user = await loginWithEmailPassword(email.trim(), password);
        setUser(user);
      } else {
        const user = await registerWithEmailPassword(email.trim(), password, name.trim());
        await finishSignup(user);
      }
    } catch (e: any) {
      setError(e?.message || t('Une erreur est survenue.', 'Yon erè rive.'));
    } finally {
      setLoading(false);
    }
  }

  /**
   * Complete a NEW-account signup. If the learner entered a friend's code, we
   * redeem it best-effort: on a real result (reward or a rejection reason) we
   * show a brief overlay, then flip auth state. A network/auth glitch never
   * blocks signup — we just proceed.
   */
  async function finishSignup(user: any) {
    const code = referralCode.trim();
    if (!code) {
      setUser(user);
      return;
    }
    const result = await redeemReferral(code);
    if (result.kind === 'ok') {
      haptics.success();
      setCelebration({ result, user });
    } else if (result.kind === 'rejected') {
      haptics.warn();
      setCelebration({ result, user });
    } else {
      // 'auth' | 'error' — best-effort, never block signup.
      setUser(user);
    }
  }

  // Auto-continue from the referral overlay into the app.
  React.useEffect(() => {
    if (!celebration) return;
    const ms = celebration.result.kind === 'ok' ? 2600 : 2200;
    const id = setTimeout(() => setUser(celebration.user), ms);
    return () => clearTimeout(id);
  }, [celebration, setUser]);

  /** Gentle localized note for a redeem rejection. */
  function reasonNote(reason: string): string {
    switch (reason) {
      case 'invalid_code':
        return t('Code invalide, mais ton compte est bien créé.', 'Kòd la pa bon, men kont ou kreye byen.');
      case 'already_referred':
        return t('Tu as déjà utilisé un code.', 'Ou deja sèvi ak yon kòd.');
      case 'self':
        return t('Tu ne peux pas utiliser ton propre code.', 'Ou pa ka sèvi ak pwòp kòd ou.');
      case 'too_old':
        return t('Ce code ne peut plus être utilisé sur ce compte.', 'Kòd sa a pa ka itilize sou kont sa a ankò.');
      default:
        return t('Code non appliqué, mais ton compte est prêt.', 'Kòd la pa aplike, men kont ou pare.');
    }
  }

  async function handleReset() {
    if (!email.trim()) {
      setError(t('Entre ton email pour réinitialiser ton mot de passe.', 'Antre imèl ou pou reyinisyalize modpas la.'));
      return;
    }
    setError(null);
    setLoading(true);
    try {
      await sendPasswordReset(email.trim());
      setResetSent(true);
    } catch (e: any) {
      setError(e?.message || t('Une erreur est survenue.', 'Yon erè rive.'));
    } finally {
      setLoading(false);
    }
  }

  function switchTab(tab: 'signin' | 'signup') {
    setActiveTab(tab);
    setError(null);
    setResetSent(false);
  }

  const isSignIn = activeTab === 'signin';

  // Fields (premium pass, Ted 2026-12-28; R6): 52pt, the app's one corner,
  // the tonal surface fill, no border at rest; focus is a 2pt ink ring
  // (always reserved, so the text never shifts). The placeholder names the
  // field (no second label above it); screen readers get accessibilityLabel.
  const FIELD_H = 52;
  const RADIUS = CORNER;
  const fieldStyle = (key: 'name' | 'email' | 'password' | 'referral') => ({
    flexDirection: 'row' as const,
    alignItems: 'center' as const,
    height: FIELD_H,
    borderRadius: RADIUS,
    paddingHorizontal: 14,
    borderWidth: 2,
    backgroundColor: colors.surface,
    borderColor: focused === key ? AZURE : 'transparent',
  });
  const inputStyle = { flex: 1, height: FIELD_H - 4, color: INK, fontFamily: fonts.regular, fontSize: 17 } as const;
  // Social buttons share the fields' height and radius.
  const socialStyle = { height: FIELD_H, borderRadius: RADIUS, flexDirection: 'row' as const, alignItems: 'center' as const, justifyContent: 'center' as const, gap: 10 };
  // R8: the solid black Apple button out-weighed the blue "Se connecter".
  // Light mode now uses Apple's "white with outline" style (HIG: for white or
  // light backgrounds), so the page's one solid action reads first. Dark mode
  // keeps the white style (HIG: black is not for dark backgrounds).
  const appleInk = '#000000';
  const appleGround = '#FFFFFF';
  const appleOutline = isDark ? null : { borderWidth: 1, borderColor: '#000000' };

  const title = gated
    ? t('Crée un compte gratuit pour continuer', 'Kreye yon kont gratis pou kontinye')
    : isSignIn ? t('Se connecter', 'Konekte') : t('Créer un compte', 'Kreye yon kont');

  return (
    <View style={{ flex: 1, backgroundColor: colors.bg }}>
      <StatusBar barStyle="light-content" />
      <KeyboardAvoidingView
        style={{ flex: 1 }}
        behavior={Platform.OS === 'ios' ? 'padding' : undefined}
      >
        <ScrollView alwaysBounceVertical={false}
          style={{ flex: 1 }}
          contentContainerStyle={{ flexGrow: 1, paddingBottom: 28 + insets.bottom }}
          keyboardShouldPersistTaps="handled"
          showsVerticalScrollIndicator={false}
        >
          <AuthBrandBand topInset={insets.top} isDark={isDark} />

          <View style={[{ flexGrow: 1, paddingHorizontal: 20, paddingTop: 28 }, centerColumn]}>
          <Text accessibilityRole="header" style={{ fontFamily: fonts.heading, fontSize: gated ? 22 : 28, lineHeight: gated ? 28 : 34, letterSpacing: gated ? -0.35 : -0.6, color: INK }}>
            {title}
          </Text>

          <View style={{ marginTop: 24, gap: 12 }}>
            {/* R2 (both reviews): the one-tap providers first — most students
                sign in with Google or Apple — then the email form. */}
            <Press
              onPress={() => promptAsync()}
              disabled={loading}
              accessibilityRole="button"
              accessibilityLabel={t('Continuer avec Google', 'Kontinye ak Google')}
              accessibilityState={{ disabled: loading }}
              style={({ pressed }) => ({
                ...socialStyle,
                backgroundColor: pressed ? colors.surfaceAlt : colors.surface,
                opacity: loading ? 0.6 : 1,
              })}
            >
              <GoogleG />
              <Text style={{ color: INK, fontFamily: fonts.bold, fontSize: 17 }}>{t('Continuer avec Google', 'Kontinye ak Google')}</Text>
            </Press>

            {/* Sign in with Apple (App Store 4.8). Apple's native button only
                titles itself in the app's bundle locale (English here), so this
                is the HIG-compliant custom button: the Apple logo, a localized
                "Continue with Apple" title, white with a black outline on light
                (R8), white on dark, and
                the same size as the other provider. */}
            {appleAvailable && (
              <Press
                onPress={handleAppleSignIn}
                disabled={loading}
                accessibilityRole="button"
                accessibilityLabel={t('Continuer avec Apple', 'Kontinye ak Apple')}
                accessibilityState={{ disabled: loading }}
                style={({ pressed }) => ({ ...socialStyle, ...appleOutline, backgroundColor: appleGround, opacity: loading ? 0.6 : pressed ? 0.7 : 1 })}
              >
                <AppleLogo color={appleInk} />
                <Text style={{ color: appleInk, fontFamily: fonts.bold, fontSize: 17 }}>{t('Continuer avec Apple', 'Kontinye ak Apple')}</Text>
              </Press>
            )}
            {/* "ou" on its own: spacing separates the providers from the form, no rules. */}
            <Text style={{ alignSelf: 'center', color: colors.faint, fontFamily: fonts.regular, fontSize: 13, lineHeight: 18 }}>{t('ou', 'oswa')}</Text>

            {!isSignIn && (
              <View>
                <View style={fieldStyle('name')}>
                  <TextInput
                    style={inputStyle}
                    placeholder={t('Nom complet', 'Non konplè')}
                    accessibilityLabel={t('Nom complet', 'Non konplè')}
                    value={name}
                    onChangeText={(v) => { setName(v); setError(null); }}
                    onFocus={() => setFocused('name')}
                    onBlur={() => setFocused(null)}
                    autoCapitalize="words"
                    textContentType="name"
                    placeholderTextColor={colors.faint}
                    selectionColor={AZURE}
                  />
                </View>
              </View>
            )}

            <View>
              <View style={fieldStyle('email')}>
                <TextInput
                  style={inputStyle}
                  placeholder={t('Adresse email', 'Adrès imèl')}
                  accessibilityLabel={t('Adresse email', 'Adrès imèl')}
                  value={email}
                  onChangeText={(v) => { setEmail(v); setError(null); }}
                  onFocus={() => setFocused('email')}
                  onBlur={() => setFocused(null)}
                  keyboardType="email-address"
                  autoCapitalize="none"
                  autoComplete="email"
                  textContentType="emailAddress"
                  placeholderTextColor={colors.faint}
                  selectionColor={AZURE}
                />
              </View>
            </View>

            <View>
              <View style={fieldStyle('password')}>
                <TextInput
                  style={inputStyle}
                  placeholder={isSignIn ? t('Mot de passe', 'Modpas') : t('Mot de passe (6 caractères min.)', 'Modpas (6 karaktè min.)')}
                  accessibilityLabel={t('Mot de passe', 'Modpas')}
                  value={password}
                  onChangeText={(v) => { setPassword(v); setError(null); }}
                  onFocus={() => setFocused('password')}
                  onBlur={() => setFocused(null)}
                  secureTextEntry={!showPw}
                  autoCapitalize="none"
                  textContentType={isSignIn ? 'password' : 'newPassword'}
                  returnKeyType="go"
                  onSubmitEditing={handleSubmit}
                  placeholderTextColor={colors.faint}
                  selectionColor={AZURE}
                />
                <TouchableOpacity
                  onPress={() => setShowPw((v) => !v)}
                  hitSlop={{ top: 12, bottom: 12, left: 12, right: 12 }}
                  accessibilityRole="button"
                  accessibilityLabel={showPw
                    ? t('Masquer le mot de passe', 'Kache modpas')
                    : t('Afficher le mot de passe', 'Montre modpas')}
                >
                  {showPw ? <Icon as={EyeOff} color={colors.muted} size="md" /> : <Icon as={Eye} color={colors.muted} size="md" />}
                </TouchableOpacity>
              </View>
              {isSignIn ? (
                <View style={{ alignSelf: 'flex-end', marginTop: 8 }}>
                  {resetSent ? (
                    <View accessibilityRole="text" accessibilityLiveRegion="polite" style={{ flexDirection: 'row', alignItems: 'center', gap: 4, minHeight: 24 }}>
                      <Icon as={Check} color={colors.success} size="sm" />
                      <Text style={{ color: colors.success, fontFamily: fonts.bold, fontSize: 13 }}>{t('Email envoyé', 'Imèl voye')}</Text>
                    </View>
                  ) : (
                    <Pressable onPress={handleReset} hitSlop={10} accessibilityRole="button" style={{ minHeight: 24, justifyContent: 'center' }}>
                      <Text style={{ color: AZURE, fontFamily: fonts.bold, fontSize: 13 }}>{t('Mot de passe oublié ?', 'Ou bliye modpas ou ?')}</Text>
                    </Pressable>
                  )}
                </View>
              ) : null /* the placeholder already says "6 caractères min." */}
            </View>

            {/* Optional referral code — secondary, collapsible, signup only. */}
            {!isSignIn && (
              <View>
                <TouchableOpacity
                  onPress={() => setShowReferral((v) => !v)}
                  activeOpacity={0.7}
                  style={{ flexDirection: 'row', alignItems: 'center', gap: 6, minHeight: touch.min, alignSelf: 'flex-start' }}
                  accessibilityRole="button"
                  accessibilityState={{ expanded: showReferral }}
                >
                  <Text style={{ color: colors.azure, fontFamily: fonts.bold, fontSize: 15 }}>
                    {t('Un ami t’a invité ? Entre son code', 'Yon zanmi envite w ? Antre kòd li')}
                  </Text>
                  {showReferral ? <Icon as={ChevronUp} color={colors.azure} size="sm" /> : <Icon as={ChevronDown} color={colors.azure} size="sm" />}
                </TouchableOpacity>
                {showReferral && (
                  <View style={[fieldStyle('referral'), { marginTop: 4 }]}>
                    <TextInput
                      style={[inputStyle, { letterSpacing: 2 }]}
                      placeholder={t('Code d’invitation', 'Kòd envitasyon')}
                      accessibilityLabel={t('Code d’invitation', 'Kòd envitasyon')}
                      value={referralCode}
                      onChangeText={(v) => setReferralCode(v.toUpperCase())}
                      onFocus={() => setFocused('referral')}
                      onBlur={() => setFocused(null)}
                      autoCapitalize="characters"
                      autoCorrect={false}
                      maxLength={12}
                      placeholderTextColor={colors.faint}
                      selectionColor={AZURE}
                    />
                  </View>
                )}
              </View>
            )}

            {/* Inline error: a red line that says what to fix, no wash. */}
            {error && (
              <View style={{ flexDirection: 'row', alignItems: 'flex-start', gap: 8 }}>
                <Icon as={AlertCircle} color={dangerInk} size="sm" style={{ marginTop: 1 }} />
                <Text accessibilityRole="alert" style={{ flex: 1, color: dangerInk, fontFamily: fonts.medium, fontSize: 15, lineHeight: 19 }}>{error}</Text>
              </View>
            )}

            {/* The page's one solid action. */}
            <Button
              size="lg"
              fullWidth
              loading={loading}
              onPress={handleSubmit}
              label={isSignIn ? t('Se connecter', 'Konekte') : t('Créer mon compte', 'Kreye kont mwen')}
              style={{ borderRadius: RADIUS, minHeight: FIELD_H, marginTop: 4 }}
            />

          </View>

          <View style={{ flexGrow: 1 }} />
          {gated ? null : (
            <Pressable
              onPress={() => switchTab(isSignIn ? 'signup' : 'signin')}
              accessibilityRole="button"
              hitSlop={8}
              style={{ alignSelf: 'center', marginTop: 28, minHeight: touch.min, justifyContent: 'center' }}
            >
              <Text style={{ color: MUTED, fontFamily: fonts.regular, fontSize: 15, textAlign: 'center' }}>
                {isSignIn ? t('Pas encore de compte ? ', 'Ou pa gen kont ? ') : t('Déjà un compte ? ', 'Ou deja gen yon kont ? ')}
                <Text style={{ color: AZURE, fontFamily: fonts.bold }}>
                  {isSignIn ? t('Créer un compte', 'Kreye yon kont') : t('Se connecter', 'Konekte')}
                </Text>
              </Text>
            </Pressable>
          )}
          </View>
        </ScrollView>
      </KeyboardAvoidingView>

      {/* Referral result overlay — shown briefly before entering the app. */}
      {celebration && (
        <TouchableOpacity accessibilityRole="button"
          activeOpacity={1}
          onPress={() => setUser(celebration.user)}
          style={{ position: 'absolute', top: 0, left: 0, right: 0, bottom: 0, backgroundColor: 'rgba(6,12,24,0.78)', alignItems: 'center', justifyContent: 'center', paddingHorizontal: 28 }}
        >
          {celebration.result.kind === 'ok' && <Confetti fireKey={String(celebration.result.reward.xp)} />}
          <PopIn>
            <View style={{ alignItems: 'center', gap: 10 }}>
              {celebration.result.kind === 'ok'
                ? <Icon as={PartyPopper} color="#ffffff" size={44} />
                : <Icon as={ThumbsUp} color="#ffffff" size={44} />}
              {celebration.result.kind === 'ok' ? (
                <>
                  <Text style={{ color: '#fff', fontFamily: fonts.heading, fontSize: 17, textAlign: 'center' }}>
                    {t('Bonus débloqué !', 'Bonus debloke !')}
                  </Text>
                  <Text style={{ color: '#fff', fontFamily: fonts.medium, fontSize: 15, textAlign: 'center', opacity: 0.95 }}>
                    {t(
                      `+${celebration.result.reward.streakFreeze} gel de série, +${celebration.result.reward.xp} XP`,
                      `+${celebration.result.reward.streakFreeze} jèl seri, +${celebration.result.reward.xp} XP`,
                    )}
                  </Text>
                </>
              ) : celebration.result.kind === 'rejected' ? (
                <Text style={{ color: '#fff', fontFamily: fonts.medium, fontSize: 15, textAlign: 'center', lineHeight: 20 }}>
                  {reasonNote(celebration.result.reason)}
                </Text>
              ) : null}
              <Text style={{ color: '#fff', fontFamily: fonts.regular, fontSize: 13, opacity: 0.8, marginTop: 6 }}>
                {t('Touche pour continuer', 'Touche pou kontinye')}
              </Text>
            </View>
          </PopIn>
        </TouchableOpacity>
      )}
    </View>
  );
}

/** Google's "G", in its brand colours (they stay in dark mode). */
function GoogleG() {
  return (
    <Svg width={18} height={18} viewBox="0 0 48 48">
      <Path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z" />
      <Path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z" />
      <Path fill="#FBBC05" d="M10.53 28.59c-.48-1.45-.76-2.99-.76-4.59s.27-3.14.76-4.59l-7.98-6.19C.92 16.46 0 20.12 0 24c0 3.88.92 7.54 2.56 10.78l7.97-6.19z" />
      <Path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z" />
    </Svg>
  );
}

/** The Apple logo, sized to the 17pt title (HIG: logo height matches the text). */
function AppleLogo({ color }: { color: string }) {
  return (
    <Svg width={16} height={19} viewBox="0 0 814 1000">
      <Path
        fill={color}
        d="M788.1 340.9c-5.8 4.5-108.2 62.2-108.2 190.5 0 148.4 130.3 200.9 134.2 202.2-.6 3.2-20.7 71.9-68.7 141.9-42.8 61.6-87.5 123.1-155.5 123.1s-85.5-39.5-164-39.5c-76.5 0-103.7 40.8-165.9 40.8s-105.6-57-155.5-127C46.7 790.7 0 663 0 541.8c0-194.4 126.4-297.5 250.8-297.5 66.1 0 121.2 43.4 162.7 43.4 39.5 0 101.1-46 176.3-46 28.5 0 130.9 2.6 198.3 99.2zm-234-181.5c31.1-36.9 53.1-88.1 53.1-139.3 0-7.1-.6-14.3-1.9-20.1-50.6 1.9-110.8 33.7-147.1 75.8-28.5 32.4-55.1 83.6-55.1 135.5 0 7.8 1.3 15.6 1.9 18.1 3.2.6 8.4 1.3 13.6 1.3 45.4 0 102.5-30.4 135.5-71.3z"
      />
    </Svg>
  );
}
