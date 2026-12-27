import React, { useEffect, useState } from 'react';
import { useLocation } from 'react-router-dom';
import { X } from './icons';
import {
  getMobilePlatform,
  isStandalone,
  PLAY_STORE_URL,
  APP_STORE_URL,
  DOWNLOAD_URL,
} from '../utils/platform';
import useStore from '../contexts/store';
import { trackOutbound } from '../utils/analytics';

const DISMISS_KEY = 'edlight:dl-banner-dismissed';
const DISMISS_DAYS = 14;

/**
 * Where the DESKTOP corner card is allowed to appear.
 *
 * Redesign plan §13 removes "floating controls that cover task content", and
 * §11 requires that "important actions remain clear of tab bars, keyboards,
 * safe areas, and floating help". The card is fixed to the bottom-right, and
 * on a task surface that is where the task's own content sits — on /practice
 * it landed on top of a choice card. It had already been pushed past the
 * landing hero once for exactly this reason (see the scroll gate below); the
 * general rule is the same one.
 *
 * So: this is a prompt for a VISITOR deciding whether EdLight is for them, not
 * for a student who has already started working. It shows on the public pages
 * and stays out of the way everywhere else. The mobile strip is unaffected —
 * it is a top bar, it covers nothing, and a phone visitor is the actual target.
 */
// 2026-12-27 (Boards redesign, Ted): no floating desktop card on any page.
// The app badges live in the footer instead; the mobile strip is unchanged.
const MARKETING_PATHS = new Set<string>([]);

function wasDismissed(): boolean {
  try {
    const ts = Number(localStorage.getItem(DISMISS_KEY) || 0);
    return ts > 0 && Date.now() - ts < DISMISS_DAYS * 24 * 60 * 60 * 1000;
  } catch {
    return false;
  }
}

/** Mirrored by the inline script in the prerendered "/" (pr-android). */
function showsAndroidStrip(): boolean {
  return !isStandalone() && !wasDismissed() && getMobilePlatform() === 'android';
}

function trackDownload(platform: string) {
  trackOutbound('app_download_click', { platform });
}

/**
 * "Get the app" prompt for the website.
 *  • iOS      → nothing here (Apple's native Safari smart banner handles it via
 *               the apple-itunes-app meta tag in index.html).
 *  • Android  → a slim dismissible top strip → Google Play.
 *  • Desktop  → a corner card with a QR code + both store badges.
 * Hidden when already running as the installed app, and after dismissal.
 */
