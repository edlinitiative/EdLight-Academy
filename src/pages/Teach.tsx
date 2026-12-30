import React, { useState } from 'react';
import { Link } from 'react-router-dom';
import useStore from '../contexts/store';
import { HAITI_DEPARTMENTS } from '../data/haitiGeo';
import '../styles/bd-static.css';

// Option values are stable keys (stored in Firestore); labels are bilingual.
const SUBJECTS = [
  { value: 'math', fr: 'Mathématiques', ht: 'Matematik' },
  { value: 'physics', fr: 'Physique', ht: 'Fizik' },
  { value: 'chemistry', fr: 'Chimie', ht: 'Chimi' },
  { value: 'economics', fr: 'Économie', ht: 'Ekonomi' },
  { value: 'other', fr: 'Autre matière', ht: 'Lòt matyè' },
];

const LEVELS = [
  { value: '9af', fr: '9e AF', ht: '9e AF' },
  { value: 'ns1', fr: 'NS I', ht: 'NS I' },
  { value: 'ns2', fr: 'NS II', ht: 'NS II' },
  { value: 'ns3', fr: 'NS III', ht: 'NS III' },
  { value: 'ns4', fr: 'NS IV (Bac)', ht: 'NS IV (Bak)' },
];

const EXPERIENCE = [
  { value: '0-2', fr: '0 à 2 ans', ht: '0 a 2 ane' },
  { value: '3-5', fr: '3 à 5 ans', ht: '3 a 5 ane' },
  { value: '6-10', fr: '6 à 10 ans', ht: '6 a 10 ane' },
  { value: '10+', fr: 'Plus de 10 ans', ht: 'Plis pase 10 ane' },
];

type Status = 'idle' | 'sending' | 'sent' | 'error';

