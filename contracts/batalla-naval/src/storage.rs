use soroban_sdk::{contracttype, Address, Env, Vec};

use crate::types::{Config, GameSession, PlayerStats};

/// One day is 17,280 ledgers on Stellar (5 second close time).
pub const DAY_LEDGERS: u32 = 17_280;

/// A session is rentable while somebody is actually playing: extend as soon as
/// fewer than one day is left, and always top it back up to seven days.
pub const SESSION_TTL_THRESHOLD: u32 = DAY_LEDGERS;
pub const SESSION_TTL_EXTEND_TO: u32 = 7 * DAY_LEDGERS;

/// Stats, leaderboard and config are the long-lived part of the game: renew
/// them when less than a month is left, always up to the network maximum of
/// 180 days.
pub const LOOKUP_TTL_THRESHOLD: u32 = 30 * DAY_LEDGERS;
pub const LOOKUP_TTL_EXTEND_TO: u32 = 180 * DAY_LEDGERS;

pub const MAX_SHOTS: u32 = 60;
pub const FLEET_SIZES: [u32; 5] = [5, 4, 3, 3, 2];
pub const FLEET_CELLS: u32 = 17;
pub const CONTRACT_VERSION: u32 = 2;

#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub enum DataKey {
    /// Instance: contract-wide settings.
    Config,
    /// Instance: monotonic game counter, also part of the fleet seed.
    GameCounter,
    /// Temporary: the live session of one player.
    Game(Address),
    /// Persistent: accumulated results of one player.
    Stats(Address),
    /// Persistent: top-10 fastest wins.
    Leaderboard,
}

/// Reads the settings, creating or upgrading them on version change and
/// refreshing the instance rent in the same call.
pub fn config(env: &Env) -> Config {
    env.storage()
        .instance()
        .extend_ttl(LOOKUP_TTL_THRESHOLD, LOOKUP_TTL_EXTEND_TO);

    if let Some(config) = env.storage().instance().get::<_, Config>(&DataKey::Config) {
        if config.version == CONTRACT_VERSION {
            return config;
        }
    }

    let config = Config {
        max_shots: MAX_SHOTS,
        fleet_sizes: Vec::from_array(env, FLEET_SIZES),
        fleet_cells: FLEET_CELLS,
        session_ttl_ledgers: SESSION_TTL_EXTEND_TO,
        version: CONTRACT_VERSION,
    };
    env.storage().instance().set(&DataKey::Config, &config);
    config
}

/// Monotonic id for every session, used in the fleet seed so two games started
/// in the same ledger still get different fleets.
pub fn next_game_id(env: &Env) -> u32 {
    let next = env
        .storage()
        .instance()
        .get::<_, u32>(&DataKey::GameCounter)
        .unwrap_or(0)
        + 1;
    env.storage().instance().set(&DataKey::GameCounter, &next);
    next
}

pub fn game_key(player: &Address) -> DataKey {
    DataKey::Game(player.clone())
}

/// Reads the session without touching its rent: only real moves keep a game
/// alive, so an abandoned board disappears on its own.
pub fn read_game(env: &Env, player: &Address) -> Option<GameSession> {
    env.storage().temporary().get(&game_key(player))
}

/// Writes the session, renewing its temporary TTL to a full seven days when
/// `renew_ttl` is true.
pub fn write_game(env: &Env, player: &Address, session: &GameSession, renew_ttl: bool) {
    let key = game_key(player);
    env.storage().temporary().set(&key, session);
    if renew_ttl {
        env.storage()
            .temporary()
            .extend_ttl(&key, SESSION_TTL_EXTEND_TO, SESSION_TTL_EXTEND_TO);
    }
}

pub fn stats_key(player: &Address) -> DataKey {
    DataKey::Stats(player.clone())
}

pub fn read_stats(env: &Env, player: &Address) -> Option<PlayerStats> {
    let key = stats_key(player);
    let stats: Option<PlayerStats> = env.storage().persistent().get(&key);
    if stats.is_some() {
        env.storage()
            .persistent()
            .extend_ttl(&key, LOOKUP_TTL_THRESHOLD, LOOKUP_TTL_EXTEND_TO);
    }
    stats
}

pub fn write_stats(env: &Env, player: &Address, stats: &PlayerStats) {
    let key = stats_key(player);
    env.storage().persistent().set(&key, stats);
    env.storage()
        .persistent()
        .extend_ttl(&key, LOOKUP_TTL_THRESHOLD, LOOKUP_TTL_EXTEND_TO);
}

pub fn read_leaderboard(env: &Env) -> Vec<crate::types::LeaderboardEntry> {
    let key = DataKey::Leaderboard;
    let entries: Option<Vec<crate::types::LeaderboardEntry>> =
        env.storage().persistent().get(&key);
    match entries {
        Some(entries) => {
            env.storage()
                .persistent()
                .extend_ttl(&key, LOOKUP_TTL_THRESHOLD, LOOKUP_TTL_EXTEND_TO);
            entries
        }
        None => Vec::new(env),
    }
}

pub fn write_leaderboard(env: &Env, entries: &Vec<crate::types::LeaderboardEntry>) {
    let key = DataKey::Leaderboard;
    env.storage().persistent().set(&key, entries);
    env.storage()
        .persistent()
        .extend_ttl(&key, LOOKUP_TTL_THRESHOLD, LOOKUP_TTL_EXTEND_TO);
}
