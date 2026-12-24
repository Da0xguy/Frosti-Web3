/** Numbered levels in every game. The game, the server and the level screen all read this. */
export const REGULAR_LEVELS = 30;

export const isBossLevel = (n: number): boolean => n % 5 === 0;

export const clampLevel = (n: number): number => Math.max(1, Math.min(REGULAR_LEVELS, Math.round(n) || 1));

/** 0 up to level 10, then rising evenly to 1 at the last level. */
export const lateGame = (n: number): number => Math.max(0, (n - 10) / (REGULAR_LEVELS - 10));

/** Level number for formulas tuned on ten levels: keeps climbing after 10, but slowly. */
export const softLevel = (n: number): number => Math.min(n, 10) + lateGame(n) * 2.5;
