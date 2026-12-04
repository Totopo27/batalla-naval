import { Buffer } from "buffer";
import { Address } from "@stellar/stellar-sdk";
import {
  AssembledTransaction,
  Client as ContractClient,
  ClientOptions as ContractClientOptions,
  MethodOptions,
  Result,
  Spec as ContractSpec,
} from "@stellar/stellar-sdk/contract";
import type {
  u32,
  i32,
  u64,
  i64,
  u128,
  i128,
  u256,
  i256,
  Option,
  Timepoint,
  Duration,
} from "@stellar/stellar-sdk/contract";
export * from "@stellar/stellar-sdk";
export * as contract from "@stellar/stellar-sdk/contract";
export * as rpc from "@stellar/stellar-sdk/rpc";

if (typeof window !== "undefined") {
  //@ts-ignore Buffer exists
  window.Buffer = window.Buffer || Buffer;
}





/**
 * Existing public Testnet metadata retained for frontend configuration.
 * That deployment predates this generated API and must pass a compatibility
 * check before these bindings are used to sign transactions.
 */
export const networks = {
  testnet: {
    networkPassphrase: "Test SDF Network ; September 2015",
    contractId: "CAAW5PAQTRVRL6F4NSXW4MQE4JH7PD5EELLPZ2OL4DGPVEZQNP7RLM5L",
  }
} as const

/**
 * Contract-wide settings kept in `instance` storage.
 */
export interface Config {
  /**
 * Total ship cells that must be hit to win.
 */
fleet_cells: u32;
  /**
 * Ship lengths of the hidden fleet, biggest first.
 */
fleet_sizes: Array<u32>;
  /**
 * Shots allowed before the game is lost.
 */
max_shots: u32;
  /**
 * Ledgers a session survives without activity.
 */
session_ttl_ledgers: u32;
  /**
 * Bumped whenever the rules change.
 */
version: u32;
}


/**
 * What the frontend is allowed to see while the game is running.
 */
export interface GameView {
  board_size: u32;
  /**
 * Ledger sequence of the call, so the UI can show the remaining window.
 */
current_ledger: u32;
  /**
 * Ledger at which the session evaporates unless the player shoots again.
 */
expires_at: u32;
  finished_at: u64;
  /**
 * Total ship cells that must be hit.
 */
fleet_cells: u32;
  game_id: u32;
  /**
 * Cells that were hits. `shots & !hits` are the misses.
 */
hits: u128;
  max_shots: u32;
  player: string;
  /**
 * Cell masks of every ship. Empty while the game is still running.
 */
reveal: Array<u128>;
  /**
 * Ships still afloat.
 */
ships_left: u32;
  /**
 * Cells already fired at.
 */
shots: u128;
  shots_used: u32;
  started_at: u64;
  status: u32;
  /**
 * Completed ship masks in their original fleet order. Partial and afloat
 * hulls are never included.
 */
sunk_ships: Array<u128>;
  /**
 * Lengths of the ships already sunk, so the HUD survives a page reload
 * without leaking where the surviving ships are.
 */
sunk_sizes: Array<u32>;
}


/**
 * Result of a single shot.
 */
export interface ShotResult {
  cell: u32;
  outcome: u32;
  ships_left: u32;
  shots_left: u32;
  shots_used: u32;
  status: u32;
  /**
 * Mask of the ship sunk by this shot, 0 when nothing sank.
 */
sunk_ship: u128;
  /**
 * Length of the ship sunk by this shot, 0 when nothing sank.
 */
sunk_size: u32;
}


/**
 * Per-player history kept in `persistent` storage.
 */
export interface PlayerStats {
  /**
 * Fewest shots used to win, 0 when the player never won.
 */
best_shots: u32;
  games: u32;
  last_played: u64;
  losses: u32;
  total_shots: u32;
  wins: u32;
}


/**
 * One row of the top-10 board. Only wins are ranked.
 */
export interface LeaderboardEntry {
  played_at: u64;
  player: string;
  shots: u32;
}

/**
 * Every rule violation is a typed error, so a wallet can explain the rejection
 * instead of showing an opaque failed transaction.
 */
