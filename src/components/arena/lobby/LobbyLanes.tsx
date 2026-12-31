import React from 'react';
import { Link } from 'react-router-dom';
import SchoolCrest, { schoolColors } from '../../../arena-art/crest/SchoolCrest';
import Avatar from '../../../arena-art/avatars/Avatar';
import GameArtImg from '../../GameArtImg';
import { DUEL_ROUND } from '../../../utils/duels';
import { TEAM_SIZE } from '../../../../shared/leaderboardAgg';
import type { OpenArena } from '../../../hooks/useOpenArena';
import { DUEL_SECONDS_PER_QUESTION, DUEL_WIN_XP, type WeeklyEntry } from './rival';
import type { LobbySchool } from './LobbyStrip';

/**
 * The three competition lanes (roadmap #2): Défier un ami · Dans mon école ·
 * Représenter mon école. Each states its format, its time and its reward
 * before entry, from the real config, and shows only real standings.
 * Keys 1–3 (the lobby's handler) open them in this order.
 */

export interface LaneTarget { to: string; state?: Record<string, unknown> }

export default function LobbyLanes({
  isCreole, uid, school, ladder, open, champLine, targets,
}: {
  isCreole: boolean;
  uid: string | null;
  school: LobbySchool | null;
  /** This week's board, restricted to the student's school (board order). */
  ladder: WeeklyEntry[];
  /** undefined while unknown, null when no official event is open. */
  open: OpenArena | null | undefined;
  champLine: string;
  targets: { duel: LaneTarget; school: LaneTarget; champ: LaneTarget };
}) {
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const nf = (n: number) => new Intl.NumberFormat('fr-FR').format(Math.round(n || 0));
  const duelMinutes = Math.ceil((DUEL_ROUND * DUEL_SECONDS_PER_QUESTION) / 60);
  const top = ladder.slice(0, 3);
  const meIdx = uid ? ladder.findIndex((e) => e.id === uid) : -1;
  const shown = meIdx >= 3 ? [...top, ladder[meIdx]] : top;

  const champAction = open?.state === 'doors'
    ? t('Entrer dans la salle', 'Antre nan sal la')
    : open ? t('Inscrire mon école', 'Enskri lekòl mwen') : t('Le championnat', 'Chanpyona a');

  return (
    <section className="bd-sec" aria-labelledby="lb-lanes-title">
      <div className="bd-sech">
        <h2 id="lb-lanes-title" className="bd-h2 bd-h2--lg">{t('Trois façons de gagner', 'Twa fason pou genyen')}</h2>
      </div>
      <div className="bd-sheet">
        {/* 1 · Défier un ami */}
        <article className="bd-row bd-arena-lane">
          <GameArtImg art="arena-duel" kind="tile" className="bd-arena-art" />
          <div className="bd-row__main">
            <h3 className="bd-arena-lane__title">{t('Défier un ami', 'Defye yon zanmi')}</h3>
            <p className="bd-small bd-mute bd-num">{t(`${DUEL_ROUND} questions · ${duelMinutes} min · +${DUEL_WIN_XP} XP au gagnant`, `${DUEL_ROUND} kesyon · ${duelMinutes} min · +${DUEL_WIN_XP} XP pou gayan an`)}</p>
          </div>
          <Link to={targets.duel.to} state={targets.duel.state} className="bd-link bd-arena-lane__go">
            {t('Lancer un défi', 'Lanse yon defi')}
          </Link>
        </article>

        {/* 2 · Dans mon école */}
        <article className="bd-row bd-arena-lane">
          <GameArtImg art="arena-school" kind="tile" className="bd-arena-art" />
          <div className="bd-row__main">
            <h3 className="bd-arena-lane__title">{t('Dans mon école', 'Nan lekòl mwen')}</h3>
            {school ? (
              shown.length > 0 ? (
                <ol className="bd-arena-ladder" aria-label={t(`Cette semaine à ${school.name}`, `Semèn sa a nan ${school.name}`)}>
                  {shown.map((e) => (
                    <li key={e.id} className={e.id === uid ? 'is-me' : ''}>
                      <span className="bd-arena-ladder__n">{ladder.indexOf(e) + 1}</span>
                      <span className="bd-arena-face bd-arena-face--sm" aria-hidden="true"><Avatar seed={e.id} config={(e as { avatar?: string }).avatar} size={22} still colors={schoolColors(school.name)} /></span>
                      <span className="bd-arena-ladder__name">{e.id === uid ? t('Toi', 'Ou') : e.displayName}</span>
                      <span className="bd-arena-ladder__xp">{nf(e.xp)} XP</span>
                    </li>
                  ))}
                </ol>
              ) : (
                <p className="bd-small bd-mute">{t('Personne n’a encore joué cette semaine.', 'Pèsonn poko jwe semèn sa a.')}</p>
              )
            ) : (
              <p className="bd-small bd-mute">{`Top ${TEAM_SIZE}`}</p>
            )}
          </div>
          <Link to={targets.school.to} state={targets.school.state} className="bd-link bd-arena-lane__go">
            {t('Le classement', 'Klasman an')}
          </Link>
        </article>

        {/* 3 · Représenter mon école */}
        <article className={`bd-row bd-arena-lane${open ? ' is-open' : ''}`}>
          <GameArtImg art="arena-champ" kind="tile" className="bd-arena-art" />
          <div className="bd-row__main">
            <h3 className="bd-arena-lane__title">{t('Représenter mon école', 'Reprezante lekòl mwen')}</h3>
            <p className="bd-small bd-mute bd-num">
              {open ? <><span className="bd-arena-live" aria-hidden="true" />{t('Championnat ouvert', 'Chanpyona ouvè')}{open.schools > 0 ? ` · ${t(`${open.schools} école${open.schools > 1 ? 's' : ''} inscrite${open.schools > 1 ? 's' : ''}`, `${open.schools} lekòl enskri`)}${open.players > 0 ? ` · ${open.players} ${t('joueurs', 'jwè')}` : ''}` : ''}</> : champLine}
            </p>
            {school && (
              <p className="bd-tiny bd-arena-lane__school">
                <SchoolCrest name={school.name} size={18} />
                <span>
                  <strong>{school.name}</strong>
                  {school.place != null
                    ? ` · #${school.place} ${t(`sur ${school.total}`, `sou ${school.total}`)}`
                    : ` · ${t('pas encore dans la course', 'poko nan kous la')}`}
                </span>
              </p>
            )}
          </div>
          <Link to={targets.champ.to} state={targets.champ.state} className="bd-link bd-arena-lane__go">
            {champAction}
          </Link>
        </article>
      </div>
    </section>
  );
}
