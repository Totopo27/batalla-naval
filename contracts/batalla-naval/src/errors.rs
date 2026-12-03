use soroban_sdk::contracterror;

/// Every rule violation is a typed error, so a wallet can explain the rejection
/// instead of showing an opaque failed transaction.
#[contracterror]
#[derive(Copy, Clone, Debug, Eq, PartialEq, PartialOrd, Ord)]
#[repr(u32)]
pub enum GameError {
    /// There is no live session for this address (never started, or the
    /// temporary storage entry already expired).
    NoActiveGame = 1,
    /// The cell is outside the 10x10 board.
    OutOfBounds = 2,
    /// That cell was already fired at during this session.
    RepeatedShot = 3,
    /// The session already ended (won or lost) and cannot accept more shots.
    GameFinished = 4,
}
