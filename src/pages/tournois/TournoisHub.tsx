/**
 * /tournois — the tournaments hub.
 *
 * Create one, join one with a PIN, watch the public ones, find your own.
 * Boards (2026-12-27): a white Academy page. Tournaments are sheet rows
 * (title, facts, players, state); the PIN is one fill block beside them;
 * "Créer un tournoi" is the one primary action. The empty list is an
 * invitation, and a guest is asked to sign in once.
 * Ted, 2026-09-23: "allow people to create their own tournament and play …
 * people can loop in to see the game, they can decide to make the visibility
 * public or not." Only PUBLIC tournaments are listed here; unlisted and
 * private ones are reached by their link or PIN.
 */
import React, { useEffect, useState } from 'react';
import { Link, useNavigate } from 'react-router-dom';
import { Plus } from '../../components/icons';
import useStore from '../../contexts/store';
import {
  formatLabel,
  listMine,
  listPublic,
  type MyTournament,
  type Tournament,
} from '../../services/tournoisService';
import { formatWhen, useLang } from './parts';
import ArenaPageHead from '../../components/arena/ArenaPageHead';
import { Skeleton } from '../../components/Skeleton';
import { ErrorState, LoadingState } from '../../components/StateViews';
import '../../styles/bd-arena.css';

function StateLabel({ t: tour }: { t: Pick<Tournament, 'state' | 'startsAt'> }) {
  const { t } = useLang();
  if (tour.state === 'running') return <span className="bd-tn-state is-live"><span className="bd-arena-live" aria-hidden="true" />{t('En cours', 'Ap jwe')}</span>;
  if (tour.state === 'finished') return <span className="bd-tn-state">{t('Terminé', 'Fini')}</span>;
  if (tour.state === 'cancelled') return <span className="bd-tn-state is-warn">{t('Annulé', 'Anile')}</span>;
  return <span className="bd-tn-state is-soon">{t('À venir', 'Pou vini')}</span>;
}

/** One tournament as one sheet row: title and facts, the state at the right. */
export function TournamentTile({ tour }: { tour: Tournament }) {
  const { t, isCreole } = useLang();
  const rule = tour.teamRule === 'school' ? t('École vs école', 'Lekòl vs lekòl')
    : tour.teamRule === 'grade' ? t('Classe vs classe', 'Klas vs klas')
      : tour.teamRule === 'class' ? t('Classe vérifiée', 'Klas verifye') : null;
  return (
    <Link to={`/tournois/${tour.id}`} className="bd-row bd-row--link bd-tn-row">
      <div className="bd-row__main">
        <div className="bd-row__title">{tour.title}</div>
        <div className="bd-tiny bd-num">
          {formatLabel(tour.format, isCreole)}{rule ? ` · ${rule}` : ''} · {formatWhen(tour.startsAt, isCreole)} · {t('par', 'pa')} {tour.creatorName}
        </div>
      </div>
      <span className="bd-small bd-mute bd-num bd-tn-row__players" aria-label={t(`${tour.playerCount} joueurs`, `${tour.playerCount} jwè`)}>
        {tour.playerCount} {t(tour.playerCount > 1 ? 'joueurs' : 'joueur', 'jwè')}
      </span>
      <StateLabel t={tour} />
    </Link>
  );
}

