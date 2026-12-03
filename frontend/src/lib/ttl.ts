/**
 * The TTL windows the contract uses, in ledgers.
 *
 * Soroban closes a ledger roughly every 5 seconds, so a day is 17,280 ledgers.
 * These numbers mirror `contracts/batalla-naval/src/storage.rs`; the contract
 * only exposes the session window (`Config.session_ttl_ledgers`), so the rest is
 * repeated here for the explainer.
 */

export const LEDGERS_PER_DAY = 17_280;

/** The live session: board, fleet and shot masks. */
export const SESSION_TTL_LEDGERS = 120_960;
export const SESSION_THRESHOLD_LEDGERS = LEDGERS_PER_DAY;

/** Player stats and the leaderboard outlive the session by months. */
export const PERSISTENT_TTL_LEDGERS = 3_110_400;
export const PERSISTENT_THRESHOLD_LEDGERS = 30 * LEDGERS_PER_DAY;

/** Frozen rules and the game counter, read on every call. */
export const INSTANCE_TTL_LEDGERS = 3_110_400;
export const INSTANCE_THRESHOLD_LEDGERS = 30 * LEDGERS_PER_DAY;
