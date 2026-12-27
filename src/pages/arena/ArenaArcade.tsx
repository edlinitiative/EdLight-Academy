import React, { useEffect, useMemo } from 'react';
import { Link, useNavigate, useSearchParams } from 'react-router-dom';
import useStore from '../../contexts/store';
import { useTrivia } from '../../hooks/useTrivia';
import { useCollectives, useLeaderboard } from '../../hooks/useLeaderboard';
import { useSchoolRace } from '../../hooks/useSchoolRace';
import { useOpenArena } from '../../hooks/useOpenArena';
import { useStoryProgress } from '../../hooks/useStoryProgress';
import { normalizeName, rankTeams, teamStandingFor, TEAM_SIZE, type TeamStanding } from '../../../shared/leaderboardAgg';
import { STORY_CHAPTERS, MAX_STARS, nextStage, totalStars } from '../../../shared/arenaStory';
import { DEMO_SCHOOLS } from '../../../shared/arena/demo';
import ArenaJoin from '../../components/arena/ArenaJoin';
import ArenaWorld from '../../arena-art/environment/ArenaWorld';
import LobbyStrip, { DUEL_STATE, SCHOOL_TO, type LobbySchool } from '../../components/arena/lobby/LobbyStrip';
import LobbyLanes from '../../components/arena/lobby/LobbyLanes';
import { splitPodium } from '../../components/arena/lobby/podium';
import { pickRival, schoolLadder, type WeeklyEntry } from '../../components/arena/lobby/rival';
import '../../styles/bd-arena.css';

/**
 * /arena — the Arène, in the EdLight family (Boards, 2026-12-27).
 *
 * A white Academy page like every other: the title, then the lobby — the
 * Arène's night city as ONE contained board beside a fill block holding
 * the student's real standing and the one primary action, "Jouer une
 * partie" (a real round, no account needed). Then "Trois façons de gagner"
 * and the supporting modes as rows, the schools as one sheet of ranked rows
 * with tabular numbers, and the way in (sign in → school → team of five).
 *
 * Every number is read from the board or the student's own progress; keys
 * 1–6 still open the six modes. `?demo=1` fills the board with the fictional
 * demo schools, for previewing a board that has no data (local dev); it is
 * labelled as a demo on screen.
 */

/** Weekly entries the lobby reads (the rival rule needs to know the page size). */
const BOARD_PAGE = 50;

function demoStandings(): TeamStanding[] {
  return DEMO_SCHOOLS.map((d, i) => ({
    key: d.key, label: d.label, teamXp: Math.round(d.strength * 4200 - i * 37), counted: Math.min(TEAM_SIZE, d.roster),
    members: d.roster, qualified: d.roster >= TEAM_SIZE, needed: Math.max(0, TEAM_SIZE - d.roster), rank: 0,
  })).sort((a, b) => b.teamXp - a.teamXp).map((s, i) => ({ ...s, rank: i + 1 }));
}

