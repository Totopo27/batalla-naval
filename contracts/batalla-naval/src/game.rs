use soroban_sdk::{Address, Env, Vec};

use crate::errors::GameError;
use crate::events::{GameFinished, GameStarted, ShotFired};
use crate::fleet::{place_fleet, ship_size};
use crate::storage::{self, SESSION_TTL_EXTEND_TO, SESSION_TTL_THRESHOLD};
use crate::types::{
    GameSession, GameView, ShotResult, BOARD_SIZE, CELL_COUNT, OUTCOME_HIT, OUTCOME_LOST,
    OUTCOME_MISS, OUTCOME_SUNK, OUTCOME_WON, STATUS_LOST, STATUS_PLAYING, STATUS_WON,
};

/// Starts a new session, replacing any previous one. Abandoning a live game
/// after firing at least one shot records a loss before opening the new board.
pub fn new_game(env: &Env, player: Address) -> Result<GameView, GameError> {
    player.require_auth();

    let config = storage::config(env);
    let now = env.ledger().timestamp();

    if let Some(mut previous) = storage::read_game(env, &player) {
        if previous.status == STATUS_PLAYING && previous.shots_used > 0 {
            previous.status = STATUS_LOST;
            previous.finished_at = now;
            GameFinished {
                player: player.clone(),
                game_id: previous.game_id,
                status: STATUS_LOST,
                shots_used: previous.shots_used,
            }
            .publish(env);
            crate::stats::record(env, &previous);
        }
    }

    let game_id = storage::next_game_id(env);
    let seed = fleet_seed(env, game_id);

    let ships = place_fleet(seed);
    let mut fleet = 0u128;
    let mut index = 0;
    while index < ships.len() {
        fleet |= ships[index];
        index += 1;
    }

    let session = GameSession {
        player: player.clone(),
        game_id,
        fleet,
        ships: Vec::from_array(env, ships),
        hits: 0,
        shots: 0,
        shots_used: 0,
        max_shots: config.max_shots,
        status: STATUS_PLAYING,
        started_at: now,
        finished_at: 0,
        expires_at: env.ledger().sequence().saturating_add(SESSION_TTL_EXTEND_TO),
    };

    storage::write_game(env, &player, &session, true);

    GameStarted {
        player: player.clone(),
        game_id,
        max_shots: session.max_shots,
        expires_at: session.expires_at,
    }
    .publish(env);

    Ok(view(env, &session))
}

/// Resolves one shot. Every rule of the game is enforced here; the frontend
/// only sends coordinates.
pub fn fire(env: &Env, player: Address, cell: u32) -> Result<ShotResult, GameError> {
    player.require_auth();

    let mut session = storage::read_game(env, &player).ok_or(GameError::NoActiveGame)?;

    if session.status != STATUS_PLAYING {
        return Err(GameError::GameFinished);
    }
    if cell >= CELL_COUNT {
        return Err(GameError::OutOfBounds);
    }

    let bit = 1u128 << cell;
    if session.shots & bit != 0 {
        return Err(GameError::RepeatedShot);
    }

    session.shots |= bit;
    session.shots_used += 1;

    let mut outcome = OUTCOME_MISS;
    let mut sunk_size = 0;
    let mut sunk_ship = 0;
    if session.fleet & bit != 0 {
        session.hits |= bit;
        outcome = OUTCOME_HIT;
        let mut index = 0;
        while index < session.ships.len() {
            let ship = session.ships.get_unchecked(index);
            if ship & bit != 0 {
                if ship & session.hits == ship {
                    outcome = OUTCOME_SUNK;
                    sunk_size = ship_size(ship);
                    sunk_ship = ship;
                }
                break;
            }
            index += 1;
        }
    }

    let mut finished_now = false;
    if session.hits == session.fleet {
        session.status = STATUS_WON;
        outcome = OUTCOME_WON;
        finished_now = true;
    } else if session.shots_used >= session.max_shots {
        session.status = STATUS_LOST;
        outcome = OUTCOME_LOST;
        finished_now = true;
    }

    if finished_now {
        session.finished_at = env.ledger().timestamp();
    }
    // Every shot checks the renewal threshold; when one day or less remains,
    // extend both ledger rent and `expires_at` together to seven days.
    let ledger_seq = env.ledger().sequence();
    let renew_ttl = session.expires_at <= ledger_seq.saturating_add(SESSION_TTL_THRESHOLD);
    if renew_ttl {
        session.expires_at = ledger_seq.saturating_add(SESSION_TTL_EXTEND_TO);
    }
    storage::write_game(env, &player, &session, renew_ttl);

    ShotFired {
        player: player.clone(),
        cell,
        outcome,
        shots_used: session.shots_used,
        status: session.status,
    }
    .publish(env);

    if finished_now {
        GameFinished {
            player: player.clone(),
            game_id: session.game_id,
            status: session.status,
            shots_used: session.shots_used,
        }
        .publish(env);
        crate::stats::record(env, &session);
    }

    Ok(ShotResult {
        cell,
        outcome,
        sunk_size,
        sunk_ship,
        shots_used: session.shots_used,
        shots_left: session.max_shots - session.shots_used,
        ships_left: ships_left(&session),
        status: session.status,
    })
}

/// Public snapshot of a session, or `None` when there is nothing stored (never
/// played, or the temporary entry expired).
pub fn current(env: &Env, player: &Address) -> Option<GameView> {
    storage::read_game(env, player).map(|session| view(env, &session))
}

pub fn view(env: &Env, session: &GameSession) -> GameView {
    let finished = session.status != STATUS_PLAYING;
    let reveal = if finished {
        session.ships.clone()
    } else {
        Vec::new(env)
    };

    let mut sunk_sizes = Vec::new(env);
    let mut sunk_ships = Vec::new(env);
    let mut index = 0;
    while index < session.ships.len() {
        let ship = session.ships.get_unchecked(index);
        if session.hits & ship == ship {
            sunk_sizes.push_back(ship_size(ship));
            sunk_ships.push_back(ship);
        }
        index += 1;
    }

    GameView {
        player: session.player.clone(),
        game_id: session.game_id,
        board_size: BOARD_SIZE,
        shots: session.shots,
        hits: session.hits,
        ships_left: ships_left(session),
        fleet_cells: session.fleet.count_ones(),
        shots_used: session.shots_used,
        max_shots: session.max_shots,
        status: session.status,
        started_at: session.started_at,
        finished_at: session.finished_at,
        sunk_sizes,
        sunk_ships,
        expires_at: session.expires_at,
        current_ledger: env.ledger().sequence(),
        reveal,
    }
}

/// Ships whose cells are not all hit yet.
pub fn ships_left(session: &GameSession) -> u32 {
    let mut left = 0;
    let mut index = 0;
    while index < session.ships.len() {
        let ship = session.ships.get_unchecked(index);
        if ship & session.hits != ship {
            left += 1;
        }
        index += 1;
    }
    left
}

/// The network PRNG is seeded per transaction, which makes the fleet
/// unpredictable before the game starts. It is not a secret source, so the
/// board is only as hidden as the ledger allows.
fn fleet_seed(env: &Env, game_id: u32) -> u64 {
    let entropy: u64 = env.prng().gen_range(0..=u64::MAX);
    entropy ^ (game_id as u64).wrapping_mul(0x9E37_79B9_7F4A_7C15)
}