export const GameError = {
  /**
   * There is no live session for this address (never started, or the
   * temporary storage entry already expired).
   */
  1: {message:"NoActiveGame"},
  /**
   * The cell is outside the 10x10 board.
   */
  2: {message:"OutOfBounds"},
  /**
   * That cell was already fired at during this session.
   */
  3: {message:"RepeatedShot"},
  /**
   * The session already ended (won or lost) and cannot accept more shots.
   */
  4: {message:"GameFinished"}
}




export interface Client {
  /**
   * Construct and simulate a fire transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Fires at `cell` (0..99, row-major: `A1` = 0, `J10` = 99).
   */
  fire: ({player, cell}: {player: string, cell: u32}, options?: MethodOptions) => Promise<AssembledTransaction<Result<ShotResult>>>

  /**
   * Construct and simulate a get_game transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Current session, or `None` when there is none (never played, or the
   * temporary entry expired). The fleet is revealed only after the game.
   */
  get_game: ({player}: {player: string}, options?: MethodOptions) => Promise<AssembledTransaction<Option<GameView>>>

  /**
   * Construct and simulate a new_game transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Starts a new session (restarting any previous one; an active board with
   * at least one shot counts as a loss) and returns the board with the fleet hidden.
   */
  new_game: ({player}: {player: string}, options?: MethodOptions) => Promise<AssembledTransaction<Result<GameView>>>

  /**
   * Construct and simulate a get_stats transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Accumulated results of one player.
   */
  get_stats: ({player}: {player: string}, options?: MethodOptions) => Promise<AssembledTransaction<PlayerStats>>

  /**
   * Construct and simulate a get_config transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Contract-wide settings: fleet, shot limit and session TTL.
   */
  get_config: (options?: MethodOptions) => Promise<AssembledTransaction<Config>>

