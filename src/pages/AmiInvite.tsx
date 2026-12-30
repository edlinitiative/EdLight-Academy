import React from 'react';
import { Link, useParams } from 'react-router-dom';
import '../styles/bd-static.css';
import { normalizeFriendCode } from '../../shared/friends';

/**
 * /amis/:code — where a shared "Ajoute-moi sur EdLight Academy" link lands on
 * the web. Friends live in the app (mobile Mes amis screen); this page shows
 * the code to type there and the way to get the app. It reads nothing and
 * reveals nothing about the student who shared it: the code is all it knows.
 */
export default function AmiInvite() {
  const { code: raw } = useParams();
  const code = normalizeFriendCode(raw);
  return (
    <div className="bd-wrap bd-page">
      <div className="bd-static-404">
        <h1 className="bd-h1">Un ami t’invite sur EdLight Academy</h1>
        {code ? (
          <p className="bd-lead" style={{ marginTop: 12 }}>
            Ouvre l’app, va dans Mes amis et entre le code <strong style={{ letterSpacing: 2 }}>{code}</strong>.
          </p>
        ) : (
          <p className="bd-lead" style={{ marginTop: 12 }}>Ce lien d’invitation n’est pas valide.</p>
        )}
        <div className="bd-static-actions">
          <Link className="bd-btn bd-btn--primary" to="/download">Télécharger l’app</Link>
          <Link className="bd-link" to="/">EdLight Academy</Link>
        </div>
      </div>
    </div>
  );
}
