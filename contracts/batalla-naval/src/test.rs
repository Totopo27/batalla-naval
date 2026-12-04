#![cfg(test)]

use soroban_sdk::testutils::storage::{Persistent, Temporary};
use soroban_sdk::testutils::{Address as _, Ledger as _};
use soroban_sdk::{Address, Env, Vec};

use crate::errors::GameError;
use crate::fleet::{place_fleet, ship_mask, ship_size};
use crate::storage::{
    DataKey, CONTRACT_VERSION, DAY_LEDGERS, FLEET_SIZES, LOOKUP_TTL_EXTEND_TO, MAX_SHOTS,
    SESSION_TTL_EXTEND_TO, SESSION_TTL_THRESHOLD,
};
use crate::types::{GameSession, GameView, STATUS_LOST, STATUS_PLAYING, STATUS_WON};
use crate::{Contract, ContractClient};

fn setup<'a>() -> (Env, Address, ContractClient<'a>) {
    let env = Env::default();
    env.mock_all_auths();
    env.ledger().with_mut(|ledger| {
        ledger.timestamp = 1_700_000_000;
    });
    let contract_id = env.register(Contract, ());
    let client = ContractClient::new(&env, &contract_id);
    (env, contract_id, client)
}

fn session_of(env: &Env, contract_id: &Address, player: &Address) -> GameSession {
    env.as_contract(contract_id, || {
        env.storage()
            .temporary()
            .get(&DataKey::Game(player.clone()))
            .expect("session should exist")
    })
}

fn cells_of(env: &Env, mask: u128) -> Vec<u32> {
    let mut cells = Vec::new(env);
    let mut cell = 0;
    while cell < 100 {
        if mask & (1u128 << cell) != 0 {
            cells.push_back(cell);
        }
        cell += 1;
    }
    cells
}

fn empty_cells(env: &Env, fleet: u128) -> Vec<u32> {
    let mut cells = Vec::new(env);
    let mut cell = 0;
    while cell < 100 {
        if fleet & (1u128 << cell) == 0 {
            cells.push_back(cell);
        }
        cell += 1;
    }
    cells
}

/// Wins in `17 + misses` shots: fire some misses first, then the whole fleet.
fn win(client: &ContractClient, env: &Env, contract_id: &Address, player: &Address, misses: u32) {
    let session = session_of(env, contract_id, player);
    let empty = empty_cells(env, session.fleet);
    let mut index = 0;
    while index < misses {
        client.fire(player, &empty.get_unchecked(index));
        index += 1;
    }
    let ship_cells = cells_of(env, session.fleet);
    index = 0;
    while index < ship_cells.len() {
        client.fire(player, &ship_cells.get_unchecked(index));
        index += 1;
    }
}

fn lose(client: &ContractClient, env: &Env, contract_id: &Address, player: &Address) {
    let session = session_of(env, contract_id, player);
    let empty = empty_cells(env, session.fleet);
    let mut index = 0;
    while index < MAX_SHOTS {
        client.fire(player, &empty.get_unchecked(index));
        index += 1;
    }
}

//
// Fleet generation
//

#[test]
fn fleet_is_valid_and_deterministic() {
    let env = Env::default();
    let fleet = place_fleet(42);
    let mut union = 0u128;

    for index in 0..5usize {
        let ship = fleet[index];
        assert_eq!(ship_size(ship), FLEET_SIZES[index]);
        assert_eq!(union & ship, 0, "ships must not overlap");
        assert_eq!(ship >> 100, 0, "ships must stay inside the board");
        union |= ship;

        // Every ship must be a straight, contiguous line.
        let cells = cells_of(&env, ship);
        assert_eq!(cells.len(), FLEET_SIZES[index]);
        let first = cells.get_unchecked(0);
        let mut same_row = true;
        let mut same_col = true;
        for position in 0..cells.len() {
            let cell = cells.get_unchecked(position);
            if cell / 10 != first / 10 {
                same_row = false;
            }
            if cell % 10 != first % 10 {
                same_col = false;
            }
        }
        assert!(same_row || same_col, "ship must be a straight line");
        let step = if same_row { 1 } else { 10 };
        for position in 1..cells.len() {
            assert_eq!(cells.get_unchecked(position), first + position * step);
        }
    }

    assert_eq!(union.count_ones(), 17);
    assert_eq!(place_fleet(42), fleet, "same seed, same fleet");
    assert_ne!(place_fleet(7), fleet, "different seed, different fleet");
}

