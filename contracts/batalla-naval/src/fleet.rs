//! Deterministic fleet placement.
//!
//! The ships are generated from a 64-bit seed with a small xorshift generator.
//! Keeping the placement pure makes it unit-testable and keeps the randomness
//! source at the boundary: the contract derives the seed from `Env::prng`, the
//! tests pass the seed directly.

use crate::storage::FLEET_SIZES;
use crate::types::BOARD_SIZE;

pub const SHIP_COUNT: usize = FLEET_SIZES.len();

/// How many times we retry the whole fleet before falling back to the fixed
/// layout. With five ships on 100 cells a single attempt essentially never
/// fails, so this only exists to keep the loop bounded.
const MAX_FLEET_ATTEMPTS: u32 = 64;
/// How many random placements one ship gets before the whole attempt is thrown
/// away. The two-cell ship is the hard one; 300 tries is far beyond need.
const MAX_SHIP_ATTEMPTS: u32 = 300;

/// xorshift64. Tiny, no allocations, and good enough to spread ships around.
pub struct XorShift64 {
    state: u64,
}

impl XorShift64 {
    pub fn new(seed: u64) -> Self {
        // Zero is a fixed point of xorshift, so replace it with an arbitrary
        // non-zero constant.
        let state = if seed == 0 { 0x9E37_79B9_7F4A_7C15 } else { seed };
        Self { state }
    }

    fn next_u64(&mut self) -> u64 {
        let mut x = self.state;
        x ^= x << 13;
        x ^= x >> 7;
        x ^= x << 17;
        self.state = x;
        x
    }

    /// Uniform-ish value in `0..upper`.
    fn below(&mut self, upper: u32) -> u32 {
        if upper <= 1 {
            return 0;
        }
        ((self.next_u64() >> 33) as u32) % upper
    }

    fn coin(&mut self) -> bool {
        self.next_u64() & 1 == 1
    }
}

pub fn cell_index(row: u32, col: u32) -> u32 {
    row * BOARD_SIZE + col
}

/// Bit mask of one ship placed at `(row, col)`.
pub fn ship_mask(size: u32, row: u32, col: u32, horizontal: bool) -> u128 {
    let mut mask = 0u128;
    let mut offset = 0;
    while offset < size {
        let (r, c) = if horizontal {
            (row, col + offset)
        } else {
            (row + offset, col)
        };
        mask |= 1u128 << cell_index(r, c);
        offset += 1;
    }
    mask
}

/// Places the whole fleet and returns one cell mask per ship, in `FLEET_SIZES`
/// order. Ships never overlap and never leave the board.
pub fn place_fleet(seed: u64) -> [u128; SHIP_COUNT] {
    let mut rng = XorShift64::new(seed);
    let mut attempt = 0;
    while attempt < MAX_FLEET_ATTEMPTS {
        if let Some(fleet) = try_place_fleet(&mut rng) {
            return fleet;
        }
        attempt += 1;
    }
    fallback_fleet()
}

fn try_place_fleet(rng: &mut XorShift64) -> Option<[u128; SHIP_COUNT]> {
    let mut ships = [0u128; SHIP_COUNT];
    let mut occupied = 0u128;
    let mut index = 0;

    while index < SHIP_COUNT {
        let size = FLEET_SIZES[index];
        let mut tries = 0;
        let mut placed: Option<u128> = None;

        while tries < MAX_SHIP_ATTEMPTS {
            let horizontal = rng.coin();
            let (row, col) = if horizontal {
                (
                    rng.below(BOARD_SIZE),
                    rng.below(BOARD_SIZE - size + 1),
                )
            } else {
                (
                    rng.below(BOARD_SIZE - size + 1),
                    rng.below(BOARD_SIZE),
                )
            };

            let mask = ship_mask(size, row, col, horizontal);
            if mask & occupied == 0 {
                placed = Some(mask);
                break;
            }
            tries += 1;
        }

        match placed {
            Some(mask) => {
                ships[index] = mask;
                occupied |= mask;
                index += 1;
            }
            None => return None,
        }
    }

    Some(ships)
}

/// Safety net: one ship per even row, so a fleet always exists.
fn fallback_fleet() -> [u128; SHIP_COUNT] {
    let mut ships = [0u128; SHIP_COUNT];
    let mut index = 0;
    while index < SHIP_COUNT {
        ships[index] = ship_mask(FLEET_SIZES[index], (index as u32) * 2, 0, true);
        index += 1;
    }
    ships
}

/// Number of cells occupied by a ship mask.
pub fn ship_size(mask: u128) -> u32 {
    mask.count_ones()
}
