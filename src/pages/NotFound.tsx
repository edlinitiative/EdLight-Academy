import React from 'react';
import { Link } from 'react-router-dom';
import { useTranslation } from 'react-i18next';
import '../styles/bd-static.css';

/**
 * Branded, in-app 404 page (rendered by the catch-all route in App.tsx).
 * Keeps the user inside the product with clear routes back home and to the
 * course catalog, instead of a dead browser error.
 */
export default function NotFound() {
  const { t } = useTranslation();
  return (
    <div className="bd-wrap bd-page">
      <div className="bd-static-404">
        <p className="bd-static-404__code" aria-hidden="true">{t('notFound.code', '404')}</p>
        <h1 className="bd-h1">{t('notFound.title')}</h1>
        <p className="bd-lead" style={{ marginTop: 12 }}>{t('notFound.body')}</p>
        <div className="bd-static-actions">
          <Link className="bd-btn bd-btn--primary" to="/">
            {t('notFound.home')}
          </Link>
          <Link className="bd-link" to="/courses">
            {t('notFound.courses')}
          </Link>
        </div>
      </div>
    </div>
  );
}