#[test]
fn ship_mask_places_cells_row_major() {
    assert_eq!(ship_mask(2, 0, 0, true), 0b11);
    assert_eq!(ship_mask(2, 0, 0, false), 0b1 | (1u128 << 10));
    assert_eq!(
        ship_mask(3, 9, 7, true),
        (1u128 << 97) | (1u128 << 98) | (1u128 << 99)
    );
}

#[test]
fn new_game_stores_a_valid_hidden_fleet() {
    let (env, contract_id, client) = setup();
    let player = Address::generate(&env);

    let view = client.new_game(&player);
    assert_eq!(view.status, STATUS_PLAYING);
    assert_eq!(view.fleet_cells, 17);
    assert_eq!(view.ships_left, 5);
    assert_eq!(view.shots, 0);
    assert_eq!(view.hits, 0);
    assert_eq!(view.max_shots, MAX_SHOTS);
    assert_eq!(view.reveal.len(), 0, "fleet must stay hidden");
    assert_eq!(view.sunk_sizes.len(), 0, "nothing is sunk yet");
    assert_eq!(view.sunk_ships.len(), 0, "no completed hulls yet");

    let session = session_of(&env, &contract_id, &player);
    assert_eq!(session.ships.len(), 5);
    assert_eq!(session.fleet.count_ones(), 17);
    assert_eq!(session.game_id, 1);
    assert_eq!(session.expires_at, SESSION_TTL_EXTEND_TO);
}

#[test]
fn restarting_replaces_the_previous_session() {
    let (env, _, client) = setup();
    let player = Address::generate(&env);

    let first = client.new_game(&player);
    let second = client.new_game(&player);

    assert_eq!(first.game_id, 1);
    assert_eq!(second.game_id, 2);
    assert_eq!(second.shots_used, 0);

    let stats = client.get_stats(&player);
    assert_eq!(stats.games, 0);
    assert_eq!(stats.losses, 0);
    assert_eq!(stats.total_shots, 0);
}

#[test]
fn restarting_after_a_shot_records_a_loss() {
    let (env, contract_id, client) = setup();
    let player = Address::generate(&env);

    client.new_game(&player);
    let session = session_of(&env, &contract_id, &player);
    let empty = empty_cells(&env, session.fleet);
    client.fire(&player, &empty.get_unchecked(0));
    client.fire(&player, &empty.get_unchecked(1));

    let restarted = client.new_game(&player);
    assert_eq!(restarted.game_id, 2);
    assert_eq!(restarted.shots_used, 0);
    assert_eq!(restarted.status, STATUS_PLAYING);

    let stats = client.get_stats(&player);
    assert_eq!(stats.games, 1);
    assert_eq!(stats.wins, 0);
    assert_eq!(stats.losses, 1);
    assert_eq!(stats.total_shots, 2);
    assert_eq!(stats.best_shots, 0);
    assert_eq!(stats.last_played, 1_700_000_000);
    assert_eq!(client.get_leaderboard().len(), 0);
}

//
// Shooting
//

#[test]
fn fire_requires_a_session() {
    let (env, _, client) = setup();
    let player = Address::generate(&env);

    assert_eq!(
        client.try_fire(&player, &0).unwrap_err().unwrap(),
        GameError::NoActiveGame
    );
}

#[test]
fn fire_rejects_cells_outside_the_board() {
    let (env, _, client) = setup();
    let player = Address::generate(&env);
    client.new_game(&player);
    let before = client.get_game(&player);

    assert_eq!(
        client.try_fire(&player, &100).unwrap_err().unwrap(),
        GameError::OutOfBounds
    );
    assert_eq!(client.get_game(&player), before);
}

