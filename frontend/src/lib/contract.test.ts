import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  version: 2,
  gameView: {
    player: "GB65EQY4QP2NCINYFMWGLHRIEOYJGUNXW7TSSSHM55IUJFR2JDLN4GXX",
    game_id: 1,
    board_size: 10,
    shots: 0n,
    hits: 0n,
    ships_left: 5,
    fleet_cells: 17,
    shots_used: 0,
    max_shots: 60,
    status: 0,
    started_at: 1_700_000_000n,
    finished_at: 0n,
    sunk_sizes: [] as number[],
    sunk_ships: [] as bigint[],
    expires_at: 120_960,
    current_ledger: 1,
    reveal: [] as bigint[],
  } as Record<string, unknown> | null,
  shotResult: {
    cell: 7,
    outcome: 2,
    sunk_size: 2,
    sunk_ship: 3n << 6n,
    shots_used: 1,
    shots_left: 59,
    ships_left: 4,
    status: 0,
  } as Record<string, unknown>,
  options: null as null | {
    signTransaction?: {
      signTransaction: (xdr: string) => Promise<{ signedTxXdr: string; signerAddress: string }>;
    };
  },
}));

vi.mock("batalla-naval-client", () => ({
  Client: class {
    constructor(options: typeof state.options) {
      state.options = options;
    }

    async get_config() {
      return {
        result: {
          max_shots: 60,
          fleet_sizes: [5, 4, 3, 3, 2],
          fleet_cells: 17,
          session_ttl_ledgers: 120_960,
          version: state.version,
        },
      };
    }

    async get_game() {
      return { result: state.gameView };
    }

    async new_game() {
      return transaction(state.gameView);
    }

    async fire() {
      return transaction(state.shotResult);
    }
  },
  networks: {
    testnet: {
      contractId: "CAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAAD2KM",
      networkPassphrase: "Test SDF Network ; September 2015",
    },
  },
}));

function transaction<T>(value: T) {
  const wrapped = {
    isErr: () => false,
    unwrap: () => value,
    unwrapErr: () => ({ message: "" }),
  };
  return {
    result: wrapped,
    signAndSend: async ({ watcher }: { watcher: { onSubmitted: () => void } }) => {
      if (!state.options?.signTransaction) throw new Error("Missing signer");
      await state.options.signTransaction.signTransaction("prepared-xdr");
      watcher.onSubmitted();
      return { result: wrapped };
    },
  };
}

import {
  IncompatibleContractError,
  clearContractCache,
  fireAt,
  readGame,
  startGame,
} from "./contract";
import type { WalletSession } from "./wallet";

const session: WalletSession = {
  walletId: "varial",
  walletName: "Varial",
  address: "GB65EQY4QP2NCINYFMWGLHRIEOYJGUNXW7TSSSHM55IUJFR2JDLN4GXX",
  signTransactionXdr: vi.fn(async () => "signed-xdr"),
};

describe("contract transport", () => {
  beforeEach(() => {
    clearContractCache();
    vi.clearAllMocks();
    state.version = 2;
    state.gameView = {
      player: session.address,
      game_id: 1,
      board_size: 10,
      shots: 0n,
      hits: 0n,
      ships_left: 5,
      fleet_cells: 17,
      shots_used: 0,
      max_shots: 60,
      status: 0,
      started_at: 1_700_000_000n,
      finished_at: 0n,
      sunk_sizes: [],
      sunk_ships: [],
      expires_at: 120_960,
      current_ledger: 1,
      reveal: [],
    };
    state.shotResult = {
      cell: 7,
      outcome: 2,
      sunk_size: 2,
      sunk_ship: 3n << 6n,
      shots_used: 1,
      shots_left: 59,
      ships_left: 4,
      status: 0,
    };
  });

  it("uses the signer captured by the selected wallet session and returns confirmed GameView", async () => {
    const view = await startGame(session);

    expect(session.signTransactionXdr).toHaveBeenCalledWith("prepared-xdr");
    expect(view.game_id).toBe(1);
    expect(view.sunk_ships).toEqual([]);
  });

  it("preserves signing, submission, confirmation feedback and returns confirmed ShotResult", async () => {
    const phases: string[] = [];
    const shot = await fireAt(session, 7, { onPhase: (phase) => phases.push(phase) });

    expect(phases).toEqual(["signing", "pending", "confirmed"]);
    expect(shot.cell).toBe(7);
    expect(shot.sunk_ship).toBe(3n << 6n);
  });

  it("rejects an outdated v1 contract before requesting any signature", async () => {
    state.version = 1;

    await expect(startGame(session)).rejects.toBeInstanceOf(IncompatibleContractError);
    await expect(fireAt(session, 7)).rejects.toBeInstanceOf(IncompatibleContractError);
    expect(session.signTransactionXdr).not.toHaveBeenCalled();
  });

  it("rejects legacy GameView payloads missing completed-hull masks", async () => {
    state.gameView = { game_id: 1, shots: 0n, hits: 0n, status: 0, reveal: [] };

    await expect(readGame(session.address)).rejects.toBeInstanceOf(IncompatibleContractError);
  });
});
