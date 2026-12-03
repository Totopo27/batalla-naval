use soroban_sdk::{Address, Env, Vec};

use crate::storage;
use crate::types::{GameSession, LeaderboardEntry, PlayerStats, STATUS_WON};

/// How many rows the leaderboard keeps. Small on purpose: a bigger board means
/// more rent for data nobody reads.
pub const LEADERBOARD_SIZE: u32 = 10;

pub fn read(env: &Env, player: &Address) -> PlayerStats {
    storage::read_stats(env, player).unwrap_or(PlayerStats {
        games: 0,
        wins: 0,
        losses: 0,
        best_shots: 0,
        total_shots: 0,
        last_played: 0,
    })
}

pub fn leaderboard(env: &Env) -> Vec<LeaderboardEntry> {
    storage::read_leaderboard(env)
}

/// Called once, when a session reaches a terminal status.
pub fn record(env: &Env, session: &GameSession) {
    let mut stats = read(env, &session.player);
    stats.games += 1;
    stats.total_shots += session.shots_used;
    stats.last_played = session.finished_at;

    if session.status == STATUS_WON {
        stats.wins += 1;
        if stats.best_shots == 0 || session.shots_used < stats.best_shots {
            stats.best_shots = session.shots_used;
        }
        storage::write_stats(env, &session.player, &stats);
        update_leaderboard(env, &session.player, session.shots_used, session.finished_at);
    } else {
        stats.losses += 1;
        storage::write_stats(env, &session.player, &stats);
    }
}

/// Keeps the ten fastest wins, one row per player holding their personal best.
fn update_leaderboard(env: &Env, player: &Address, shots: u32, played_at: u64) {
    let existing = storage::read_leaderboard(env);
    let mut candidate = Some(LeaderboardEntry {
        player: player.clone(),
        shots,
        played_at,
    });
    let mut next: Vec<LeaderboardEntry> = Vec::new(env);

    for entry in existing.iter() {
        if entry.player == player.clone() {
            // Keep the better of the two results, one row per player.
            if entry.shots <= shots {
                push_sorted(&mut next, entry);
                candidate = None;
            }
            // On improvement the old row is dropped and the candidate replaces it.
            continue;
        }
        push_sorted(&mut next, entry);
    }

    if let Some(entry) = candidate {
        push_sorted(&mut next, entry);
    }

    while next.len() > LEADERBOARD_SIZE {
        next.pop_back();
    }

    storage::write_leaderboard(env, &next);
}

/// Inserts keeping the list sorted by fewest shots; equal scores keep the
/// earlier game first.
fn push_sorted(entries: &mut Vec<LeaderboardEntry>, entry: LeaderboardEntry) {
    let mut rebuilt: Vec<LeaderboardEntry> = Vec::new(entries.env());
    let mut inserted = false;
    let mut index = 0;

    while index < entries.len() {
        let current = entries.get_unchecked(index);
        if !inserted && entry.shots < current.shots {
            rebuilt.push_back(entry.clone());
            inserted = true;
        }
        rebuilt.push_back(current);
        index += 1;
    }

    if !inserted {
        rebuilt.push_back(entry);
    }

    *entries = rebuilt;
}