#[test]
fn fire_rejects_repeated_cells() {
    let (env, contract_id, client) = setup();
    let player = Address::generate(&env);
    client.new_game(&player);

    let session = session_of(&env, &contract_id, &player);
    let cell = empty_cells(&env, session.fleet).get_unchecked(0);

    client.fire(&player, &cell);
    let before = client.get_game(&player);
    assert_eq!(
        client.try_fire(&player, &cell).unwrap_err().unwrap(),
        GameError::RepeatedShot
    );
    assert_eq!(client.get_game(&player), before);
}

#[test]
fn miss_is_recorded_as_a_miss() {
    let (env, contract_id, client) = setup();
    let player = Address::generate(&env);
    client.new_game(&player);

    let session = session_of(&env, &contract_id, &player);
    let cell = empty_cells(&env, session.fleet).get_unchecked(0);
    let result = client.fire(&player, &cell);

    assert_eq!(result.outcome, crate::types::OUTCOME_MISS);
    assert_eq!(result.shots_used, 1);
    assert_eq!(result.shots_left, MAX_SHOTS - 1);
    assert_eq!(result.ships_left, 5);
    assert_eq!(result.status, STATUS_PLAYING);

    let view = client.get_game(&player).unwrap();
    assert_eq!(view.shots & (1u128 << cell), 1u128 << cell);
    assert_eq!(view.hits, 0);
}

#[test]
fn hit_then_sunk_tracks_the_smallest_ship() {
    let (env, contract_id, client) = setup();
    let player = Address::generate(&env);
    client.new_game(&player);

    let session = session_of(&env, &contract_id, &player);
    // FLEET_SIZES order: 5, 4, 3, 3, 2 — the last mask is the two-cell ship.
    let cells = cells_of(&env, session.ships.get_unchecked(4));

    let first = client.fire(&player, &cells.get_unchecked(0));
    assert_eq!(first.outcome, crate::types::OUTCOME_HIT);
    assert_eq!(first.sunk_size, 0);
    assert_eq!(first.sunk_ship, 0);
    assert_eq!(first.ships_left, 5);
    let active = client.get_game(&player).unwrap();
    assert_eq!(active.sunk_ships.len(), 0);
    assert_eq!(active.reveal.len(), 0);

    let second = client.fire(&player, &cells.get_unchecked(1));
    assert_eq!(second.outcome, crate::types::OUTCOME_SUNK);
    assert_eq!(second.sunk_size, 2);
    assert_eq!(second.sunk_ship, session.ships.get_unchecked(4));
    assert_eq!(second.ships_left, 4);
    let active = client.get_game(&player).unwrap();
    assert_eq!(
        active.sunk_ships,
        Vec::from_array(&env, [session.ships.get_unchecked(4)])
    );
    assert_eq!(active.reveal.len(), 0);
}

#[test]
fn active_view_lists_only_completed_hulls_in_original_fleet_order() {
    let (env, contract_id, client) = setup();
    let player = Address::generate(&env);
    let initial = client.new_game(&player);
    assert_eq!(initial.sunk_ships.len(), 0);
    assert_eq!(initial.reveal.len(), 0);

    let session = session_of(&env, &contract_id, &player);
    let first_ship = session.ships.get_unchecked(0);
    let second_ship = session.ships.get_unchecked(1);
    let last_ship = session.ships.get_unchecked(4);

    let partial_cell = cells_of(&env, first_ship).get_unchecked(0);
    let partial = client.fire(&player, &partial_cell);
    assert_eq!(partial.outcome, crate::types::OUTCOME_HIT);
    assert_eq!(partial.sunk_ship, 0);

    for cell in cells_of(&env, last_ship).iter() {
        client.fire(&player, &cell);
    }
    for cell in cells_of(&env, second_ship).iter() {
        client.fire(&player, &cell);
    }

    let view = client.get_game(&player).unwrap();
    assert_eq!(view.status, STATUS_PLAYING);
    assert_eq!(
        view.sunk_ships,
        Vec::from_array(&env, [second_ship, last_ship])
    );
    assert_eq!(view.reveal.len(), 0);
    assert!(!view.sunk_ships.contains(first_ship));
    assert_eq!(view.sunk_ships.len(), 2);
}

