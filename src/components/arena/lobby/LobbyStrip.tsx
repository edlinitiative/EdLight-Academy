import React, { useState } from 'react';
import { useMyAvatar } from '../../../hooks/useMyAvatar';
import { Link } from 'react-router-dom';
import { Play, Check } from '../../icons';
import Avatar from '../../../arena-art/avatars/Avatar';
import { schoolColors } from '../../../arena-art/crest/SchoolCrest';
import { inviteRef, schoolInviteMessage, sendInvite, canNativeShare } from '../../../utils/schoolInvite';
import { trackEvent } from '../../../utils/telemetry';
import type { RivalPick } from './rival';
import { TEAM_SIZE } from '../../../../shared/leaderboardAgg';

/**
 * The lobby strip — "Ton école. Ton rival. Ta prochaine victoire."
 *
 * The first thing on /arena. One primary action (Jouer une partie, a real
 * 10-question round that needs no account), the student's identity and real
 * standings, and the rival from rival.ts. A guest gets Play first and a quiet
 * way to sign in; the school/pseudo asks wait until after a game (#8).
 */

export interface LobbySchool {
  name: string;
  /** Place in the school race (useSchoolRace), when the school is on it. */
  place: number | null;
  total: number;
  qualified: boolean;
  needed: number;
}

export const PLAY_TO = '/jeux/trivia';
export const PLAY_STATE = { startCategory: 'mixed' };
export const DUEL_STATE = { duelPick: true };
/** Where "Dans mon école" goes — the same target as the lobby's lane 2. */
export const SCHOOL_TO = '/classement';