export default function TournoisHub() {
  const { t, isCreole } = useLang();
  const navigate = useNavigate();
  const user = useStore((s) => s.user);
  const toggleAuthModal = useStore((s) => s.toggleAuthModal);
  const [open, setOpen] = useState<Tournament[] | null>(null);
  const [finished, setFinished] = useState<Tournament[]>([]);
  const [mine, setMine] = useState<MyTournament[]>([]);
  const [pin, setPin] = useState('');
  const [loadError, setLoadError] = useState(false);
  // Bumped by "Réessayer" so a failed list can be fetched again in place.
  const [reloadKey, setReloadKey] = useState(0);

  useEffect(() => {
    let alive = true;
    setLoadError(false);
    if (reloadKey > 0) setOpen(null);
    listPublic('open').then((r) => alive && setOpen(r)).catch(() => { if (alive) { setOpen([]); setLoadError(true); } });
    listPublic('finished').then((r) => alive && setFinished(r)).catch(() => {});
    return () => { alive = false; };
  }, [reloadKey]);

  useEffect(() => {
    if (!user?.uid) { setMine([]); return; }
    listMine(user.uid).then(setMine).catch(() => setMine([]));
  }, [user?.uid]);

  const goPin = (e: React.FormEvent) => {
    e.preventDefault();
    const clean = pin.replace(/\D/g, '');
    if (clean.length === 6) navigate(`/tournois/rejoindre?pin=${clean}`);
  };

  const create = () => {
    if (!user?.uid) toggleAuthModal();
    else navigate('/tournois/nouveau');
  };

  const signedIn = !!user?.uid;
  // With no public tournament, the empty list itself carries the create
  // button — so the title row does not repeat it.
  const listEmpty = open !== null && open.length === 0 && !loadError;

  return (
    <div className="bd-wrap bd-tn-hub">
      <ArenaPageHead
        title={t('Tournois', 'Tounwa')}
        sub={t(
          'Monte un tournoi pour ta classe ou ton école, ou entre dans celui d’un ami avec son PIN.',
          'Monte yon tounwa pou klas ou oswa lekòl ou, oswa antre nan tounwa yon zanmi ak PIN li.',
        )}
        actions={listEmpty ? undefined : (
          <button type="button" className="bd-btn bd-btn--primary" onClick={create}>
            <Plus size={18} aria-hidden="true" /> {t('Créer un tournoi', 'Kreye yon tounwa')}
          </button>
        )}
      />

      <div className="bd-tn-layout">
        <div className="bd-tn-main">
          <section aria-labelledby="tn-public-title">
            <div className="bd-sech">
              <h2 id="tn-public-title" className="bd-h2">{t('Tournois publics', 'Tounwa piblik')}</h2>
              {!listEmpty && <span className="bd-tiny">{t('Tout le monde peut les regarder.', 'Tout moun ka gade yo.')}</span>}
            </div>
            {open === null ? (
              <LoadingState label={t('Chargement des tournois…', 'N ap chaje tounwa yo…')}>
                <div className="bd-sheet" aria-hidden="true">
                  {Array.from({ length: 4 }).map((_, i) => <div key={i} className="bd-row"><Skeleton height={36} radius={0} /></div>)}
                </div>
              </LoadingState>
            ) : loadError ? (
              /* A failed fetch is not an empty list: say so and offer a retry.
                 PIN entry and "Créer" stay usable beside it. */
              <ErrorState
                compact
                title={t('Liste indisponible', 'Lis la pa disponib')}
                message={t('Impossible de charger la liste pour l’instant.', 'Nou pa ka chaje lis la kounye a.')}
                offlineMessage={t('Tu es hors ligne. Reconnecte-toi pour voir les tournois publics.', 'Ou pa sou entènèt. Rekonekte pou wè tounwa piblik yo.')}
                onRetry={() => setReloadKey((k) => k + 1)}
                retryLabel={t('Réessayer', 'Eseye ankò')}
              />
            ) : open.length === 0 ? (
              /* An empty list is an invitation, not a panel announcing nothing. */
              <div className="bd-fill bd-tn-empty" role="status">
                <p className="bd-mute">
                  {t('Aucun tournoi public en ce moment. Lance le premier : toute l’Arène pourra le suivre.', 'Pa gen tounwa piblik kounye a. Lanse premye a : tout Arèn nan ap ka swiv li.')}
                </p>
                <button type="button" className="bd-btn bd-btn--primary" onClick={create}>
                  <Plus size={18} aria-hidden="true" /> {t('Créer un tournoi', 'Kreye yon tounwa')}
                </button>
              </div>
            ) : (
              <div className="bd-sheet">
                {open.map((x) => <TournamentTile key={x.id} tour={x} />)}
              </div>
            )}
          </section>

          {finished.length > 0 && (
            <section className="bd-sec" aria-labelledby="tn-finished-title">
              <div className="bd-sech"><h2 id="tn-finished-title" className="bd-h2">{t('Récemment terminés', 'Fèk fini')}</h2></div>
              <div className="bd-sheet">
                {finished.map((x) => <TournamentTile key={x.id} tour={x} />)}
              </div>
            </section>
          )}
        </div>

        <aside className="bd-tn-side">
          <form className="bd-fill bd-tn-pin" onSubmit={goPin} aria-labelledby="tn-pin-title">
            <h2 id="tn-pin-title" className="bd-h3">{t('Rejoindre avec un PIN', 'Antre ak yon PIN')}</h2>
            <label htmlFor="tn-pin-input" className="bd-tiny">
              {t('Le PIN à six chiffres que l’organisateur a partagé', 'PIN sis chif òganizatè a pataje a')}
            </label>
            <div className="bd-tn-pin__row">
              <input
                id="tn-pin-input"
                className="bd-tn-pin__input"
                inputMode="numeric"
                autoComplete="off"
                maxLength={7}
                placeholder="000 000"
                value={pin}
                onChange={(e) => setPin(e.target.value.replace(/[^\d ]/g, ''))}
              />
              <button type="submit" className="bd-btn bd-btn--quiet" disabled={pin.replace(/\D/g, '').length !== 6}>
                {t('Rejoindre', 'Antre')}
              </button>
            </div>
          </form>

          <section className="bd-sec bd-tn-mine" aria-labelledby="tn-mine-title">
            <div className="bd-sech"><h2 id="tn-mine-title" className="bd-h3">{t('Mes tournois', 'Tounwa mwen')}</h2></div>
            {!signedIn ? (
              /* The page's one sign-in ask. */
              <p className="bd-small bd-mute">
                {t('Connecte-toi pour retrouver les tournois que tu as créés ou rejoints.', 'Konekte pou w jwenn tounwa ou te kreye oswa antre ladan yo.')}{' '}
                <button type="button" className="bd-link bd-link--sm" onClick={toggleAuthModal}>{t('Se connecter', 'Konekte')}</button>
              </p>
            ) : mine.length === 0 ? (
              <p className="bd-small bd-mute">{t('Tu n’as encore créé ni rejoint aucun tournoi.', 'Ou poko kreye ni antre nan okenn tounwa.')}</p>
            ) : (
              <ul className="bd-sheet bd-tn-minelist">
                {mine.map((m) => (
                  <li key={m.tid} className="bd-row">
                    <Link to={`/tournois/${m.tid}`} className="bd-row__main bd-row__title bd-tn-minelist__a">{m.title}</Link>
                    <span className="bd-tiny">
                      {m.role === 'creator' ? t('organisateur', 'òganizatè') : formatLabel(m.format, isCreole)}
                    </span>
                  </li>
                ))}
              </ul>
            )}
          </section>
        </aside>
      </div>
    </div>
  );
}