#[test]
fn sinking_every_ship_wins_and_reveals_the_fleet() {
    let (env, contract_id, client) = setup();
    let player = Address::generate(&env);
    client.new_game(&player);

    let session = session_of(&env, &contract_id, &player);
    let ship_cells = cells_of(&env, session.fleet);

    let mut index = 0;
    let mut last = None;
    while index < ship_cells.len() {
        last = Some(client.fire(&player, &ship_cells.get_unchecked(index)));
        index += 1;
    }
    let last = last.unwrap();

    assert_eq!(last.outcome, crate::types::OUTCOME_WON);
    assert_eq!(last.status, STATUS_WON);
    assert_eq!(last.ships_left, 0);
    assert_eq!(last.shots_left, MAX_SHOTS - 17);
    let final_cell = ship_cells.get_unchecked(ship_cells.len() - 1);
    let mut final_ship = 0;
    for ship in session.ships.iter() {
        if ship & (1u128 << final_cell) != 0 {
            final_ship = ship;
            break;
        }
    }
    assert_ne!(final_ship, 0);
    assert_eq!(last.sunk_ship, final_ship);

    let view: GameView = client.get_game(&player).unwrap();
    assert_eq!(view.status, STATUS_WON);
    assert_eq!(view.reveal, session.ships);
    assert_eq!(view.sunk_ships, view.reveal);
    assert_eq!(view.sunk_sizes.len(), 5, "every ship is down");
    assert!(view.finished_at > 0);
}

#[test]
fn running_out_of_shots_loses_the_game() {
    let (env, contract_id, client) = setup();
    let player = Address::generate(&env);
    client.new_game(&player);

    let session = session_of(&env, &contract_id, &player);
    let empty = empty_cells(&env, session.fleet);
    let mut index = 0;
    let mut result = None;
    while index < MAX_SHOTS {
        result = Some(client.fire(&player, &empty.get_unchecked(index)));
        index += 1;
    }
    let result = result.unwrap();

    assert_eq!(result.outcome, crate::types::OUTCOME_LOST);
    assert_eq!(result.status, STATUS_LOST);
    assert_eq!(result.shots_used, MAX_SHOTS);
    assert_eq!(result.shots_left, 0);

    let view = client.get_game(&player).unwrap();
    assert_eq!(view.status, STATUS_LOST);
    assert_eq!(view.reveal.len(), 5, "a lost game reveals the fleet too");
}

#[test]
fn finished_games_reject_more_shots() {
    let (env, contract_id, client) = setup();
    let player = Address::generate(&env);
    client.new_game(&player);
    win(&client, &env, &contract_id, &player, 0);
    let before = client.get_game(&player);

    assert_eq!(
        client.try_fire(&player, &50).unwrap_err().unwrap(),
        GameError::GameFinished
    );
    assert_eq!(client.get_game(&player), before);
}

//
// Persistent state
//

#[test]
fn a_win_updates_stats_and_leaderboard() {
    let (env, contract_id, client) = setup();
    let player = Address::generate(&env);
    client.new_game(&player);
    win(&client, &env, &contract_id, &player, 0);

    let stats = client.get_stats(&player);
    assert_eq!(stats.games, 1);
    assert_eq!(stats.wins, 1);
    assert_eq!(stats.losses, 0);
    assert_eq!(stats.best_shots, 17);
    assert_eq!(stats.total_shots, 17);

    let board = client.get_leaderboard();
    assert_eq!(board.len(), 1);
    assert_eq!(board.get_unchecked(0).player, player);
    assert_eq!(board.get_unchecked(0).shots, 17);
}

