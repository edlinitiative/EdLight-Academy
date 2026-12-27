import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import useStore from '../contexts/store';
import { getWebRelease } from '../utils/telemetry';
import { APP_STORE_URL, PLAY_STORE_URL } from '../utils/platform';

export function Footer() {
  const { t } = useTranslation();
  const language = useStore((s) => s.language);
  const setLanguage = useStore((s) => s.setLanguage);
  return (
    <footer className="bd-foot footer">
      <div className="bd-wrap">
        <div className="bd-foot__in">
          <div className="bd-small bd-mute" style={{ maxWidth: 520 }}>
            <strong style={{ color: 'var(--bd-ink)' }}>EdLight Academy</strong>, {t('footer.brandCopy')}{' '}
            {/* The prerendered shell names the parent nonprofit, but React
                replaces it on mount; without this link the rendered app never
                linked back to edlight.org (an Ad Grants reviewer's first check). */}
            <a href="https://edlight.org" className="bd-link bd-link--sm">{t('footer.program')}</a>
          </div>
          <div className="bd-foot__apps">
            <span className="bd-small bd-mute">{language === 'ht' ? 'Aplikasyon an' : "L'application"}</span>
            <a href={APP_STORE_URL} aria-label="App Store"><img src="/assets/appstore-badge.svg" alt="App Store" /></a>
            <a href={PLAY_STORE_URL} aria-label="Google Play"><img src="/assets/googleplay-badge.png" alt="Google Play" /></a>
          </div>
        </div>
        <div className="bd-foot__in" style={{ marginTop: 20 }}>
          <nav className="bd-foot__links" aria-label={t('footer.about')}>
            <Link to="/about">{t('footer.about')}</Link>
            <Link to="/contact">{t('footer.contact')}</Link>
            <Link to="/enseigner">{t('footer.teach')}</Link>
            <Link to="/privacy">{t('footer.privacy')}</Link>
            <Link to="/terms">{t('footer.terms')}</Link>
          </nav>
          {/* The one place, with the profile page, where the language changes
              (Ted: not a toggle on every screen). */}
          <div style={{ display: 'flex', alignItems: 'center', gap: 16 }}>
            <div className="bd-seg" role="group" aria-label="Langue / Lang">
              <button type="button" className={`bd-seg__opt${language !== 'ht' ? ' is-on' : ''}`} aria-pressed={language !== 'ht'} onClick={() => setLanguage('fr')}>Français</button>
              <button type="button" className={`bd-seg__opt${language === 'ht' ? ' is-on' : ''}`} aria-pressed={language === 'ht'} onClick={() => setLanguage('ht')}>Kreyòl</button>
            </div>
            {/* The deployed commit, so a tester's report names the exact build. */}
            <span className="bd-tiny footer__version" data-release={getWebRelease()}>
              © {new Date().getFullYear()} EdLight Academy · {t('footer.version')} {getWebRelease().slice(0, 7)}
            </span>
          </div>
        </div>
      </div>
    </footer>
  );
}
