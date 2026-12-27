import React, { useState } from 'react';
import useStore from '../contexts/store';
import '../styles/bd-static.css';

export default function Contact() {
  const language = useStore((s) => s.language);
  const isCreole = language === 'ht';
  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [subject, setSubject] = useState('');
  const [message, setMessage] = useState('');

  const supportEmail = 'info@edlight.org';

  const handleSubmit = (e) => {
    e.preventDefault();
    // Build a mailto link so users can contact without a backend
    const subj = encodeURIComponent(subject || `EdLight Academy Contact de la part de ${name || 'Futur(e) élève / Elèv kap vini'}`);
    const bodyLines = [
      name ? `${isCreole ? 'Non' : 'Nom'}: ${name}` : null,
      email ? `${isCreole ? 'Imèl' : 'Email'}: ${email}` : null,
      '',
      message || ''
    ].filter(Boolean);
    const body = encodeURIComponent(bodyLines.join('\n'));
    const href = `mailto:${supportEmail}?subject=${subj}&body=${body}`;
    window.location.href = href;
  };

  return (
    <div className="bd-wrap bd-page">
      <header className="bd-static-head">
        <h1 className="bd-h1">{isCreole ? 'Kontakte nou' : 'Contactez-nous'}</h1>
        <p className="bd-lead">
          {isCreole
            ? 'Ou gen yon kesyon, yon lide patenarya, oswa yon fidbak? Ekri nou, n ap reponn ou.'
            : 'Une question, une idée de partenariat ou un retour ? Envoyez-nous un message, nous vous répondrons.'}
        </p>
      </header>

      <div className="bd-cols">
        <form className="bd-static-form" onSubmit={handleSubmit}>
          <div className="bd-static-2">
            <div className="bd-static-field">
              <label htmlFor="name">{isCreole ? 'Non ou' : 'Votre nom'}</label>
              <input
                id="name"
                name="name"
                className="bd-static-input"
                type="text"
                value={name}
                onChange={(e) => setName(e.target.value)}
                placeholder="Jane Doe"
                autoComplete="name"
              />
            </div>
            <div className="bd-static-field">
              <label htmlFor="email">Email</label>
              <input
                id="email"
                name="email"
                className="bd-static-input"
                type="email"
                value={email}
                onChange={(e) => setEmail(e.target.value)}
                placeholder="you@email.com"
                autoComplete="email"
                required
              />
            </div>
          </div>
          <div className="bd-static-field">
            <label htmlFor="subject">{isCreole ? 'Sijè' : 'Sujet'}</label>
            <input
              id="subject"
              name="subject"
              className="bd-static-input"
              type="text"
              value={subject}
              onChange={(e) => setSubject(e.target.value)}
              placeholder={isCreole ? 'Mwen gen yon kesyon sou…' : 'J’ai une question à propos de…'}
              autoComplete="off"
            />
          </div>
          <div className="bd-static-field">
            <label htmlFor="message">{isCreole ? 'Mesaj' : 'Message'}</label>
            <textarea
              id="message"
              name="message"
              className="bd-static-input"
              rows={6}
              value={message}
              onChange={(e) => setMessage(e.target.value)}
              placeholder={isCreole ? 'Kijan nou ka ede ou?' : 'Comment pouvons-nous aider ?'}
              required
            />
          </div>
          <div className="bd-static-actions" style={{ marginTop: 4 }}>
            <button type="submit" className="bd-btn bd-btn--primary">{isCreole ? 'Voye mesaj' : 'Envoyer'}</button>
            <span className="bd-static-hint">
              {isCreole ? 'Sa louvri aplikasyon imèl ou.' : 'Cela ouvre votre application e-mail.'}
            </span>
          </div>
        </form>

        <aside>
          <dl className="bd-static-facts" style={{ margin: 0 }}>
            <div>
              <dt>Email</dt>
              <dd><a href={`mailto:${supportEmail}`}>{supportEmail}</a></dd>
            </div>
            <div>
              <dt>GitHub</dt>
              <dd><a href="https://github.com/edlinitiative" target="_blank" rel="noopener noreferrer">edlinitiative</a></dd>
            </div>
            <div>
              <dt>{isCreole ? 'Tan repons' : 'Délai de réponse'}</dt>
              <dd>{isCreole ? '1 a 2 jou travay' : '1 à 2 jours ouvrés'}</dd>
            </div>
          </dl>
        </aside>
      </div>
    </div>
  );
}