export default function ArenaArcade() {
  const isCreole = useStore((s) => s.language) === 'ht';
  const t = (fr: string, ht: string) => (isCreole ? ht : fr);
  const user = useStore((s) => s.user);
  const toggleAuthModal = useStore((s) => s.toggleAuthModal);
  const signedIn = !!user?.uid;
  const navigate = useNavigate();
  const [params] = useSearchParams();
  const demo = params.get('demo') === '1';

  const { profile, level } = useTrivia();
  const { groups } = useCollectives('school', 'all');
  const standings = useMemo(() => (demo ? demoStandings() : rankTeams(groups)), [groups, demo]);
  const mySchool: string | null = signedIn ? profile?.leaderboard?.school || null : null;
  const mine = mySchool ? groups.find((g) => g.key === normalizeName(mySchool)) || null : null;
  const myTeam = mySchool ? teamStandingFor(standings, mySchool) : null;
  const open = useOpenArena();
  const { progress } = useStoryProgress();
  const storyNext = nextStage(progress);
  const storyStars = totalStars(progress);
  const nf = (n: number) => new Intl.NumberFormat('fr-FR').format(Math.round(n || 0));

  // ── The lobby: the student's real week, their school's real place, and
  //    the rival rule of lobby/rival.ts. Nothing here is invented. ──
  const { entries, myEntry, myRank } = useLeaderboard(BOARD_PAGE);
  const { race } = useSchoolRace();
  const weekly = entries as WeeklyEntry[];
  const myRace = mySchool ? race.find((r) => r.key === normalizeName(mySchool)) || null : null;
  const lobbySchool: LobbySchool | null = mySchool ? {
    name: myRace?.label || mySchool,
    place: myRace ? myRace.place : null,
    total: race.length,
    qualified: !!myRace?.qualified,
    needed: myRace ? myRace.needed : TEAM_SIZE,
  } : null;
  const rival = useMemo(() => pickRival({
    entries: weekly, uid: user?.uid || null, myXp: Number(myEntry?.xp) || 0, myRank: myRank ?? null, school: mySchool, pageSize: BOARD_PAGE,
  }), [weekly, user?.uid, myEntry?.xp, myRank, mySchool]);
  const ladder = useMemo(() => schoolLadder(weekly, mySchool), [weekly, mySchool]);
  const raceLeader = race[0] ? { name: race[0].label, qualified: race[0].qualified, teamXp: race[0].teamXp, members: race[0].members } : null;
  const pseudo = (profile?.leaderboard?.displayName || myEntry?.displayName || '').trim() || null;

  // The join card stays until the school's team counts on the board.
  const teamIncomplete = !mySchool || !myTeam?.qualified;
  const showJoin = !demo && teamIncomplete;
  const storyChapter = storyNext ? STORY_CHAPTERS[storyNext.chapter] : null;
  // Placements are earned: only qualified schools stand on the podium or get
  // a number; schools still forming their five are listed apart (podium.ts).
  const board = useMemo(() => splitPodium(standings), [standings]);

  const champLine = open
    ? (open.state === 'doors'
      ? t('Les portes sont ouvertes — entre dans la salle.', 'Pòt yo louvri — antre nan sal la.')
      : open.startsAt > Date.now()
        ? t(`Inscriptions ouvertes · ${new Date(open.startsAt).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}`,
          `Enskripsyon ouvè · ${new Date(open.startsAt).toLocaleDateString('fr-FR', { weekday: 'long', day: 'numeric', month: 'long' })}`)
        : t('Inscriptions ouvertes.', 'Enskripsyon ouvè.'))
    : t('Toutes les écoles en direct, une soirée par mois.', 'Tout lekòl yo an dirèk, yon swa chak mwa.');

  // ── Arcade keys: 1–3 the three lanes, 4–6 the supporting modes ──
  const champTo = open?.state === 'doors' ? '/arena/jouer' : '/arena/championnat';
  const modes = useMemo(() => ([
    { key: 'duel', to: '/jeux/trivia', state: DUEL_STATE as Record<string, unknown> },
    { key: 'school', to: SCHOOL_TO },
    { key: 'champ', to: champTo },
    { key: 'story', to: '/arena/histoire' },
    { key: 'room', to: '/tournois/nouveau' },
    { key: 'mini', to: '/jeux#arcade' },
  ] as { key: string; to: string; state?: Record<string, unknown> }[]), [champTo]);
  useEffect(() => {
    const onKey = (e: KeyboardEvent) => {
      if (e.metaKey || e.ctrlKey || e.altKey) return;
      const el = e.target as HTMLElement | null;
      if (el && (el.isContentEditable || /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName))) return;
      const i = Number(e.key) - 1;
      if (Number.isInteger(i) && i >= 0 && i < modes.length) navigate(modes[i].to, modes[i].state ? { state: modes[i].state } : undefined);
    };
    window.addEventListener('keydown', onKey);
    return () => window.removeEventListener('keydown', onKey);
  }, [modes, navigate]);

  const storyAction = storyStars > 0 ? t('Continuer', 'Kontinye') : t('Commencer', 'Kòmanse');

  return (
    <div className="bd-wrap bd-page bd-arena">
      <header className="bd-arena-head">
        <div>
          <h1 id="ah-title" className="bd-h1">{t('L’Arène', 'Arèn nan')}</h1>
          <p className="bd-lead bd-arena-head__lead">{t('Ton école. Ton rival. Ta prochaine victoire.', 'Lekòl ou. Rival ou. Pwochen viktwa ou.')}</p>
        </div>
        <nav className="bd-arena-head__links" aria-label={t('Compétitions', 'Konpetisyon')}>
          {open && (
            <Link to={champTo} className="bd-link bd-link--sm">
              <span className="bd-arena-live" aria-hidden="true" />
              {open.state === 'doors' ? t('Championnat · portes ouvertes', 'Chanpyona · pòt yo louvri') : t('Championnat · inscriptions ouvertes', 'Chanpyona · enskripsyon ouvè')}
            </Link>
          )}
          <Link to="/arena/competitions" className="bd-link bd-link--sm">{t('Mon activité et mes compétitions', 'Aktivite mwen ak konpetisyon mwen')}</Link>
        </nav>
      </header>

      {/* ═══ The lobby: the Arène's one night moment, beside the one action ═══ */}
      <section className="bd-arena-hero" aria-labelledby="ah-title">
        <div className="bd-arena-hero__art bd-night" aria-hidden="true">
          <ArenaWorld occasion={open ? 'championship' : 'everyday'} layout="wide" className="bd-arena-hero__world" />
        </div>
        <div className="bd-fill bd-arena-hero__fill">
          <LobbyStrip
            isCreole={isCreole}
            signedIn={signedIn}
            uid={user?.uid || null}
            name={pseudo}
            level={level?.level || 1}
            totalXp={level?.xp || 0}
            weeklyRank={signedIn ? myRank ?? null : null}
            weeklyXp={Number(myEntry?.xp) || 0}
            school={lobbySchool}
            rival={rival}
            leader={raceLeader}
            onSignIn={toggleAuthModal}
          />
        </div>
      </section>
      {demo && <p className="bd-tiny bd-arena-demo">{t('Aperçu avec des écoles fictives', 'Apèsi ak lekòl fiktif')}</p>}

      <div className="bd-split bd-arena-split">
        <div>
          {/* ═══ The three lanes ═══ */}
          <LobbyLanes
            isCreole={isCreole}
            uid={user?.uid || null}
            school={lobbySchool}
            ladder={ladder}
            open={open}
            champLine={champLine}
            targets={{ duel: modes[0], school: modes[1], champ: modes[2] }}
          />

          {/* ═══ Supporting modes ═══ */}
          <section className="bd-sec" aria-labelledby="ah-select-title">
            <div className="bd-sech">
              <h2 id="ah-select-title" className="bd-h2">{t('Pour t’entraîner', 'Pou antrene')}</h2>
            </div>
            <div className="bd-sheet">
              <Link to="/arena/histoire" className="bd-row bd-row--link">
                <div className="bd-row__main">
                  <div className="bd-row__title">{t('Le tour d’Ayiti', 'Tou Ayiti a')}</div>
                  <div className="bd-small bd-mute">
                    {storyChapter
                      ? t(`Prochaine étape : ${storyChapter.dept}`, `Pwochen etap : ${storyChapter.dept}`)
                      : t('Campagne terminée', 'Kanpay la fini')}
                  </div>
                </div>
                <span className="bd-small bd-mute bd-num" aria-label={t(`${storyStars} étoiles sur ${MAX_STARS}`, `${storyStars} zetwal sou ${MAX_STARS}`)}>{storyStars} / {MAX_STARS}</span>
                <span className="bd-link bd-link--sm">{storyAction}</span>
              </Link>
              <div className="bd-row">
                <div className="bd-row__main">
                  <div className="bd-row__title">{t('Tournoi privé', 'Tounwa prive')}</div>
                  <div className="bd-small bd-mute">{t('Avec ta classe, par code.', 'Ak klas ou, ak yon kòd.')}</div>
                </div>
                <Link to="/tournois/rejoindre" className="bd-link bd-link--sm">{t('Rejoindre', 'Antre')}</Link>
                <Link to="/tournois/nouveau" className="bd-link bd-link--sm">{t('Créer', 'Kreye')}</Link>
              </div>
              <Link to="/jeux#arcade" className="bd-row bd-row--link">
                <div className="bd-row__main">
                  <div className="bd-row__title">{t('Mini-jeux', 'Mini jwèt')}</div>
                  <div className="bd-small bd-mute">{t('Cinq jeux courts. Bats ton record.', 'Senk ti jwèt. Bat rekò ou.')}</div>
                </div>
                <span className="bd-link bd-link--sm">{t('Jouer', 'Jwe')}</span>
              </Link>
            </div>
          </section>
        </div>

        {/* ═══ The schools: one sheet, qualified first, then those forming ═══ */}
        <section className="bd-sec" aria-labelledby="ah-podium-title">
          <div className="bd-sech">
            <h2 id="ah-podium-title" className="bd-h2 bd-h2--lg">{t('Les écoles en tête', 'Lekòl ki an tèt yo')}</h2>
            <Link to="/classement" className="bd-link bd-link--sm">{t('Classement complet', 'Tout klasman an')}</Link>
          </div>
          {board.ranked.length > 0 ? (
            <ol className="bd-sheet bd-arena-board" aria-label={t('Écoles qualifiées', 'Lekòl ki kalifye')}>
              {board.ranked.slice(0, 8).map((s) => (
                <li key={s.key} className={`bd-row${myTeam?.key === s.key ? ' is-mine' : ''}`}>
                  <span className={`bd-row__num${s.rank === 1 ? ' bd-row__num--on' : ''}`}>{s.rank}</span>
                  <span className="bd-row__main bd-arena-board__name">{s.label}</span>
                  <span className="bd-arena-board__xp">{nf(s.teamXp)} XP</span>
                </li>
              ))}
            </ol>
          ) : (
            <p className="bd-small bd-mute bd-arena-board__none">{t(`Aucune école n’a encore ses ${TEAM_SIZE} joueurs : la première place est à prendre.`, `Poko gen lekòl ki gen ${TEAM_SIZE} jwè li : premye plas la lib.`)}</p>
          )}
          {board.forming.length > 0 && (
            <div className="bd-arena-forming" data-testid="forming">
              <h3 className="bd-h3">{t('En formation', 'Ap fòme')}</h3>
              <p className="bd-tiny">{t(`Pas encore classées : une école compte à partir de ${TEAM_SIZE} joueurs.`, `Poko klase : yon lekòl konte apati ${TEAM_SIZE} jwè.`)}</p>
              <ul className="bd-sheet">
                {board.forming.slice(0, 6).map((s) => (
                  <li key={s.key} className={`bd-row${myTeam?.key === s.key ? ' is-mine' : ''}`}>
                    <span className="bd-row__main bd-arena-board__name">{s.label}</span>
                    <span className="bd-tiny bd-num">
                      {`${Math.min(s.members, TEAM_SIZE)}/${TEAM_SIZE} ${t('joueurs', 'jwè')}`} · {t(`il manque ${s.needed}`, `manke ${s.needed}`)}
                    </span>
                  </li>
                ))}
              </ul>
            </div>
          )}
        </section>
      </div>

      {/* ═══ The way in: sign in → school → team of five ═══ */}
      {showJoin && (
        <ArenaJoin
          signedIn={signedIn}
          uid={user?.uid || null}
          school={mySchool}
          members={mine?.members || 0}
          isCreole={isCreole}
          onSignIn={toggleAuthModal}
        />
      )}

      {!showJoin && (
        <p className="bd-small bd-mute bd-sec">
          {!signedIn
            ? t('Tu peux jouer sans compte. Connecte-toi pour que tes points comptent pour ton école.', 'Ou ka jwe san kont. Konekte pou pwen ou konte pou lekòl ou.')
            : !mySchool
              ? t('Ajoute ton école pour qu’elle entre dans la course.', 'Ajoute lekòl ou pou l antre nan kous la.')
              : t('Chaque partie compte pour ton école. Ramène ta classe.', 'Chak pati konte pou lekòl ou. Mennen klas ou vini.')}
        </p>
      )}
    </div>
  );
}
