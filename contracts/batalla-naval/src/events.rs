use soroban_sdk::{contractevent, Address};

/// A new session was started (or restarted) for `player`.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct GameStarted {
    #[topic]
    pub player: Address,
    pub game_id: u32,
    pub max_shots: u32,
    pub expires_at: u32,
}

/// One shot was resolved.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct ShotFired {
    #[topic]
    pub player: Address,
    pub cell: u32,
    pub outcome: u32,
    pub shots_used: u32,
    pub status: u32,
}

/// The session reached a terminal status.
#[contractevent]
#[derive(Clone, Debug, Eq, PartialEq)]
pub struct GameFinished {
    #[topic]
    pub player: Address,
    pub game_id: u32,
    pub status: u32,
    pub shots_used: u32,
}