export default function LobbyStrip({
  isCreole, signedIn, uid, name, level, totalXp, weeklyRank, weeklyXp, school, rival, leader, onSignIn,
}: {
  isCreole: boolean;
  signedIn: boolean;
  uid: string | null;
  /** Public pseudo, or null when the student has none yet. */
  name: string | null;
  level: number;
  totalXp: number;
  weeklyRank: number | null;
  weeklyXp: number;
  school: LobbySchool | null;
  rival: RivalPick;
  /** The school leading the race, for a guest's context line. */
  leader: { name: string; qualified: boolean; teamXp: number; members: number } | null;
  onSignIn: () => void;
}) {
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const nf = (n: number) => new Intl.NumberFormat('fr-FR').format(Math.round(n || 0));
  const [copied, setCopied] = useState(false);
  const { avatar: myAvatar } = useMyAvatar();

  const invite = async () => {
    const ref = await inviteRef();
    const msg = schoolInviteMessage(school?.name || null, ref.code, ref.link, isCreole);
    const didCopy = await sendInvite(canNativeShare() ? 'native' : 'whatsapp', msg, 'arena-lobby');
    if (didCopy) { setCopied(true); setTimeout(() => setCopied(false), 2200); }
  };

  const play = (
    <Link to={PLAY_TO} state={PLAY_STATE} className="bd-btn bd-btn--primary bd-btn--lg ah-start" onClick={() => trackEvent('arena_lobby_play', { signedIn })}>
      <Play size={18} aria-hidden="true" /> {t('Jouer une partie', 'Jwe yon pati')}
    </Link>
  );
  const playMeta = (
    <p className="bd-tiny bd-arena-lobby__meta">
      {t('10 questions de tous les thèmes', '10 kesyon nan tout tèm')}{signedIn ? '' : t(' · sans compte', ' · san kont')}
    </p>
  );

  /* The two social lanes, one tap from Play: text links, never a second
     button next to the one primary action. */
  const quick = (
    <nav className="bd-arena-lobby__quick" aria-label={t('Jouer avec les autres', 'Jwe ak lòt yo')}>
      <Link to={PLAY_TO} state={DUEL_STATE} className="bd-link bd-link--sm" onClick={() => trackEvent('duel_entry', { where: 'arena-lobby-quick' })}>
        {t('Défier un ami', 'Defye yon zanmi')}
      </Link>
      <Link to={SCHOOL_TO} className="bd-link bd-link--sm">
        {t('Dans mon école', 'Nan lekòl mwen')}
      </Link>
    </nav>
  );

  /* ── Guest ── */
  if (!signedIn) {
    return (
      <div className="bd-arena-lobby" aria-label={t('Ton lobby', 'Lobi ou')} role="region">
        <p className="bd-tiny">{t('Partie rapide', 'Pati rapid')}</p>
        <h2 className="bd-h2 bd-h2--lg bd-arena-lobby__title">{t('Chaque bonne réponse fait monter ton école.', 'Chak bon repons fè lekòl ou monte.')}</h2>
        <div className="bd-arena-lobby__go">
          {play}
          {playMeta}
        </div>
        {quick}
        <button type="button" className="bd-link bd-link--sm bd-arena-lobby__signin" onClick={onSignIn}>
          {t('Connecte-toi pour représenter ton école', 'Konekte pou reprezante lekòl ou')}
        </button>
        {leader && (
          <p className="bd-small bd-mute bd-arena-lobby__leader">
            {t('En tête de la course', 'An tèt kous la')} : <strong>{leader.name}</strong>
            <span className="bd-num">{' · '}{leader.qualified ? `${nf(leader.teamXp)} XP ${t('d’équipe', 'ekip')}` : `${Math.min(leader.members, TEAM_SIZE)}/${TEAM_SIZE} ${t('joueurs', 'jwè')}`}</span>
          </p>
        )}
      </div>
    );
  }

  /* ── Signed in ── */
  const rivalBox = (() => {
    if (rival.status === 'rival') {
      const r = rival.entry;
      const rName = r.displayName || t('Un élève', 'Yon elèv');
      return (
        <>
          <p className="bd-tiny">
            {t('Ton rival', 'Rival ou')} · {rival.scope === 'school' ? t('dans ton école', 'nan lekòl ou') : t('au national', 'nan tout peyi a')}
          </p>
          <div className="bd-arena-lobby__who">
            <span className="bd-arena-face" aria-hidden="true"><Avatar seed={r.id} config={(r as { avatar?: string }).avatar} size={36} still colors={r.school ? schoolColors(r.school) : undefined} /></span>
            <div>
              <strong>{rName}</strong>
              <span className="bd-tiny bd-num" data-testid="rival-gap">
                #{r.rank} · {rival.gap > 0
                  ? t(`${nf(rival.gap)} XP devant toi`, `${nf(rival.gap)} XP devan ou`)
                  : t('à égalité avec toi', 'egalego avè ou')}
              </span>
            </div>
          </div>
          <Link to={PLAY_TO} state={DUEL_STATE} className="bd-link bd-link--sm" onClick={() => trackEvent('duel_entry', { where: 'arena-rival' })}>
            {t(`Défier ${rName}`, `Defye ${rName}`)}
          </Link>
        </>
      );
    }
    return (
      <>
        <p className="bd-tiny">{t('Ton rival', 'Rival ou')}</p>
        <p className="bd-small bd-mute bd-arena-lobby__none" data-testid="rival-none">
          {rival.status === 'leader'
            ? t('Personne devant toi cette semaine. Tiens ta place.', 'Pèsonn devan ou semèn sa a. Kenbe plas ou.')
            : weeklyRank == null
              ? t('Joue une partie cette semaine : ton rival apparaîtra ici.', 'Jwe yon pati semèn sa a : rival ou ap parèt isit la.')
              : t('Ton rival apparaîtra quand tu seras dans le top 50 de la semaine.', 'Rival ou ap parèt lè w nan top 50 semèn nan.')}
        </p>
        {school ? (
          <button type="button" className="bd-link bd-link--sm" onClick={invite}>
            {copied ? <Check size={16} aria-hidden="true" /> : null}
            {copied ? t('Invitation copiée', 'Envitasyon kopye') : t('Inviter un camarade', 'Envite yon kamarad')}
          </button>
        ) : (
          <a href="#ah-team" className="bd-link bd-link--sm">{t('Choisir mon école', 'Chwazi lekòl mwen')}</a>
        )}
      </>
    );
  })();

  return (
    <div className="bd-arena-lobby" aria-label={t('Ton lobby', 'Lobi ou')} role="region">
      <div className="bd-arena-lobby__me">
        <span className="bd-arena-face" aria-hidden="true"><Avatar seed={uid || 'toi'} config={myAvatar || undefined} size={40} still colors={school?.name ? schoolColors(school.name) : undefined} /></span>
        <div>
          <strong className="bd-h3">{name || t('Toi', 'Ou')}</strong>
          <span className="bd-tiny bd-num">{t(`Niveau ${level}`, `Nivo ${level}`)} · {nf(totalXp)} XP{school?.name ? ` · ${school.name}` : ''}</span>
        </div>
      </div>
      <dl className="bd-stats bd-arena-lobby__stats">
        <div className="bd-stat">
          <dt className="bd-stat__label">{t('Cette semaine', 'Semèn sa a')}</dt>
          <dd className="bd-arena-lobby__stat" data-testid="weekly-place">
            {weeklyRank != null
              ? <><strong className="bd-stat__value">#{weeklyRank}</strong> {t('au national', 'nan peyi a')} · {nf(weeklyXp)} XP</>
              : t('Pas encore classé', 'Poko klase')}
          </dd>
        </div>
        <div className="bd-stat">
          <dt className="bd-stat__label">{t('Ton école', 'Lekòl ou')}</dt>
          <dd className="bd-arena-lobby__stat" data-testid="school-place">
            {school
              ? school.place != null
                ? <><strong className="bd-stat__value">#{school.place}</strong> {t(`sur ${school.total} écoles`, `sou ${school.total} lekòl`)}{!school.qualified && school.needed > 0
                  ? t(` · encore ${school.needed} joueur${school.needed > 1 ? 's' : ''}`, ` · ankò ${school.needed} jwè`)
                  : ''}</>
                : t('Pas encore dans la course', 'Poko nan kous la')
              : <a href="#ah-team" className="bd-link bd-link--sm">{t('Choisis ton école', 'Chwazi lekòl ou')}</a>}
          </dd>
        </div>
      </dl>
      {!name && <p className="bd-small bd-mute"><Link to="/classement" className="bd-link bd-link--sm">{t('Choisis un pseudo', 'Chwazi yon psedo')}</Link> {t('pour apparaître au classement.', 'pou parèt nan klasman an.')}</p>}
      <div className="bd-arena-lobby__go">
        {play}
        {playMeta}
      </div>
      {quick}
      <div className="bd-arena-lobby__rival">{rivalBox}</div>
    </div>
  );
}
