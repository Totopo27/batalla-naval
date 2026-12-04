use soroban_sdk::{contracttype, Address, Vec};

/// The board is a 10x10 grid. Cells are numbered row-major:
/// `cell = row * BOARD_SIZE + col`, so `A1` is 0 and `J10` is 99.
pub const BOARD_SIZE: u32 = 10;
pub const CELL_COUNT: u32 = BOARD_SIZE * BOARD_SIZE;

/// Session lifecycle. 0 keeps the board hidden, 1 and 2 reveal the fleet.
pub const STATUS_PLAYING: u32 = 0;
pub const STATUS_WON: u32 = 1;
pub const STATUS_LOST: u32 = 2;

/// What a single shot produced.
pub const OUTCOME_MISS: u32 = 0;
pub const OUTCOME_HIT: u32 = 1;
pub const OUTCOME_SUNK: u32 = 2;
pub const OUTCOME_WON: u32 = 3;
pub const OUTCOME_LOST: u32 = 4;

/// Contract-wide settings kept in `instance` storage.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct Config {
    /// Shots allowed before the game is lost.
    pub max_shots: u32,
    /// Ship lengths of the hidden fleet, biggest first.
    pub fleet_sizes: Vec<u32>,
    /// Total ship cells that must be hit to win.
    pub fleet_cells: u32,
    /// Ledgers a session survives without activity.
    pub session_ttl_ledgers: u32,
    /// Bumped whenever the rules change.
    pub version: u32,
}

/// The hidden fleet plus the shot history. Lives in `temporary` storage, so an
/// abandoned session is reclaimed by the network instead of renting forever.
///
/// `ships[i]` is the cell mask of ship `i`, `fleet` is the union of all ships,
/// `hits` are the cells that actually contained a ship, and `shots` is every
/// cell the player already fired at.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct GameSession {
    pub player: Address,
    pub game_id: u32,
    pub fleet: u128,
    pub ships: Vec<u128>,
    pub hits: u128,
    pub shots: u128,
    pub shots_used: u32,
    pub max_shots: u32,
    pub status: u32,
    pub started_at: u64,
    pub finished_at: u64,
    /// Ledger at which the temporary entry expires if nobody plays again.
    pub expires_at: u32,
}

/// What the frontend is allowed to see while the game is running.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct GameView {
    pub player: Address,
    pub game_id: u32,
    pub board_size: u32,
    /// Cells already fired at.
    pub shots: u128,
    /// Cells that were hits. `shots & !hits` are the misses.
    pub hits: u128,
    /// Ships still afloat.
    pub ships_left: u32,
    /// Total ship cells that must be hit.
    pub fleet_cells: u32,
    pub shots_used: u32,
    pub max_shots: u32,
    pub status: u32,
    pub started_at: u64,
    pub finished_at: u64,
    /// Lengths of the ships already sunk, so the HUD survives a page reload
    /// without leaking where the surviving ships are.
    pub sunk_sizes: Vec<u32>,
    /// Completed ship masks in their original fleet order. Partial and afloat
    /// hulls are never included.
    pub sunk_ships: Vec<u128>,
    /// Ledger at which the session evaporates unless the player shoots again.
    pub expires_at: u32,
    /// Ledger sequence of the call, so the UI can show the remaining window.
    pub current_ledger: u32,
    /// Cell masks of every ship. Empty while the game is still running.
    pub reveal: Vec<u128>,
}

/// Result of a single shot.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ShotResult {
    pub cell: u32,
    pub outcome: u32,
    /// Length of the ship sunk by this shot, 0 when nothing sank.
    pub sunk_size: u32,
    /// Mask of the ship sunk by this shot, 0 when nothing sank.
    pub sunk_ship: u128,
    pub shots_used: u32,
    pub shots_left: u32,
    pub ships_left: u32,
    pub status: u32,
}

/// Per-player history kept in `persistent` storage.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct PlayerStats {
    pub games: u32,
    pub wins: u32,
    pub losses: u32,
    /// Fewest shots used to win, 0 when the player never won.
    pub best_shots: u32,
    pub total_shots: u32,
    pub last_played: u64,
}

/// One row of the top-10 board. Only wins are ranked.
#[contracttype]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct LeaderboardEntry {
    pub player: Address,
    pub shots: u32,
    pub played_at: u64,
}
