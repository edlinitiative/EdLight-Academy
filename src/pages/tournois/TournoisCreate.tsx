/**
 * /tournois/nouveau — one page, as in the app: pick a template, name it, done.
 *
 * The poster is the live preview. A template fills the settings (without
 * overwriting what the student already chose by hand). The student picks
 * CATEGORIES and counts, never questions: the server draws them and keeps the
 * keys. The calendar line comes from the same `buildSchedule` the server runs.
 * Signed out, the page is usable and the button asks for the sign-in.
 */
import React, { useMemo, useRef, useState } from 'react';
import { useNavigate } from 'react-router-dom';
import CategoryIcon from '../../components/CategoryIcon';
import { Check } from '../../components/icons';
import useStore from '../../contexts/store';
import { useTrivia } from '../../hooks/useTrivia';
import { TRIVIA_CATEGORIES } from '../../data/triviaData';
import {
  LIMITS,
  SECONDS_PER_QUESTION,
  validateTournamentInput,
  type TeamRule,
  type TournamentFormat,
  type Visibility,
} from '../../../shared/tournois/config';
import { buildSchedule } from '../../../shared/tournois/schedule';
import { creationPayload } from '../../../shared/tournois/creationInput';
import { TOURNAMENT_TEMPLATES, type TournamentTemplate } from '../../../shared/tournois/themes';
import { createTournament, errorMessage } from '../../services/tournoisService';
import { formatWhen, useLang } from './parts';
import TournamentPoster, { GameArtImg, templateVars } from './TournamentPoster';
import ArenaPageHead from '../../components/arena/ArenaPageHead';
import './Tournois.css';

const ALLOWED = TRIVIA_CATEGORIES.map((c) => c.id);
/** "Dans 10 minutes" counts from the click, not from when the page opened. */
const SOON_MS = 10 * 60_000;