#[test]
fn a_loss_updates_stats_but_not_the_leaderboard() {
    let (env, contract_id, client) = setup();
    let player = Address::generate(&env);
    client.new_game(&player);
    lose(&client, &env, &contract_id, &player);

    let stats = client.get_stats(&player);
    assert_eq!(stats.games, 1);
    assert_eq!(stats.wins, 0);
    assert_eq!(stats.losses, 1);
    assert_eq!(stats.best_shots, 0);
    assert_eq!(stats.total_shots, MAX_SHOTS);

    assert_eq!(client.get_leaderboard().len(), 0);
}

#[test]
fn unknown_players_have_zeroed_stats() {
    let (env, _, client) = setup();
    let player = Address::generate(&env);

    let stats = client.get_stats(&player);
    assert_eq!(stats.games, 0);
    assert_eq!(stats.best_shots, 0);
}

#[test]
fn leaderboard_keeps_one_row_per_player_and_the_ten_best() {
    let (env, contract_id, client) = setup();

    for misses in 0..11 {
        let player = Address::generate(&env);
        client.new_game(&player);
        win(&client, &env, &contract_id, &player, misses);
    }

    let board = client.get_leaderboard();
    assert_eq!(board.len(), 10, "only the ten best wins are kept");
    let mut previous = 0;
    for entry in board.iter() {
        assert!(entry.shots >= previous, "board stays sorted");
        assert!(entry.shots >= 17);
        previous = entry.shots;
    }
    assert_eq!(board.get_unchecked(0).shots, 17);
    assert_eq!(board.get_unchecked(9).shots, 26);

    // Winning again with a worse score must not push the player down.
    let replay = Address::generate(&env);
    client.new_game(&replay);
    win(&client, &env, &contract_id, &replay, 0);
    client.new_game(&replay);
    win(&client, &env, &contract_id, &replay, 3);

    let board = client.get_leaderboard();
    let mut rows = 0;
    for entry in board.iter() {
        if entry.player == replay {
            rows += 1;
            assert_eq!(entry.shots, 17);
        }
    }
    assert_eq!(rows, 1);
}

//
// TTL
//

#[test]
fn config_is_created_on_first_read() {
    let (env, _, client) = setup();
    let config = client.get_config();

    assert_eq!(config.max_shots, MAX_SHOTS);
    assert_eq!(config.fleet_cells, 17);
    assert_eq!(config.session_ttl_ledgers, SESSION_TTL_EXTEND_TO);
    assert_eq!(config.fleet_sizes, Vec::from_array(&env, FLEET_SIZES));
    assert_eq!(config.version, 2);
    assert_eq!(config.version, CONTRACT_VERSION);
}

#[test]
fn every_shot_pushes_the_session_ttl_back_to_seven_days() {
    let (env, contract_id, client) = setup();
    let player = Address::generate(&env);
    client.new_game(&player);

    // Sit just under the renewal threshold: less than one day of rent left.
    env.ledger().with_mut(|ledger| {
        ledger.sequence_number += SESSION_TTL_EXTEND_TO - DAY_LEDGERS / 2;
    });

    let key = DataKey::Game(player.clone());
    let before = env.as_contract(&contract_id, || env.storage().temporary().get_ttl(&key));
    assert!(before < SESSION_TTL_EXTEND_TO);

    let session = session_of(&env, &contract_id, &player);
    let cell = empty_cells(&env, session.fleet).get_unchecked(0);
    client.fire(&player, &cell);

    let after = env.as_contract(&contract_id, || env.storage().temporary().get_ttl(&key));
    assert!(
        after >= SESSION_TTL_EXTEND_TO - 1,
        "session TTL should be renewed on play, got {after}"
    );
    let view = client.get_game(&player).unwrap();
    assert_eq!(view.expires_at, after + env.ledger().sequence());
}

