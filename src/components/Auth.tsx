import React, { useState, useEffect, useRef } from 'react';
import { Link } from 'react-router-dom';
import { RefreshCw, GraduationCap, Eye, EyeOff, User, LogOut } from './icons';
import { useTranslation } from 'react-i18next';
import useStore from '../contexts/store';
import { loginWithEmailPassword, registerWithEmailPassword, loginWithGoogle, sendPasswordReset, warmAuth } from '../services/authService';
import { redeemReferral, getStoredRef, clearStoredRef } from '../services/referralService';
import { useBodyScrollLock } from '../hooks/useBodyScrollLock';
import { useFocusTrap } from '../hooks/useFocusTrap';
import { useSwipeToDismiss } from '../hooks/useSwipeToDismiss';
import { TRACK_BY_CODE } from '../config/trackConfig';
import '../styles/bd-auth.css';

export function AuthModal({ onClose }) {
  const { t } = useTranslation();
  const storeActiveTab = useStore(state => state.activeTab);
  const [activeTab, setActiveTab] = useState(storeActiveTab || 'signin');
  const [mode, setMode] = useState('auth'); // 'auth' | 'reset'
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [name, setName] = useState('');
  const [showPassword, setShowPassword] = useState(false);
  const [error, setError] = useState('');
  const [success, setSuccess] = useState('');
  const [loading, setLoading] = useState(false);
  // Optional referral code — prefilled from a ?ref invite link if present.
  const [referralCode, setReferralCode] = useState(() => getStoredRef());
  const [referralNote, setReferralNote] = useState('');
  const modalRef = useRef(null);

  // Boot Firebase's popup resolver (gapi + auth iframe) while the student is
  // still reading the form, instead of after they click Google.
  useEffect(() => { warmAuth(); }, []);

  const setUser = useStore(state => state.setUser);
  const isAuthenticated = useStore(state => state.isAuthenticated);
  const language = useStore(state => state.language);
  // Local bilingual helper for referral copy (react-i18next keys aren't defined
  // for these new strings; the app-wide fr/ht `language` flag drives them).
  const tb = (fr, ht) => (language === 'ht' ? ht : fr);

  /**
   * WHY the student is being asked to sign in, and what happens to where they
   * were. Read from the route the sheet opened on, not passed in: the modal is
   * global (Layout renders it as a sibling of the routed <Outlet>), so every
   * page that flips `showAuthModal` would otherwise have to hand it a reason.
   *
   * That same structure IS the destination guarantee: signing in does not
   * navigate, the page underneath stays mounted, and a half-filled form (the
   * /arena school + classe, for instance) is still there when the sheet
   * closes. The copy says so rather than leaving the student to hope.
   *
   * `window.location`, not useLocation(), because this modal is rendered
   * outside a Router in its unit test and a hook would throw there.
   */
  const [openedOn] = useState(() => (typeof window !== 'undefined' ? window.location.pathname : '/'));
  const purpose = React.useMemo(() => {
    const path = openedOn || '/';
    const on = (p) => path === p || path.startsWith(`${p}/`);
    if (on('/arena')) {
      return tb(
        'Inscrire votre école demande un compte : votre place au championnat y est rattachée. Vous reviendrez à ce formulaire — ce que vous avez déjà rempli est conservé.',
        'Enskri lekòl ou mande yon kont : plas ou nan chanpyona a mare avè l. Ou pral tounen nan fòm sa a — sa ou deja ranpli rete la.',
      );
    }
    if (on('/courses')) {
      return tb(
        'Un compte enregistre votre progression dans ce cours. Vous reviendrez à cette leçon.',
        'Yon kont anrejistre pwogrè ou nan kou sa a. Ou pral tounen nan leson sa a.',
      );
    }
    if (on('/exams') || on('/quizzes') || on('/practice') || on('/revision')) {
      return tb(
        'Un compte garde vos résultats et les questions à revoir. Vous reviendrez à cette page.',
        'Yon kont kenbe rezilta ou ak kesyon pou w revize. Ou pral tounen nan paj sa a.',
      );
    }
    if (on('/classement') || on('/jeux') || on('/defi')) {
      return tb(
        'Un compte garde vos XP et votre place au classement. Vous reviendrez à cette page.',
        'Yon kont kenbe XP ou ak plas ou nan klasman an. Ou pral tounen nan paj sa a.',
      );
    }
    if (on('/dashboard') || on('/profile') || on('/study-plan')) {
      return tb(
        'Un compte retrouve votre progression, votre série et votre plan sur tous vos appareils.',
        'Yon kont jwenn pwogrè ou, seri ou ak plan ou sou tout aparèy ou.',
      );
    }
    return tb(
      'Les cours et les vidéos restent accessibles sans compte. Un compte garde votre progression, votre série et votre place au classement.',
      'Kou yo ak videyo yo rete disponib san kont. Yon kont kenbe pwogrè ou, seri ou ak plas ou nan klasman an.',
    );
  }, [openedOn, language]);

  /** Gentle localized note for a redeem rejection. */
  const reasonNote = (reason) => {
    switch (reason) {
      case 'invalid_code': return tb('Code invalide — ton compte est bien créé.', 'Kòd la pa bon — men kont ou kreye byen.');
      case 'already_referred': return tb('Tu as déjà utilisé un code.', 'Ou deja sèvi ak yon kòd.');
      case 'self': return tb('Tu ne peux pas utiliser ton propre code.', 'Ou pa ka sèvi ak pwòp kòd ou.');
      case 'too_old': return tb('Ce code ne peut plus être utilisé.', 'Kòd sa a pa ka itilize ankò.');
      default: return tb('Code non appliqué — ton compte est prêt.', 'Kòd la pa aplike — men kont ou pare.');
    }
  };

  /**
   * Best-effort referral redemption for a NEW account. Updates the success /
   * note UI and clears the stored ref. Never throws — signup already succeeded.
   * Returns true when a code was attempted (so the caller can hold the modal
   * open a touch longer to show the result).
   */
  const redeemForNewUser = async () => {
    const code = (referralCode || getStoredRef()).trim();
    if (!code) return false;
    const result = await redeemReferral(code);
    clearStoredRef();
    if (result.kind === 'ok') {
      setSuccess(tb(
        `🎉 Bonus débloqué : +${result.reward.streakFreeze} gel de série, +${result.reward.xp} XP`,
        `🎉 Bonus debloke : +${result.reward.streakFreeze} jèl seri, +${result.reward.xp} XP`,
      ));
    } else if (result.kind === 'rejected') {
      setReferralNote(reasonNote(result.reason));
    }
    return true;
  };

  // Auth is the source of truth for "am I signed in". Close the modal as soon
  // as the store reports an authenticated session — this covers the case where
  // Firebase auth succeeds but a non-critical follow-up (e.g. a Firestore
  // last_seen write) throws, which would otherwise leave this modal stuck open
  // on top of an already-logged-in app.
  //
  // `confirmingRef` is set synchronously by our own submit handlers before they
  // flip auth state, so when the sign-in/sign-up we initiated succeeds we let
  // its timed close run (preserving the brief confirmation, incl. the signup
  // "check your email" notice). The effect then only auto-closes when auth
  // becomes true by some *other* path (e.g. Firebase's global listener firing
  // after a follow-up write threw). A ref, not the `success` state, so it can't
  // be missed by an intermediate render before setSuccess commits.
  const confirmingRef = useRef(false);
  const autoClosedRef = useRef(false);
  useEffect(() => {
    if (isAuthenticated && !confirmingRef.current && !autoClosedRef.current) {
      autoClosedRef.current = true;
      onClose();
    }
  }, [isAuthenticated, onClose]);

  // Lock the page behind the sheet, trap focus inside it, and enable
  // drag-down-to-dismiss on touch — the .auth-modal element is the scroller.
  useBodyScrollLock();
  useFocusTrap(modalRef);
  const swipe = useSwipeToDismiss(onClose, { scrollRef: modalRef });

  // Set initial focus to the email input when the modal opens
  useEffect(() => {
    const el = modalRef.current?.querySelector('#auth-email');
    if (el instanceof HTMLInputElement) el.focus();
  }, []);

  // Close on Escape key
  useEffect(() => {
    const handleKeyDown = (e) => {
      if (e.key === 'Escape') onClose();
    };
    document.addEventListener('keydown', handleKeyDown);
    return () => document.removeEventListener('keydown', handleKeyDown);
  }, [onClose]);

  // Map a raw Firebase auth error to a friendly, localized message.
  const mapAuthError = (raw) => {
    const code = String(raw || '');
    if (code.includes('auth/invalid-email')) return t('authErrors.invalidEmail');
    if (code.includes('auth/user-not-found')) return t('authErrors.userNotFound');
    if (code.includes('auth/wrong-password')) return t('authErrors.wrongPassword');
    if (code.includes('auth/weak-password')) return t('authErrors.weakPassword');
    if (code.includes('auth/email-already-in-use')) return t('authErrors.emailInUse');
    if (code.includes('auth/invalid-credential')) return t('authErrors.invalidCredential');
    return t('authErrors.generic');
  };

  const handleSubmit = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');
    setLoading(true);

    if (!email || !password) {
      setError(t('authErrors.fillAllFields'));
      setLoading(false);
      return;
    }

    if (activeTab === 'signup' && !name) {
      setError(t('authErrors.enterName'));
      setLoading(false);
      return;
    }

    try {
      let userData;

      if (activeTab === 'signin') {
        userData = await loginWithEmailPassword(email, password);
      } else {
        userData = await registerWithEmailPassword(email, password, name);
      }

      // Mark that we're showing our own confirmation, so the auth-reactive
      // effect lets this timed close run instead of closing instantly.
      confirmingRef.current = true;
      setUser(userData);
      if (activeTab === 'signin') {
        setSuccess(t('auth.signedIn'));
        setTimeout(() => onClose(), 1000);
      } else {
        setSuccess(tb(
          'Compte créé ! Vérifiez votre boîte mail pour activer votre compte.',
          'Kont kreye ! Tcheke bwat imel ou pou aktive kont ou.',
        ));
        // Best-effort referral redemption — never blocks or fails signup.
        const attempted = await redeemForNewUser();
        setTimeout(() => onClose(), attempted ? 3200 : 2500);
      }
    } catch (err) {
      setError(mapAuthError(err.message));
    } finally {
      setLoading(false);
    }
  };

  const handleReset = async (e) => {
    e.preventDefault();
    setError('');
    setSuccess('');

    if (!email) {
      setError(t('authErrors.fillAllFields'));
      return;
    }

    setLoading(true);
    try {
      await sendPasswordReset(email);
      setSuccess(t('auth.resetSent'));
    } catch (err) {
      setError(t('authErrors.resetFailed'));
    } finally {
      setLoading(false);
    }
  };

  const switchMode = (next) => {
    setMode(next);
    setError('');
    setSuccess('');
  };

  const handleGoogleSignIn = async () => {
    setError('');
    setSuccess('');
    setLoading(true);

    try {
      const userData = await loginWithGoogle();
      confirmingRef.current = true;
      setUser(userData);
      setSuccess(t('auth.googleSuccess'));

      // Redeem a referral only for a brand-new Google account (not returning
      // logins). Best-effort — never blocks the sign-in.
      const attempted = userData?.isNewUser ? await redeemForNewUser() : false;
      setTimeout(() => onClose(), attempted ? 3200 : 1000);
    } catch (err) {
      // Ignore if user simply closed the popup
      if (err.message && err.message.includes('popup-closed-by-user')) {
        // Silent ignore - user chose not to sign in
      } else if (err.message && err.message.includes('cancelled-popup-request')) {
        // Also ignore if a new popup request cancelled the previous one
      } else {
        setError(t('authErrors.googleFailed'));
      }
    } finally {
      setLoading(false);
    }
  };

  return (
    <div className="modal-overlay bd-auth-overlay" onClick={onClose} role="dialog" aria-modal="true" aria-labelledby="auth-modal-title">
      <div
        className="auth-modal bd-auth"
        onClick={(e) => e.stopPropagation()}
        ref={modalRef}
        tabIndex={-1}
        style={swipe.style}
        onTouchStart={swipe.onTouchStart}
        onTouchMove={swipe.onTouchMove}
        onTouchEnd={swipe.onTouchEnd}
      >
        <div className="auth-modal__header">
          <h2 id="auth-modal-title" className="auth-modal__title">
            {mode === 'reset' ? t('auth.resetTitle') : t('auth.welcome')}
          </h2>
          <button className="auth-modal__close" onClick={onClose} aria-label={t('auth.close')}>
            ×
          </button>
        </div>

        {mode === 'reset' ? (
          <>
            <p className="text-muted" style={{ marginBottom: '1rem', fontSize: '0.875rem' }}>
              {t('auth.resetBody')}
            </p>
            <form onSubmit={handleReset}>
              <div className="form-field">
                <label className="form-label" htmlFor="reset-email">{t('auth.emailAddress')}</label>
                <input
                  id="reset-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  className="form-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t('auth.emailPlaceholder')}
                  required
                />
              </div>

              {error && <div className="form-message form-message--error" role="alert">{error}</div>}
              {success && <div className="form-message form-message--success" role="status">{success}</div>}

              <button
                type="submit"
                className="button button--primary"
                style={{ width: '100%', marginTop: '0.75rem' }}
                disabled={loading}
              >
                {loading ? t('auth.sending') : t('auth.sendResetLink')}
              </button>
            </form>

            <p className="form-footnote">
              <button type="button" className="form-footnote__link" onClick={() => switchMode('auth')}>
                {t('auth.backToSignIn')}
              </button>
            </p>
          </>
        ) : (
          <>
            {/* A two-way switch (segmented pattern): aria-pressed says which form is shown. */}
            <div className="auth-modal__tabs" role="group" aria-label={`${t('auth.signIn')} / ${t('auth.createAccount')}`}>
              <button
                className={["auth-modal__tab", activeTab === 'signin' ? 'auth-modal__tab--active' : ''].join(' ')}
                onClick={() => setActiveTab('signin')}
                type="button"
                aria-pressed={activeTab === 'signin'}
              >
                {t('auth.signIn')}
              </button>
              <button
                className={["auth-modal__tab", activeTab === 'signup' ? 'auth-modal__tab--active' : ''].join(' ')}
                onClick={() => setActiveTab('signup')}
                type="button"
                aria-pressed={activeTab === 'signup'}
              >
                {t('auth.createAccount')}
              </button>
            </div>

            {/* Why an account is being asked for, and where the student lands
                afterwards. Stated before the fields, not after them. */}
            <p className="text-muted" style={{ margin: '0 0 0.9rem', fontSize: '0.875rem', lineHeight: 1.5 }}>
              {purpose}
            </p>

            {/* Google Sign-In */}
            <div style={{ display: 'grid', gap: '0.5rem', marginBottom: '0.75rem' }}>
              <button
                type="button"
                className="button button--secondary"
                style={{ display: 'inline-flex', alignItems: 'center', gap: '0.5rem' }}
                onClick={handleGoogleSignIn}
                disabled={loading}
              >
                <svg width="18" height="18" viewBox="0 0 48 48" aria-hidden="true">
                  <path fill="#EA4335" d="M24 9.5c3.54 0 6.71 1.22 9.21 3.6l6.85-6.85C35.9 2.38 30.47 0 24 0 14.62 0 6.51 5.38 2.56 13.22l7.98 6.19C12.43 13.72 17.74 9.5 24 9.5z"/>
                  <path fill="#4285F4" d="M46.98 24.55c0-1.57-.15-3.09-.38-4.55H24v9.02h12.94c-.58 2.96-2.26 5.48-4.78 7.18l7.73 6c4.51-4.18 7.09-10.36 7.09-17.65z"/>
                  <path fill="#FBBC05" d="M10.53 28.59a14.5 14.5 0 0 1 0-9.18l-7.98-6.19a24.02 24.02 0 0 0 0 21.56l7.98-6.19z"/>
                  <path fill="#34A853" d="M24 48c6.48 0 11.93-2.13 15.89-5.81l-7.73-6c-2.15 1.45-4.92 2.3-8.16 2.3-6.26 0-11.57-4.22-13.47-9.91l-7.98 6.19C6.51 42.62 14.62 48 24 48z"/>
                </svg>
                {t('auth.continueWithGoogle')}
              </button>
            </div>

            <div className="auth-divider">
              <span className="auth-divider__label">{t('auth.orWithEmail')}</span>
            </div>

            <form onSubmit={handleSubmit}>
              {activeTab === 'signup' && (
                <div className="form-field">
                  <label className="form-label" htmlFor="auth-name">{t('auth.fullName')}</label>
                  <input
                    id="auth-name"
                    type="text"
                    autoComplete="name"
                    className="form-input"
                    value={name}
                    onChange={(e) => setName(e.target.value)}
                    placeholder={t('auth.fullNamePlaceholder')}
                  />
                </div>
              )}

              <div className="form-field">
                <label className="form-label" htmlFor="auth-email">{t('auth.emailAddress')}</label>
                <input
                  id="auth-email"
                  type="email"
                  inputMode="email"
                  autoComplete="email"
                  className="form-input"
                  value={email}
                  onChange={(e) => setEmail(e.target.value)}
                  placeholder={t('auth.emailPlaceholder')}
                  required
                />
              </div>

              <div className="form-field">
                <label className="form-label" htmlFor="auth-password">{t('auth.password')}</label>
                <div className="input-with-action">
                  <input
                    id="auth-password"
                    type={showPassword ? 'text' : 'password'}
                    autoComplete={activeTab === 'signin' ? 'current-password' : 'new-password'}
                    className="form-input"
                    value={password}
                    onChange={(e) => setPassword(e.target.value)}
                    placeholder={t('auth.passwordPlaceholder')}
                    aria-describedby={activeTab === 'signup' ? 'auth-password-rule' : undefined}
                    required
                  />
                  <button
                    type="button"
                    className="input-action"
                    onClick={() => setShowPassword((v) => !v)}
                    aria-label={showPassword ? t('auth.hidePassword') : t('auth.showPassword')}
                    aria-pressed={showPassword}
                  >
                    {showPassword ? <EyeOff size={18} /> : <Eye size={18} />}
                  </button>
                </div>
                {activeTab === 'signup' && (
                  <small id="auth-password-rule" className="form-hint">{t('auth.passwordRule')}</small>
                )}
              </div>

              {activeTab === 'signup' && (
                <div className="form-field">
                  <label className="form-label" htmlFor="auth-referral">
                    {tb('Code d’invitation (facultatif)', 'Kòd envitasyon (opsyonèl)')}
                  </label>
                  <input
                    id="auth-referral"
                    type="text"
                    autoComplete="off"
                    autoCapitalize="characters"
                    className="form-input"
                    value={referralCode}
                    onChange={(e) => setReferralCode(e.target.value.toUpperCase())}
                    placeholder={tb('Un ami vous a invité ?', 'Yon zanmi envite w ?')}
                    maxLength={12}
                    style={{ letterSpacing: '0.15em' }}
                  />
                </div>
              )}

              {activeTab === 'signin' && (
                <div style={{ textAlign: 'right', marginBottom: '0.4rem' }}>
                  <button type="button" className="form-footnote__link" onClick={() => switchMode('reset')}>
                    {t('auth.forgotPassword')}
                  </button>
                </div>
              )}

              {error && <div className="form-message form-message--error" role="alert">{error}</div>}
              {success && <div className="form-message form-message--success" role="status">{success}</div>}
              {referralNote && <div className="form-message" role="status" style={{ color: 'var(--text-muted)' }}>{referralNote}</div>}

              <button
                type="submit"
                className="button button--primary"
                style={{ width: '100%', marginTop: '0.75rem' }}
                disabled={loading}
              >
                {loading ? t('auth.pleaseWait') : (activeTab === 'signin' ? t('auth.signIn') : t('auth.createAccount'))}
              </button>
            </form>

            <p className="form-footnote">
              {activeTab === 'signin'
                ? <>{t('auth.noAccount')} <button type="button" className="form-footnote__link" onClick={() => setActiveTab('signup')}>{t('auth.signUpNow')}</button></>
                : <>{t('auth.hasAccount')} <button type="button" className="form-footnote__link" onClick={() => setActiveTab('signin')}>{t('auth.signInInstead')}</button></>}
            </p>
          </>
        )}
      </div>
    </div>
  );
}