export default function DownloadAppBanner() {
  const { pathname } = useLocation();
  const language = useStore((s) => s.language);
  const isCreole = language === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);

  // The Android strip sits in the flow above the navbar, so it is decided on
  // the first render rather than in the effect below: shown a frame later, it
  // pushed the whole page (the prerendered landing page included) down 61px,
  // a layout shift on every Android visit. The effect then confirms it.
  const [visible, setVisible] = useState(showsAndroidStrip);
  const [platform, setPlatform] = useState<'ios' | 'android' | null>(() => (showsAndroidStrip() ? 'android' : null));

  useEffect(() => {
    if (isStandalone() || wasDismissed()) return;
    const p = getMobilePlatform();
    setPlatform(p);

    // The desktop card is a floating panel in the bottom-right corner, and on
    // the landing page that is exactly where the sign-up card sits — so on a
    // first visit it covered the one action the page exists to get. Asking
    // someone to install the app before they have an account is also the wrong
    // order. Hold it until they've scrolled past the hero and shown interest.
    if (p === null) {
      if (!MARKETING_PATHS.has(pathname)) return;
      const reveal = () => {
        if (window.scrollY < window.innerHeight * 0.9) return;
        setVisible(true);
        window.removeEventListener('scroll', reveal);
      };
      window.addEventListener('scroll', reveal, { passive: true });
      reveal(); // deep-linked mid-page: no scroll event is coming
      return () => window.removeEventListener('scroll', reveal);
    }

    setVisible(true);
  }, [pathname]);

  // Leaving a marketing page for a task page must take the card with it —
  // the effect above only decides whether to START showing it.
  useEffect(() => {
    if (platform === null && !MARKETING_PATHS.has(pathname)) setVisible(false);
  }, [pathname, platform]);

  const dismiss = () => {
    try { localStorage.setItem(DISMISS_KEY, String(Date.now())); } catch { /* ignore */ }
    setVisible(false);
  };

  // iOS is handled by the native Safari banner; render nothing.
  if (!visible || platform === 'ios') return null;

  // ── Android: slim top strip ────────────────────────────────────────────────
  if (platform === 'android') {
    return (
      <div
        role="complementary"
        style={{
          // Normal document flow at the very top of the shell (before the
          // sticky navbar) so it pushes content down instead of overlapping.
          display: 'flex',
          alignItems: 'center',
          gap: 10,
          padding: '8px 12px',
          background: 'var(--surface)',
          borderBottom: '1px solid var(--border)',
        }}
      >
        <button
          onClick={dismiss}
          aria-label={t('Fermer', 'Fèmen')}
          style={{ display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 44, height: 44, flexShrink: 0, background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-500)' }}
        >
          <X size={18} />
        </button>
        <img src="/assets/logo-128.png" alt="" width={32} height={32} style={{ borderRadius: 8 }} />
        <div style={{ flex: 1, minWidth: 0 }}>
          <div style={{ fontSize: 13, fontWeight: 700, color: 'var(--text-900)' }}>EdLight Academy</div>
          <div style={{ fontSize: 11, color: 'var(--text-500)' }}>{t('Plus rapide dans l’app', 'Pi rapid nan app la')}</div>
        </div>
        <a
          href={PLAY_STORE_URL}
          target="_blank"
          rel="noopener noreferrer"
          onClick={() => trackDownload('android')}
          style={{
            background: '#004AAD',
            color: '#fff',
            fontSize: 13,
            fontWeight: 700,
            padding: '8px 16px',
            borderRadius: 999,
            textDecoration: 'none',
            whiteSpace: 'nowrap',
          }}
        >
          {t('Installer', 'Enstale')}
        </a>
      </div>
    );
  }

  // ── Desktop: corner card with QR + badges ──────────────────────────────────
  return (
    <div
      role="complementary"
      style={{
        position: 'fixed',
        bottom: 24,
        right: 24,
        zIndex: 1200,
        width: 300,
        background: 'var(--surface)',
        borderRadius: 20,
        border: '1px solid var(--border)',
        boxShadow: 'var(--shadow-lg)',
        padding: 20,
      }}
    >
      <button
        onClick={dismiss}
        aria-label={t('Fermer', 'Fèmen')}
        style={{ position: 'absolute', top: 6, right: 6, display: 'inline-flex', alignItems: 'center', justifyContent: 'center', width: 44, height: 44, background: 'none', border: 'none', cursor: 'pointer', color: 'var(--text-500)' }}
      >
        <X size={18} />
      </button>
      <div style={{ display: 'flex', alignItems: 'center', gap: 10, marginBottom: 12 }}>
        <img src="/assets/logo-128.png" alt="" width={36} height={36} style={{ borderRadius: 8 }} />
        <div style={{ fontSize: 15, fontWeight: 800, color: 'var(--text-900)' }}>
          {t('EdLight sur mobile', 'EdLight sou mobil')}
        </div>
      </div>
      <p style={{ fontSize: 12.5, color: 'var(--text-500)', lineHeight: 1.5, margin: '0 0 14px' }}>
        {t('Scanne pour installer l’app sur ton téléphone.', 'Eskane pou enstale app la sou telefòn ou.')}
      </p>
      <div style={{ display: 'flex', gap: 14, alignItems: 'center' }}>
        <a href={DOWNLOAD_URL} target="_blank" rel="noopener noreferrer" onClick={() => trackDownload('desktop-qr')} style={{ flexShrink: 0 }}>
          <img src="/assets/download-qr.svg" alt={t('Code QR', 'Kòd QR')} width={92} height={92} style={{ display: 'block', borderRadius: 8 }} />
        </a>
        <div style={{ display: 'flex', flexDirection: 'column', gap: 8 }}>
          <a href={APP_STORE_URL} target="_blank" rel="noopener noreferrer" onClick={() => trackDownload('desktop-ios')} aria-label="Download on the App Store">
            <img src="/assets/appstore-badge.svg" alt="App Store" style={{ height: 34, display: 'block' }} />
          </a>
          <a href={PLAY_STORE_URL} target="_blank" rel="noopener noreferrer" onClick={() => trackDownload('desktop-android')} aria-label="Get it on Google Play">
            <img src="/assets/googleplay-badge.png" alt="Google Play" style={{ height: 34, display: 'block' }} />
          </a>
        </div>
      </div>
    </div>
  );
}