#[test]
fn firing_above_renewal_threshold_keeps_exact_expires_at() {
    let (env, contract_id, client) = setup();
    let player = Address::generate(&env);
    client.new_game(&player);

    // 4 days remain (> SESSION_TTL_THRESHOLD), so firing must not extend TTL.
    env.ledger().with_mut(|ledger| {
        ledger.sequence_number += 3 * DAY_LEDGERS;
    });

    let session = session_of(&env, &contract_id, &player);
    let cell = empty_cells(&env, session.fleet).get_unchecked(0);
    client.fire(&player, &cell);

    let key = DataKey::Game(player.clone());
    let actual_ttl = env.as_contract(&contract_id, || env.storage().temporary().get_ttl(&key));
    assert!(actual_ttl > SESSION_TTL_THRESHOLD);
    let view = client.get_game(&player).unwrap();
    assert_eq!(view.expires_at, actual_ttl + env.ledger().sequence());
    assert_eq!(view.expires_at, SESSION_TTL_EXTEND_TO);
}

#[test]
fn restarting_grants_a_fresh_seven_day_window() {
    let (env, contract_id, client) = setup();
    let player = Address::generate(&env);
    client.new_game(&player);

    env.ledger().with_mut(|ledger| {
        ledger.sequence_number += 3 * DAY_LEDGERS;
    });

    client.new_game(&player);
    let key = DataKey::Game(player.clone());
    let actual_ttl = env.as_contract(&contract_id, || env.storage().temporary().get_ttl(&key));
    assert!(actual_ttl > SESSION_TTL_THRESHOLD);
    let view = client.get_game(&player).unwrap();
    assert_eq!(actual_ttl, SESSION_TTL_EXTEND_TO);
    assert_eq!(view.expires_at, actual_ttl + env.ledger().sequence());
}

#[test]
fn reading_a_session_does_not_extend_its_ttl() {
    let (env, contract_id, client) = setup();
    let player = Address::generate(&env);
    client.new_game(&player);

    // Drop the session under the renewal threshold: an abandoned board must be
    // reclaimed even if somebody keeps looking at it.
    env.ledger().with_mut(|ledger| {
        ledger.sequence_number += SESSION_TTL_EXTEND_TO - DAY_LEDGERS + 100;
    });

    let key = DataKey::Game(player.clone());
    let before = env.as_contract(&contract_id, || env.storage().temporary().get_ttl(&key));
    assert_eq!(before, DAY_LEDGERS - 100);

    let view = client.get_game(&player).unwrap();
    assert_eq!(view.expires_at - view.current_ledger, DAY_LEDGERS - 100);

    let after = env.as_contract(&contract_id, || env.storage().temporary().get_ttl(&key));
    assert_eq!(after, before, "get_game must leave the session rent alone");
}

#[test]
fn abandoned_sessions_expire_while_stats_survive() {
    let (env, contract_id, client) = setup();
    let player = Address::generate(&env);
    client.new_game(&player);
    win(&client, &env, &contract_id, &player, 0);

    // Stats and leaderboard live in persistent storage: up to 180 days of rent.
    let stats_key = DataKey::Stats(player.clone());
    let stats_ttl = env.as_contract(&contract_id, || {
        env.storage().persistent().get_ttl(&stats_key)
    });
    assert!(stats_ttl >= LOOKUP_TTL_EXTEND_TO - 1);

    // Jump past the session lifetime without touching it.
    env.ledger().with_mut(|ledger| {
        ledger.sequence_number += SESSION_TTL_EXTEND_TO + DAY_LEDGERS;
    });

    assert!(
        client.get_game(&player).is_none(),
        "the temporary session must be gone"
    );

    let stats = client.get_stats(&player);
    assert_eq!(stats.wins, 1, "persistent stats survive the session");
    assert_eq!(client.get_leaderboard().len(), 1);
}

#[test]
fn stats_survive_a_second_session() {
    let (env, contract_id, client) = setup();
    let player = Address::generate(&env);

    client.new_game(&player);
    win(&client, &env, &contract_id, &player, 0);
    client.new_game(&player);
    lose(&client, &env, &contract_id, &player);

    let stats = client.get_stats(&player);
    assert_eq!(stats.games, 2);
    assert_eq!(stats.wins, 1);
    assert_eq!(stats.losses, 1);
    assert_eq!(stats.best_shots, 17);
}
