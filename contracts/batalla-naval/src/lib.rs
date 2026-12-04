#![no_std]

mod errors;
mod events;
mod fleet;
mod game;
mod stats;
mod storage;
mod types;

#[cfg(test)]
mod test;

use soroban_sdk::{contract, contractimpl, Address, Env, Vec};

use crate::errors::GameError;
use crate::types::{Config, GameView, LeaderboardEntry, PlayerStats, ShotResult};

/// Batalla Naval — Hundir la flota del Almirante.
///
/// One player against a hidden fleet owned by the contract. The contract keeps
/// the rules: fleet placement, shot validation, hit / sunk detection, the shot
/// limit, win / loss, the leaderboard, and the storage lifetimes.
#[contract]
pub struct Contract;

#[contractimpl]
impl Contract {
    /// Starts a new session (restarting any previous one; an active board with
    /// at least one shot counts as a loss) and returns the board with the fleet hidden.
    pub fn new_game(env: Env, player: Address) -> Result<GameView, GameError> {
        game::new_game(&env, player)
    }

    /// Fires at `cell` (0..99, row-major: `A1` = 0, `J10` = 99).
    pub fn fire(env: Env, player: Address, cell: u32) -> Result<ShotResult, GameError> {
        game::fire(&env, player, cell)
    }

    /// Current session, or `None` when there is none (never played, or the
    /// temporary entry expired). The fleet is revealed only after the game.
    pub fn get_game(env: Env, player: Address) -> Option<GameView> {
        game::current(&env, &player)
    }

    /// Contract-wide settings: fleet, shot limit and session TTL.
    pub fn get_config(env: Env) -> Config {
        storage::config(&env)
    }

    /// Accumulated results of one player.
    pub fn get_stats(env: Env, player: Address) -> PlayerStats {
        stats::read(&env, &player)
    }

    /// Top ten fastest wins.
    pub fn get_leaderboard(env: Env) -> Vec<LeaderboardEntry> {
        stats::leaderboard(&env)
    }
}