export default function Teach() {
  const language = useStore((s) => s.language);
  const ht = language === 'ht';
  const L = (fr: string, kr: string) => (ht ? kr : fr);

  const [name, setName] = useState('');
  const [email, setEmail] = useState('');
  const [whatsapp, setWhatsapp] = useState('');
  const [subjects, setSubjects] = useState<string[]>([]);
  const [levels, setLevels] = useState<string[]>([]);
  const [experience, setExperience] = useState('');
  const [school, setSchool] = useState('');
  const [department, setDepartment] = useState('');
  const [motivation, setMotivation] = useState('');
  const [website, setWebsite] = useState(''); // honeypot — humans never see it
  const [status, setStatus] = useState<Status>('idle');

  const toggle = (list: string[], set: (v: string[]) => void, value: string) =>
    set(list.includes(value) ? list.filter((v) => v !== value) : [...list, value]);

  const canSubmit =
    name.trim() && email.trim() && whatsapp.trim() && school.trim() &&
    subjects.length > 0 && levels.length > 0 && experience && status !== 'sending';

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!canSubmit) return;
    setStatus('sending');
    try {
      const res = await fetch('/api/instructor-apply', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          name, email, whatsapp, subjects, levels, experience,
          school, department, motivation, website,
          lang: ht ? 'ht' : 'fr', source: 'web',
        }),
      });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      setStatus('sent');
    } catch {
      setStatus('error');
    }
  };

  if (status === 'sent') {
    return (
      <div className="bd-wrap bd-page">
        <div className="bd-static-404" role="status">
          <h1 className="bd-h1">{L('Candidature envoyée', 'Aplikasyon ou an ale')}</h1>
          <p className="bd-lead" style={{ marginTop: 12 }}>
            {L(
              'Merci ! Notre équipe examine chaque candidature et vous contactera sur WhatsApp, généralement sous une à deux semaines.',
              'Mèsi ! Ekip nou an gade chak aplikasyon epi n ap kontakte ou sou WhatsApp, anjeneral nan 1 a 2 semèn.'
            )}
          </p>
          <div className="bd-static-actions">
            <Link to="/" className="bd-btn bd-btn--primary">{L('Retour à l’accueil', 'Tounen nan akèy')}</Link>
          </div>
        </div>
      </div>
    );
  }

  return (
    <div className="bd-wrap bd-page">
        <header className="bd-static-head">
          <p className="bd-static-date" style={{ margin: '0 0 10px' }}>{L('Bénévolat, enseignement', 'Benevola, anseyman')}</p>
          <h1 className="bd-h1">
            {L('Enseignez à des milliers d’élèves, où que vous soyez', 'Anseye plizyè milye elèv, kèlkeswa kote ou ye')}
          </h1>
          <p className="bd-lead">
            {L(
              'EdLight Academy recrute des enseignants bénévoles pour créer des leçons vidéo et des exercices dans leur matière. Votre salle de classe devient tout le pays, sur le site et sur l’application mobile.',
              'EdLight Academy ap chèche pwofesè volontè pou kreye leson videyo ak egzèsis nan matyè yo. Klas ou a vin tout peyi a, sou sit la ak nan aplikasyon mobil lan.'
            )}
          </p>
        </header>

        <ol className="bd-static-steps bd-static-steps--3" aria-label={L('Comment ça marche', 'Kijan sa mache')}>
          <li>
            <span className="bd-row__num">1</span>
            <h3 className="bd-h3">{L('Postulez', 'Aplike')}</h3>
            <p>{L('Dites-nous votre matière, vos niveaux et votre expérience.', 'Di nou matyè ou, nivo ou yo ak eksperyans ou.')}</p>
          </li>
          <li>
            <span className="bd-row__num">2</span>
            <h3 className="bd-h3">{L('On vous contacte', 'Nou kontakte ou')}</h3>
            <p>{L('Notre équipe échange avec vous sur WhatsApp pour faire connaissance.', 'Ekip nou an pale ak ou sou WhatsApp pou nou fè konesans.')}</p>
          </li>
          <li>
            <span className="bd-row__num">3</span>
            <h3 className="bd-h3">{L('Vous enseignez', 'Ou anseye')}</h3>
            <p>{L('Vous créez des leçons et obtenez votre profil d’enseignant sur la plateforme.', 'Ou kreye leson epi ou jwenn pwofil pwofesè ou sou platfòm lan.')}</p>
          </li>
        </ol>

        <form className="bd-static-form bd-sec" onSubmit={handleSubmit}>
          <h2 className="bd-h2">{L('Formulaire de candidature', 'Fòm aplikasyon')}</h2>

          <div className="bd-static-2">
            <div className="bd-static-field">
              <label htmlFor="teach-name">{L('Nom complet', 'Non konplè')} *</label>
              <input id="teach-name" className="bd-static-input" type="text" value={name}
                onChange={(e) => setName(e.target.value)} autoComplete="name" required maxLength={120} />
            </div>
            <div className="bd-static-field">
              <label htmlFor="teach-email">Email *</label>
              <input id="teach-email" className="bd-static-input" type="email" value={email}
                onChange={(e) => setEmail(e.target.value)} autoComplete="email" required maxLength={200} />
            </div>
          </div>

          <div className="bd-static-2">
            <div className="bd-static-field">
              <label htmlFor="teach-whatsapp">WhatsApp *</label>
              <input id="teach-whatsapp" className="bd-static-input" type="tel" value={whatsapp}
                onChange={(e) => setWhatsapp(e.target.value)} placeholder="+509 …"
                autoComplete="tel" required maxLength={40} />
              <span className="bd-static-hint">{L('C’est là que nous vous répondrons.', 'Se la n ap reponn ou.')}</span>
            </div>
            <div className="bd-static-field">
              <label htmlFor="teach-school">{L('École actuelle', 'Lekòl kote w ap anseye kounye a')} *</label>
              <input id="teach-school" className="bd-static-input" type="text" value={school}
                onChange={(e) => setSchool(e.target.value)} required maxLength={200}
                placeholder={L('Nom de l’établissement', 'Non etablisman an')} />
            </div>
          </div>

          <fieldset className="bd-static-field bd-static-fieldset">
            <legend>{L('Matières que vous voulez enseigner', 'Matyè ou vle anseye')} *</legend>
            <div className="bd-static-checks" role="group">
              {SUBJECTS.map((s) => (
                <label key={s.value} className="bd-static-check">
                  <input type="checkbox" checked={subjects.includes(s.value)}
                    onChange={() => toggle(subjects, setSubjects, s.value)} />
                  {ht ? s.ht : s.fr}
                </label>
              ))}
            </div>
          </fieldset>

          <fieldset className="bd-static-field bd-static-fieldset">
            <legend>{L('Niveaux', 'Nivo yo')} *</legend>
            <div className="bd-static-checks" role="group">
              {LEVELS.map((l) => (
                <label key={l.value} className="bd-static-check">
                  <input type="checkbox" checked={levels.includes(l.value)}
                    onChange={() => toggle(levels, setLevels, l.value)} />
                  {ht ? l.ht : l.fr}
                </label>
              ))}
            </div>
          </fieldset>

          <div className="bd-static-2">
            <div className="bd-static-field">
              <label htmlFor="teach-exp">{L('Années d’expérience', 'Ane eksperyans')} *</label>
              <select id="teach-exp" className="bd-static-input" value={experience}
                onChange={(e) => setExperience(e.target.value)} required>
                <option value="" disabled>{L('Choisissez…', 'Chwazi…')}</option>
                {EXPERIENCE.map((x) => (
                  <option key={x.value} value={x.value}>{ht ? x.ht : x.fr}</option>
                ))}
              </select>
            </div>
            <div className="bd-static-field">
              <label htmlFor="teach-dept">{L('Département', 'Depatman')}</label>
              <select id="teach-dept" className="bd-static-input" value={department}
                onChange={(e) => setDepartment(e.target.value)}>
                <option value="">{L('Facultatif', 'Si ou vle')}</option>
                {HAITI_DEPARTMENTS.map((d: { name: string }) => (
                  <option key={d.name} value={d.name}>{d.name}</option>
                ))}
                <option value="diaspora">{L('Diaspora (hors d’Haïti)', 'Dyaspora (andeyò Ayiti)')}</option>
              </select>
            </div>
          </div>

          <div className="bd-static-field">
            <label htmlFor="teach-motivation">{L('Pourquoi voulez-vous enseigner sur EdLight Academy ?', 'Poukisa ou vle anseye sou EdLight Academy ?')}</label>
            <textarea id="teach-motivation" className="bd-static-input" rows={5} value={motivation}
              onChange={(e) => setMotivation(e.target.value)} maxLength={2000}
              placeholder={L('Quelques phrases suffisent.', 'Kèk fraz sifi.')} />
          </div>

          {/* Honeypot: visually hidden from humans, present for bots. */}
          <div className="bd-static-hp" aria-hidden="true">
            <label htmlFor="teach-website">Website</label>
            <input id="teach-website" type="text" tabIndex={-1} autoComplete="off"
              value={website} onChange={(e) => setWebsite(e.target.value)} />
          </div>

          {status === 'error' && (
            <p className="bd-static-error" role="alert">
              {L('L’envoi a échoué. Vérifiez votre connexion, puis réessayez.', 'Voye a echwe. Tcheke koneksyon ou, epi eseye ankò.')}
            </p>
          )}

          <div className="bd-static-actions" style={{ marginTop: 4 }}>
            <button type="submit" className="bd-btn bd-btn--primary" disabled={!canSubmit}>
              {status === 'sending' ? L('Envoi…', 'Ap voye…') : L('Envoyer ma candidature', 'Voye aplikasyon mwen')}
            </button>
          </div>
          <p className="bd-static-hint">
            {L(
              'Postuler ne garantit pas une place : chaque candidature est examinée par notre équipe. L’enseignement sur EdLight Academy est bénévole.',
              'Aplike pa garanti yon plas : ekip nou an gade chak aplikasyon. Anseye sou EdLight Academy se yon travay volontè.'
            )}
          </p>
        </form>
    </div>
  );
}