export function UserDropdown({ user, onLogout }) {
  const track = useStore((s) => s.track);
  const language = useStore((s) => s.language);
  const tb = (fr, ht) => (language === 'ht' ? ht : fr);
  const [showTrackSelector, setShowTrackSelector] = React.useState(false);

  const trackInfo = React.useMemo(() => {
    try { return track ? TRACK_BY_CODE[track] : null; } catch { return null; }
  }, [track]);

  return (
    <>
      <div className="dropdown__menu bd-auth-menu">
        <div className="dropdown__item dropdown__item--muted">
          <strong>{user.name}</strong>
          <span className="text-muted" style={{ fontSize: '0.85rem' }}>{user.email}</span>
        </div>
        <div className="dropdown__divider" />
        <Link
          to="/profile"
          className="dropdown__item"
          onClick={() => useStore.getState().setShowUserDropdown(false)}
        >
          <User size={14} /> {tb('Mon profil', 'Pwofil mwen')}
        </Link>
        {trackInfo && (
          <>
            <div className="dropdown__divider" />
            <div className="dropdown__item dropdown__track">
              <span>{tb('Filière', 'Filyè')}</span>
              <span className="dropdown__track-badge" style={{ color: trackInfo.color }}>
                {trackInfo.icon} {trackInfo.shortLabel}
              </span>
            </div>
          </>
        )}
        <div className="dropdown__divider" />
        <button
          className="dropdown__item"
          onClick={() => {
            useStore.getState().setShowUserDropdown(false);
            setShowTrackSelector(true);
          }}
        >
          {track
            ? <><RefreshCw size={14} /> {tb('Changer de filière', 'Chanje filyè')}</>
            : <><GraduationCap size={14} /> {tb('Choisir ma filière', 'Chwazi filyè mwen')}</>}
        </button>
        <div className="dropdown__divider" />
        <button className="dropdown__item" onClick={onLogout}>
          <LogOut size={14} /> {tb('Déconnexion', 'Dekonekte')}
        </button>
      </div>
      {showTrackSelector && (
        <TrackSelectorModal
          currentTrack={track}
          onClose={() => setShowTrackSelector(false)}
          onSelect={() => setShowTrackSelector(false)}
        />
      )}
    </>
  );
}

/** Lazy wrapper so TrackSelector is only loaded when needed */
function TrackSelectorModal({ currentTrack, onClose, onSelect }) {
  const TrackSelector = React.lazy(() => import('./TrackSelector'));
  return (
    <React.Suspense fallback={null}>
      <TrackSelector mode="modal" currentTrack={currentTrack} onClose={onClose} onSelect={onSelect} />
    </React.Suspense>
  );
}