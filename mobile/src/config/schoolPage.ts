/**
 * Mon école page (Ted, 2026-12-28): the page is built, but its content stays
 * locked until the school has this many active students on this week's board
 * (the same weekly school collectives Home's Mon école row reads). Below it the
 * page shows only the count, what is missing, and the invite.
 *
 * The app reads no remote config/settings doc today, so this constant is the
 * one place to change the threshold.
 */
export const SCHOOL_PAGE_MIN_ACTIVE = 10;

/** Students checked (two entry reads each) for "À l'honneur". */
export const SCHOOL_PAGE_CANDIDATES = 8;

/** Link sent with "Inviter mes camarades". */
export const SCHOOL_INVITE_URL = 'https://academy.edlight.org';
