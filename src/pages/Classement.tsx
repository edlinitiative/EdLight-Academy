/**
 * Classement — the dedicated, full-page leaderboard (route: /classement)
 * ──────────────────────────────────────────────────────────────────────
 * Parity with the mobile LeaderboardScreen: the board gets its own page with a
 * page header instead of being embedded in Profile. Reached from the Dashboard
 * "Classement" panel ("Voir tout"), the Jeux hub, the Arène and the Profile.
 * Renders the shared <Leaderboard> in its full form with the week/all toggle.
 *
 * The page's own job (redesign plan §6.7) is LABELLING, not ranking: it must be
 * impossible to mistake these practice-XP boards for the inter-school
 * championship, which awards real prizes and keeps its own separate scores. So
 * the page says, in words, which one it is and where the other one lives.
 *
 * Nothing here computes or reformats a rank, an XP total or a delta — the board
 * itself (src/components/Leaderboard.tsx) remains the single source of truth,
 * including its loading, empty-with-example and opt-in states.
 *
 * Boards (2026-12-27): a white Academy page with the shared ArenaPageHead.
 * The board is one sheet of hairline rows with tabular numbers; your
 * standing and the school race sit beside it; the practice-XP vs
 * championship distinction is plain text after the board.
 */

import React from 'react';
import { Link } from 'react-router-dom';
import { Zap } from '../components/icons';
import useStore from '../contexts/store';
import Leaderboard from '../components/Leaderboard';
import MySchoolCard from '../components/MySchoolCard';
import SchoolRanking from '../components/SchoolRanking';
import ArenaPageHead from '../components/arena/ArenaPageHead';
import '../styles/bd-arena.css';
import './Classement.css';

/** Time left until the weekly board turns over (Monday 00:00, device time — as weekId keys it). */
export function untilWeekReset(now = new Date()): { days: number; hours: number } {
  const next = new Date(now);
  next.setHours(0, 0, 0, 0);
  const daysToMonday = ((8 - next.getDay()) % 7) || 7;
  next.setDate(next.getDate() + daysToMonday);
  const ms = Math.max(0, next.getTime() - now.getTime());
  return { days: Math.floor(ms / 86_400_000), hours: Math.floor((ms % 86_400_000) / 3_600_000) };
}

export default function Classement() {
  const language = useStore((s) => s.language);
  const t = (fr: string, ht: string) => (language === 'ht' ? ht : fr);
  const { days, hours } = untilWeekReset();
  const left = days > 0
    ? t(`${days} j ${hours} h`, `${days} j ${hours} è`)
    : hours > 0 ? t(`${hours} h`, `${hours} è`) : t('moins d’une heure', 'mwens pase inèdtan');

  return (
    <div className="bd-wrap classement">
      <ArenaPageHead
        title={t('Classement', 'Klasman')}
        sub={t(
          'Les XP gagnés en jouant, classés chaque semaine, pour toi et pour ton école.',
          'XP ou ranmase lè w ap jwe, klase chak semèn, pou ou ak pou lekòl ou.',
        )}
        actions={<Link to="/jeux" className="bd-btn bd-btn--primary"><Zap size={18} aria-hidden="true" /> {t('Gagner des XP', 'Ranmase XP')}</Link>}
      />

      {/* The board is the page: it leads on the left; your standing and the
          school race sit beside it. On a phone your standing comes first. */}
      <div className="classement__layout">
        <div className="classement__main">
          <Leaderboard variant="full" periodToggle max={50} arenaFaces />
          {/* The weekly turnover, said once, quietly, under the board. */}
          <p className="bd-tiny classement__reset">
            {t(`La semaine se termine dans ${left}. Le classement de la semaine repart à zéro lundi.`,
              `Semèn nan fini nan ${left}. Klasman semèn nan rekòmanse a zewo lendi.`)}
          </p>

          {/* §6.7 — practice XP must never be confused with the championship. */}
          <section className="bd-sec classement__kinds" aria-labelledby="classement-kinds-title">
            <h2 id="classement-kinds-title" className="classement__sr-only">
              {t('Deux classements différents', 'De klasman diferan')}
            </h2>
            <p className="bd-small bd-mute classement__kind">
              <strong>{t('Ce classement compte les XP de pratique.', 'Klasman sa a konte XP pratik.')}</strong>{' '}
              {t(
                'Ils viennent des jeux et font monter ton niveau. Ils ne donnent droit à aucun prix.',
                'Yo soti nan jwèt yo epi yo fè nivo ou monte. Yo pa bay dwa a okenn pri.',
              )}
            </p>
            <p className="bd-small bd-mute classement__kind">
              <strong>{t('Le championnat interscolaire est à part.', 'Chanpyona ant lekòl yo apa.')}</strong>{' '}
              {t(
                'Ses scores se jouent en direct, une soirée par mois, et donnent de vrais prix.',
                'Pwen li yo jwe an dirèk, yon swa chak mwa, epi yo bay vre pri.',
              )}
            </p>
            <Link to="/arena/championnat" className="bd-link bd-link--sm">
              {t('Voir le championnat', 'Gade chanpyona a')}
            </Link>
          </section>
        </div>

        <aside className="classement__side">
          <MySchoolCard where="classement" />
          <div id="ecoles" className="bd-sec classement__race">
            <SchoolRanking showAllLink={false} />
          </div>
        </aside>
      </div>
    </div>
  );
}