function localInput(ms: number): string {
  const d = new Date(ms);
  const pad = (n: number) => String(n).padStart(2, '0');
  return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}T${pad(d.getHours())}:${pad(d.getMinutes())}`;
}

type Opt = string | number;
type Settings = TournamentTemplate['preset'];

function Toggles({ value, options, onChange, label, className = '' }: {
  className?: string; value: Opt; options: Array<{ v: Opt; label: string }>; label: string;
  // The option list is the type guard: onChange only ever receives one of its `v`s.
  onChange: (v: any) => void;
}) {
  return (
    <div className={`tn-field ${className}`}>
      <span className="tn-field__label">{label}</span>
      <div className="tn-toggles" role="group" aria-label={label}>
        {options.map((o) => (
          <button key={String(o.v)} type="button" className="tn-toggle" aria-pressed={value === o.v} onClick={() => onChange(o.v)}>
            {o.label}
          </button>
        ))}
      </div>
    </div>
  );
}

export default function TournoisCreate() {
  const { t, isCreole } = useLang();
  const navigate = useNavigate();
  const user = useStore((s) => s.user);
  const toggleAuthModal = useStore((s) => s.toggleAuthModal);
  const storedGrade = useStore((s) => s.grade);
  const { profile } = useTrivia();

  const [template, setTemplate] = useState<TournamentTemplate>(TOURNAMENT_TEMPLATES[0]);
  const [settings, setSettings] = useState<Settings>(TOURNAMENT_TEMPLATES[0].preset);
  const touched = useRef(new Set<keyof Settings>());
  const [title, setTitle] = useState('');
  const [description, setDescription] = useState('');
  const [start, setStart] = useState<string | null>(null);
  const [teamRule, setTeamRule] = useState<TeamRule>('solo');
  const [teamSize, setTeamSize] = useState(5);
  const [visibility, setVisibility] = useState<Visibility>('public');
  const [creatorPlays, setCreatorPlays] = useState(true);
  const [busy, setBusy] = useState(false);
  const [asked, setAsked] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const nameRef = useRef<HTMLInputElement>(null);
  const themesRef = useRef<HTMLDivElement>(null);

  const { format, categories, secondsPerQuestion, windowHours, roundCount, roundHours, maxPlayers } = settings;
  // The student's own count stays in state; only live rooms go above 20.
  const questionCount = format === 'live' ? settings.questionCount : Math.min(settings.questionCount, 20);
  const set = <K extends keyof Settings>(key: K, value: Settings[K]) => {
    touched.current.add(key);
    setSettings((s) => ({ ...s, [key]: value }));
  };
  const pick = (tpl: TournamentTemplate) => {
    setTemplate(tpl);
    setSettings((s) => {
      const next = { ...tpl.preset };
      touched.current.forEach((k) => { (next as any)[k] = s[k]; });
      return next;
    });
  };

  const inputAt = (startsAt: number) => creationPayload({
    title, description, format, teamRule, teamSize, visibility, categories,
    questionCount, secondsPerQuestion, startsAt, windowHours, roundCount,
    roundHours: format === 'bracket' ? Math.min(roundHours, 48) : roundHours,
    maxPlayers, creatorPlays, theme: template.id,
  });
  const startsFrom = () => (start === null ? Date.now() + SOON_MS : new Date(start).getTime() || 0);
  const startsAt = startsFrom();
  const check = validateTournamentInput(inputAt(startsAt), Date.now(), ALLOWED);
  const bad = new Set(check.ok === false ? check.errors : []);
  // The preview must not vanish while only the name is missing.
  const preview = validateTournamentInput({ ...inputAt(startsAt), title: title.trim() || 'Tournoi' }, Date.now(), ALLOWED);
  const schedule = preview.ok === true ? buildSchedule(preview.config) : null;

  const FORMATS: Array<{ v: TournamentFormat; label: string }> = [
    { v: 'live', label: t('En direct', 'An dirèk') },
    { v: 'window', label: t('Fenêtre ouverte', 'Fenèt louvri') },
    { v: 'rounds', label: t('Manches', 'Manch') },
    { v: 'bracket', label: t('Élimination', 'Eliminasyon') },
  ];
  const formatName = FORMATS.find((f) => f.v === format)!.label;
  const facts = `${formatName} / ${questionCount} ${t('questions', 'kesyon')} / ${secondsPerQuestion} s`;
  const when = useMemo(() => {
    const begin = start === null ? t('Dans 10 min', 'Nan 10 min')
      : start ? formatWhen(new Date(start).getTime(), isCreole) : t('Date à choisir', 'Chwazi dat la');
    if (!schedule || format === 'live') return begin;
    // The end needs the day only: the line stays short on a phone.
    const end = new Date(schedule.endsAt).toLocaleDateString(isCreole ? 'fr-HT' : 'fr-FR', { weekday: 'short', day: 'numeric', month: 'short' });
    return `${begin}, ${t('jusqu’au', 'jiska')} ${end.replace(/ /g, '\u00a0')}`;
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [start, isCreole, format, windowHours, roundCount, roundHours, maxPlayers, !!schedule]);

  const submit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!user?.uid) { toggleAuthModal(); return; }
    const body = inputAt(startsFrom());
    const verdict = validateTournamentInput(body, Date.now(), ALLOWED);
    if (verdict.ok === false) {
      setAsked(true);
      const target = verdict.errors.includes('title') ? nameRef.current
        : verdict.errors.includes('categories') ? themesRef.current?.querySelector('button')
          : verdict.errors.includes('startsAt') ? document.getElementById('tn-start') : null;
      target?.focus();
      target?.scrollIntoView?.({ block: 'center' });
      return;
    }
    setBusy(true);
    setError(null);
    const res = await createTournament({
      ...body,
      displayName: profile?.leaderboard?.displayName || undefined,
      school: profile?.leaderboard?.school || undefined,
      grade: storedGrade || undefined,
    } as any);
    setBusy(false);
    if (res.ok && res.data?.tid) navigate(`/tournois/${res.data.tid}?nouveau=1`);
    else setError(errorMessage(res.error, isCreole));
  };

  const titleError = asked && bad.has('title');
  const action = !user?.uid ? t('Se connecter pour créer', 'Konekte pou kreye')
    : busy ? t('Création…', 'Ap kreye…') : t('Créer le tournoi', 'Kreye tounwa a');

  return (
    <section className="tn tnc">
      <div className="tn__wrap tnc__wrap">
        <ArenaPageHead back="/tournois" backLabel={t('Tournois', 'Tounwa')} title={t('Nouveau tournoi', 'Nouvo tounwa')} />
        <form className="tnc__grid" onSubmit={submit} noValidate style={templateVars(template)}>
          <div className="tnc__side">
            <TournamentPoster template={template} title={title.trim() || t('Ton tournoi', 'Tounwa ou')} lines={[facts, when]} />
            <div className="tnc__action">
              {error && <p className="tn-error" role="alert">{error}</p>}
              <button type="submit" className={`tnc__submit${template.id === 'finale' ? ' is-finale' : ''}`} disabled={busy}>{action}</button>
            </div>
          </div>

          <div className="tnc__form">
            <div className={`tn-field${titleError ? ' is-bad' : ''}`}>
              <label htmlFor="tn-title">{t('Nom du tournoi', 'Non tounwa a')}</label>
              <input ref={nameRef} id="tn-title" type="text" maxLength={LIMITS.titleMax} value={title}
                onChange={(e) => setTitle(e.target.value)}
                placeholder={`${t('Ex.', 'Egz.')} ${isCreole ? template.example[1] : template.example[0]}`} />
              {titleError && <span className="tn-error" role="alert">{t('Donne-lui un nom (3 caractères au moins).', 'Ba li yon non (omwen 3 karaktè).')}</span>}
            </div>

            <div className="tn-field">
              <span className="tn-field__label">{t('Modèle', 'Modèl')}</span>
              <div className="tnc__templates" role="group" aria-label={t('Modèle', 'Modèl')}>
                {TOURNAMENT_TEMPLATES.map((tpl) => {
                  const on = tpl.id === template.id;
                  return (
                    <button key={tpl.id} type="button" className="tnc__template" aria-pressed={on} onClick={() => pick(tpl)}>
                      <span className="tnc__swatch tnp-skin" style={templateVars(tpl)}>
                        <GameArtImg art={tpl.art} />
                        {on && <span className="tnc__check" aria-hidden="true"><Check size={14} /></span>}
                      </span>
                      <span>{isCreole ? tpl.name[1] : tpl.name[0]}</span>
                    </button>
                  );
                })}
              </div>
            </div>

            <Toggles className="tnc__format" label={t('Format', 'Fòma')} value={format} options={FORMATS} onChange={(v: TournamentFormat) => {
              set('format', v);
              // A knockout round lasts two days at most.
              if (v === 'bracket' && roundHours > 48) set('roundHours', 48);
            }} />

            <div className={`tn-field${bad.has('categories') ? ' is-bad' : ''}`}>
              <span className="tn-field__label">{t('Thèmes', 'Tèm')}</span>
              <div ref={themesRef} className="tn-toggles tnc__themes" role="group" aria-label={t('Thèmes', 'Tèm')} aria-describedby={bad.has('categories') ? 'tn-themes-error' : undefined}>
                {TRIVIA_CATEGORIES.map((c) => {
                  const on = categories.includes(c.id);
                  return (
                    <button key={c.id} type="button" className="tn-toggle" aria-pressed={on}
                      aria-describedby={bad.has('categories') ? 'tn-themes-error' : undefined}
                      onClick={() => set('categories', on ? categories.filter((x) => x !== c.id) : [...categories, c.id])}>
                      <CategoryIcon id={c.id} size={16} /> {isCreole ? c.nameHt : c.name}
                    </button>
                  );
                })}
              </div>
              {bad.has('categories') && <span id="tn-themes-error" className="tn-error" role="alert">{t('Choisis au moins un thème.', 'Chwazi omwen yon tèm.')}</span>}
            </div>

            <div className="tnc__pair">
              <Toggles label={format === 'live' ? t('Questions', 'Kesyon') : t('Questions par manche', 'Kesyon pa manch')} value={questionCount}
                options={(format === 'live' ? [5, 10, 15, 20, 30] : [5, 10, 15, 20]).map((n) => ({ v: n, label: String(n) }))}
                onChange={(v: number) => set('questionCount', v)} />
              <Toggles label={t('Temps par question', 'Tan pa kesyon')} value={secondsPerQuestion}
                options={SECONDS_PER_QUESTION.map((s) => ({ v: s as number, label: `${s} s` }))}
                onChange={(v: number) => set('secondsPerQuestion', v)} />
            </div>

            <div className={`tn-field${bad.has('startsAt') ? ' is-bad' : ''}`}>
              <span className="tn-field__label">{t('Quand ?', 'Ki lè ?')}</span>
              <div className="tn-toggles" role="group" aria-label={t('Quand ?', 'Ki lè ?')}>
                <button type="button" className="tn-toggle" aria-pressed={start === null} onClick={() => setStart(null)}>{t('Dans 10 minutes', 'Nan 10 minit')}</button>
                <button type="button" className="tn-toggle" aria-pressed={start !== null} onClick={() => setStart((s) => s ?? localInput(Date.now() + 60 * 60_000))}>{t('Choisir', 'Chwazi')}</button>
              </div>
              {start !== null && (
                <input id="tn-start" type="datetime-local" aria-label={t('Date et heure', 'Dat ak lè')} value={start}
                  min={localInput(Date.now())} aria-invalid={bad.has('startsAt')} aria-describedby={bad.has('startsAt') ? 'tn-start-error' : undefined}
                  onChange={(e) => setStart(e.target.value)} />
              )}
              {bad.has('startsAt') && <span id="tn-start-error" className="tn-error" role="alert">{t('Au moins 2 minutes à l’avance, au plus 60 jours.', 'Omwen 2 minit davans, pa plis pase 60 jou.')}</span>}
            </div>

            {format === 'window' && (
              <Toggles label={t('Durée', 'Dire')} value={windowHours} onChange={(v: number) => set('windowHours', v)} options={[
                { v: 3, label: t('3 heures', '3 èdtan') }, { v: 24, label: t('1 jour', '1 jou') }, { v: 72, label: t('3 jours', '3 jou') },
                { v: 168, label: t('1 semaine', '1 semèn') }, { v: 336, label: t('2 semaines', '2 semèn') },
              ]} />
            )}
            {format === 'rounds' && (
              <div className="tnc__pair">
                <Toggles label={t('Manches', 'Manch')} value={roundCount} onChange={(v: number) => set('roundCount', v)}
                  options={[2, 3, 5, 7, 10].map((n) => ({ v: n, label: String(n) }))} />
                <Toggles label={t('Durée de chaque manche', 'Dire chak manch')} value={roundHours} onChange={(v: number) => set('roundHours', v)} options={[
                  { v: 1, label: t('1 heure', '1 èdtan') }, { v: 24, label: t('1 jour', '1 jou') }, { v: 48, label: t('2 jours', '2 jou') }, { v: 168, label: t('1 semaine', '1 semèn') },
                ]} />
              </div>
            )}
            {format === 'bracket' && (
              <div className="tnc__pair">
                <Toggles label={t('Durée de chaque tour', 'Dire chak tou')} value={Math.min(roundHours, 48)} onChange={(v: number) => set('roundHours', v)} options={[
                  { v: 1, label: t('1 heure', '1 èdtan') }, { v: 6, label: t('6 heures', '6 èdtan') }, { v: 24, label: t('1 jour', '1 jou') }, { v: 48, label: t('2 jours', '2 jou') },
                ]} />
                <Toggles label={t('Joueurs maximum', 'Maksimòm jwè')} value={maxPlayers} onChange={(v: number) => set('maxPlayers', v)}
                  options={[4, 8, 16, 32, 64].map((n) => ({ v: n, label: String(n) }))} />
              </div>
            )}

            <details className="tnc__more">
              <summary>{t('Plus d’options', 'Plis opsyon')}</summary>
              <div className="tnc__morebody">
                <div className="tn-field">
                  <label htmlFor="tn-desc">{t('Message aux joueurs', 'Mesaj pou jwè yo')}</label>
                  <textarea id="tn-desc" maxLength={LIMITS.descriptionMax} value={description} onChange={(e) => setDescription(e.target.value)} />
                </div>
                {format !== 'bracket' && (
                  <Toggles label={t('Équipes', 'Ekip')} value={teamRule} onChange={setTeamRule} options={[
                    { v: 'solo', label: t('Chacun pour soi', 'Chak moun pou tèt li') },
                    { v: 'school', label: t('École contre école', 'Lekòl kont lekòl') },
                    { v: 'grade', label: t('Classe contre classe', 'Klas kont klas') },
                    { v: 'class', label: t('Élèves validés par le prof', 'Elèv pwofesè a apwouve') },
                  ]} />
                )}
                {format !== 'bracket' && teamRule !== 'solo' && (
                  <Toggles label={t('Joueurs comptés', 'Jwè ki konte')} value={teamSize} onChange={setTeamSize}
                    options={[3, 5].map((n) => ({ v: n, label: t(`${n} meilleurs`, `${n} pi bon`) }))} />
                )}
                <Toggles label={t('Visibilité', 'Vizibilite')} value={visibility} onChange={setVisibility} options={[
                  { v: 'public', label: t('Public', 'Piblik') }, { v: 'unlisted', label: t('Non listé', 'Pa nan lis') }, { v: 'private', label: t('Privé', 'Prive') },
                ]} />
                <Toggles label={t('Ton rôle', 'Wòl ou')} value={creatorPlays ? 'play' : 'host'} onChange={(v) => setCreatorPlays(v === 'play')} options={[
                  { v: 'play', label: t('Je joue aussi', 'M ap jwe tou') },
                  { v: 'host', label: t('J’organise seulement', 'M ap òganize sèlman') },
                ]} />
              </div>
            </details>
          </div>
        </form>
      </div>
    </section>
  );
}