  /**
   * Construct and simulate a get_leaderboard transaction. Returns an `AssembledTransaction` object which will have a `result` field containing the result of the simulation. If this transaction changes contract state, you will need to call `signAndSend()` on the returned object.
   * Top ten fastest wins.
   */
  get_leaderboard: (options?: MethodOptions) => Promise<AssembledTransaction<Array<LeaderboardEntry>>>

}
export class Client extends ContractClient {
  static async deploy<T = Client>(
    /** Options for initializing a Client as well as for calling a method, with extras specific to deploying. */
    options: MethodOptions &
      Omit<ContractClientOptions, "contractId"> & {
        /** The hash of the Wasm blob, which must already be installed on-chain. */
        wasmHash: Buffer | string;
        /** Salt used to generate the contract's ID. Passed through to {@link Operation.createCustomContract}. Default: random. */
        salt?: Buffer | Uint8Array;
        /** The format used to decode `wasmHash`, if it's provided as a string. */
        format?: "hex" | "base64";
      }
  ): Promise<AssembledTransaction<T>> {
    return ContractClient.deploy(null, options)
  }
  constructor(public readonly options: ContractClientOptions) {
    super(
      new ContractSpec([ "AAAAAAAAADlGaXJlcyBhdCBgY2VsbGAgKDAuLjk5LCByb3ctbWFqb3I6IGBBMWAgPSAwLCBgSjEwYCA9IDk5KS4AAAAAAAAEZmlyZQAAAAIAAAAAAAAABnBsYXllcgAAAAAAEwAAAAAAAAAEY2VsbAAAAAQAAAABAAAD6QAAB9AAAAAKU2hvdFJlc3VsdAAAAAAH0AAAAAlHYW1lRXJyb3IAAAA=",
        "AAAAAAAAAIhDdXJyZW50IHNlc3Npb24sIG9yIGBOb25lYCB3aGVuIHRoZXJlIGlzIG5vbmUgKG5ldmVyIHBsYXllZCwgb3IgdGhlCnRlbXBvcmFyeSBlbnRyeSBleHBpcmVkKS4gVGhlIGZsZWV0IGlzIHJldmVhbGVkIG9ubHkgYWZ0ZXIgdGhlIGdhbWUuAAAACGdldF9nYW1lAAAAAQAAAAAAAAAGcGxheWVyAAAAAAATAAAAAQAAA+gAAAfQAAAACEdhbWVWaWV3",
        "AAAAAAAAAJhTdGFydHMgYSBuZXcgc2Vzc2lvbiAocmVzdGFydGluZyBhbnkgcHJldmlvdXMgb25lOyBhbiBhY3RpdmUgYm9hcmQgd2l0aAphdCBsZWFzdCBvbmUgc2hvdCBjb3VudHMgYXMgYSBsb3NzKSBhbmQgcmV0dXJucyB0aGUgYm9hcmQgd2l0aCB0aGUgZmxlZXQgaGlkZGVuLgAAAAhuZXdfZ2FtZQAAAAEAAAAAAAAABnBsYXllcgAAAAAAEwAAAAEAAAPpAAAH0AAAAAhHYW1lVmlldwAAB9AAAAAJR2FtZUVycm9yAAAA",
        "AAAAAAAAACJBY2N1bXVsYXRlZCByZXN1bHRzIG9mIG9uZSBwbGF5ZXIuAAAAAAAJZ2V0X3N0YXRzAAAAAAAAAQAAAAAAAAAGcGxheWVyAAAAAAATAAAAAQAAB9AAAAALUGxheWVyU3RhdHMA",
        "AAAAAAAAADpDb250cmFjdC13aWRlIHNldHRpbmdzOiBmbGVldCwgc2hvdCBsaW1pdCBhbmQgc2Vzc2lvbiBUVEwuAAAAAAAKZ2V0X2NvbmZpZwAAAAAAAAAAAAEAAAfQAAAABkNvbmZpZwAA",
        "AAAAAAAAABVUb3AgdGVuIGZhc3Rlc3Qgd2lucy4AAAAAAAAPZ2V0X2xlYWRlcmJvYXJkAAAAAAAAAAABAAAD6gAAB9AAAAAQTGVhZGVyYm9hcmRFbnRyeQ==",
        "AAAAAQAAADJDb250cmFjdC13aWRlIHNldHRpbmdzIGtlcHQgaW4gYGluc3RhbmNlYCBzdG9yYWdlLgAAAAAAAAAAAAZDb25maWcAAAAAAAUAAAApVG90YWwgc2hpcCBjZWxscyB0aGF0IG11c3QgYmUgaGl0IHRvIHdpbi4AAAAAAAALZmxlZXRfY2VsbHMAAAAABAAAADBTaGlwIGxlbmd0aHMgb2YgdGhlIGhpZGRlbiBmbGVldCwgYmlnZ2VzdCBmaXJzdC4AAAALZmxlZXRfc2l6ZXMAAAAD6gAAAAQAAAAmU2hvdHMgYWxsb3dlZCBiZWZvcmUgdGhlIGdhbWUgaXMgbG9zdC4AAAAAAAltYXhfc2hvdHMAAAAAAAAEAAAALExlZGdlcnMgYSBzZXNzaW9uIHN1cnZpdmVzIHdpdGhvdXQgYWN0aXZpdHkuAAAAE3Nlc3Npb25fdHRsX2xlZGdlcnMAAAAABAAAACFCdW1wZWQgd2hlbmV2ZXIgdGhlIHJ1bGVzIGNoYW5nZS4AAAAAAAAHdmVyc2lvbgAAAAAE",
        "AAAAAQAAAD5XaGF0IHRoZSBmcm9udGVuZCBpcyBhbGxvd2VkIHRvIHNlZSB3aGlsZSB0aGUgZ2FtZSBpcyBydW5uaW5nLgAAAAAAAAAAAAhHYW1lVmlldwAAABEAAAAAAAAACmJvYXJkX3NpemUAAAAAAAQAAABFTGVkZ2VyIHNlcXVlbmNlIG9mIHRoZSBjYWxsLCBzbyB0aGUgVUkgY2FuIHNob3cgdGhlIHJlbWFpbmluZyB3aW5kb3cuAAAAAAAADmN1cnJlbnRfbGVkZ2VyAAAAAAAEAAAARkxlZGdlciBhdCB3aGljaCB0aGUgc2Vzc2lvbiBldmFwb3JhdGVzIHVubGVzcyB0aGUgcGxheWVyIHNob290cyBhZ2Fpbi4AAAAAAApleHBpcmVzX2F0AAAAAAAEAAAAAAAAAAtmaW5pc2hlZF9hdAAAAAAGAAAAIlRvdGFsIHNoaXAgY2VsbHMgdGhhdCBtdXN0IGJlIGhpdC4AAAAAAAtmbGVldF9jZWxscwAAAAAEAAAAAAAAAAdnYW1lX2lkAAAAAAQAAAA1Q2VsbHMgdGhhdCB3ZXJlIGhpdHMuIGBzaG90cyAmICFoaXRzYCBhcmUgdGhlIG1pc3Nlcy4AAAAAAAAEaGl0cwAAAAoAAAAAAAAACW1heF9zaG90cwAAAAAAAAQAAAAAAAAABnBsYXllcgAAAAAAEwAAAEBDZWxsIG1hc2tzIG9mIGV2ZXJ5IHNoaXAuIEVtcHR5IHdoaWxlIHRoZSBnYW1lIGlzIHN0aWxsIHJ1bm5pbmcuAAAABnJldmVhbAAAAAAD6gAAAAoAAAATU2hpcHMgc3RpbGwgYWZsb2F0LgAAAAAKc2hpcHNfbGVmdAAAAAAABAAAABdDZWxscyBhbHJlYWR5IGZpcmVkIGF0LgAAAAAFc2hvdHMAAAAAAAAKAAAAAAAAAApzaG90c191c2VkAAAAAAAEAAAAAAAAAApzdGFydGVkX2F0AAAAAAAGAAAAAAAAAAZzdGF0dXMAAAAAAAQAAABgQ29tcGxldGVkIHNoaXAgbWFza3MgaW4gdGhlaXIgb3JpZ2luYWwgZmxlZXQgb3JkZXIuIFBhcnRpYWwgYW5kIGFmbG9hdApodWxscyBhcmUgbmV2ZXIgaW5jbHVkZWQuAAAACnN1bmtfc2hpcHMAAAAAA+oAAAAKAAAAc0xlbmd0aHMgb2YgdGhlIHNoaXBzIGFscmVhZHkgc3Vuaywgc28gdGhlIEhVRCBzdXJ2aXZlcyBhIHBhZ2UgcmVsb2FkCndpdGhvdXQgbGVha2luZyB3aGVyZSB0aGUgc3Vydml2aW5nIHNoaXBzIGFyZS4AAAAACnN1bmtfc2l6ZXMAAAAAA+oAAAAE",
        "AAAAAQAAABhSZXN1bHQgb2YgYSBzaW5nbGUgc2hvdC4AAAAAAAAAClNob3RSZXN1bHQAAAAAAAgAAAAAAAAABGNlbGwAAAAEAAAAAAAAAAdvdXRjb21lAAAAAAQAAAAAAAAACnNoaXBzX2xlZnQAAAAAAAQAAAAAAAAACnNob3RzX2xlZnQAAAAAAAQAAAAAAAAACnNob3RzX3VzZWQAAAAAAAQAAAAAAAAABnN0YXR1cwAAAAAABAAAADhNYXNrIG9mIHRoZSBzaGlwIHN1bmsgYnkgdGhpcyBzaG90LCAwIHdoZW4gbm90aGluZyBzYW5rLgAAAAlzdW5rX3NoaXAAAAAAAAAKAAAAOkxlbmd0aCBvZiB0aGUgc2hpcCBzdW5rIGJ5IHRoaXMgc2hvdCwgMCB3aGVuIG5vdGhpbmcgc2Fuay4AAAAAAAlzdW5rX3NpemUAAAAAAAAE",
        "AAAAAQAAADBQZXItcGxheWVyIGhpc3Rvcnkga2VwdCBpbiBgcGVyc2lzdGVudGAgc3RvcmFnZS4AAAAAAAAAC1BsYXllclN0YXRzAAAAAAYAAAA2RmV3ZXN0IHNob3RzIHVzZWQgdG8gd2luLCAwIHdoZW4gdGhlIHBsYXllciBuZXZlciB3b24uAAAAAAAKYmVzdF9zaG90cwAAAAAABAAAAAAAAAAFZ2FtZXMAAAAAAAAEAAAAAAAAAAtsYXN0X3BsYXllZAAAAAAGAAAAAAAAAAZsb3NzZXMAAAAAAAQAAAAAAAAAC3RvdGFsX3Nob3RzAAAAAAQAAAAAAAAABHdpbnMAAAAE",
        "AAAAAQAAADJPbmUgcm93IG9mIHRoZSB0b3AtMTAgYm9hcmQuIE9ubHkgd2lucyBhcmUgcmFua2VkLgAAAAAAAAAAABBMZWFkZXJib2FyZEVudHJ5AAAAAwAAAAAAAAAJcGxheWVkX2F0AAAAAAAABgAAAAAAAAAGcGxheWVyAAAAAAATAAAAAAAAAAVzaG90cwAAAAAAAAQ=",
        "AAAABAAAAH1FdmVyeSBydWxlIHZpb2xhdGlvbiBpcyBhIHR5cGVkIGVycm9yLCBzbyBhIHdhbGxldCBjYW4gZXhwbGFpbiB0aGUgcmVqZWN0aW9uCmluc3RlYWQgb2Ygc2hvd2luZyBhbiBvcGFxdWUgZmFpbGVkIHRyYW5zYWN0aW9uLgAAAAAAAAAAAAAJR2FtZUVycm9yAAAAAAAABAAAAGpUaGVyZSBpcyBubyBsaXZlIHNlc3Npb24gZm9yIHRoaXMgYWRkcmVzcyAobmV2ZXIgc3RhcnRlZCwgb3IgdGhlCnRlbXBvcmFyeSBzdG9yYWdlIGVudHJ5IGFscmVhZHkgZXhwaXJlZCkuAAAAAAAMTm9BY3RpdmVHYW1lAAAAAQAAACRUaGUgY2VsbCBpcyBvdXRzaWRlIHRoZSAxMHgxMCBib2FyZC4AAAALT3V0T2ZCb3VuZHMAAAAAAgAAADNUaGF0IGNlbGwgd2FzIGFscmVhZHkgZmlyZWQgYXQgZHVyaW5nIHRoaXMgc2Vzc2lvbi4AAAAADFJlcGVhdGVkU2hvdAAAAAMAAABFVGhlIHNlc3Npb24gYWxyZWFkeSBlbmRlZCAod29uIG9yIGxvc3QpIGFuZCBjYW5ub3QgYWNjZXB0IG1vcmUgc2hvdHMuAAAAAAAADEdhbWVGaW5pc2hlZAAAAAQ=",
        "AAAABQAAABZPbmUgc2hvdCB3YXMgcmVzb2x2ZWQuAAAAAAAAAAAACVNob3RGaXJlZAAAAAAAAAEAAAAKc2hvdF9maXJlZAAAAAAABQAAAAAAAAAGcGxheWVyAAAAAAATAAAAAQAAAAAAAAAEY2VsbAAAAAQAAAAAAAAAAAAAAAdvdXRjb21lAAAAAAQAAAAAAAAAAAAAAApzaG90c191c2VkAAAAAAAEAAAAAAAAAAAAAAAGc3RhdHVzAAAAAAAEAAAAAAAAAAI=",
        "AAAABQAAADZBIG5ldyBzZXNzaW9uIHdhcyBzdGFydGVkIChvciByZXN0YXJ0ZWQpIGZvciBgcGxheWVyYC4AAAAAAAAAAAALR2FtZVN0YXJ0ZWQAAAAAAQAAAAxnYW1lX3N0YXJ0ZWQAAAAEAAAAAAAAAAZwbGF5ZXIAAAAAABMAAAABAAAAAAAAAAdnYW1lX2lkAAAAAAQAAAAAAAAAAAAAAAltYXhfc2hvdHMAAAAAAAAEAAAAAAAAAAAAAAAKZXhwaXJlc19hdAAAAAAABAAAAAAAAAAC",
        "AAAABQAAACZUaGUgc2Vzc2lvbiByZWFjaGVkIGEgdGVybWluYWwgc3RhdHVzLgAAAAAAAAAAAAxHYW1lRmluaXNoZWQAAAABAAAADWdhbWVfZmluaXNoZWQAAAAAAAAEAAAAAAAAAAZwbGF5ZXIAAAAAABMAAAABAAAAAAAAAAdnYW1lX2lkAAAAAAQAAAAAAAAAAAAAAAZzdGF0dXMAAAAAAAQAAAAAAAAAAAAAAApzaG90c191c2VkAAAAAAAEAAAAAAAAAAI=" ]),
      options
    )
  }
  public readonly fromJSON = {
    fire: this.txFromJSON<Result<ShotResult>>,
        get_game: this.txFromJSON<Option<GameView>>,
        new_game: this.txFromJSON<Result<GameView>>,
        get_stats: this.txFromJSON<PlayerStats>,
        get_config: this.txFromJSON<Config>,
        get_leaderboard: this.txFromJSON<Array<LeaderboardEntry>>
  }
}