import { rpc } from "@stellar/stellar-sdk";
import type { AssembledTransaction } from "@stellar/stellar-sdk/contract";
import { Client } from "batalla-naval-client";
import type { Config, GameView, LeaderboardEntry, PlayerStats } from "batalla-naval-client";

import { CONTRACT_ID, NETWORK_PASSPHRASE, RPC_URL } from "./config";
import { signTransactionXdr } from "./wallet";

export type TxPhase = "signing" | "pending" | "confirmed";

export type TxHooks = { onPhase?: (phase: TxPhase) => void };

/** The contract answered with one of its typed `GameError` variants. */
export class ContractRejection extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ContractRejection";
  }
}

type RustResult<T> = {
  isErr(): boolean;
  unwrap(): T;
  unwrapErr(): { message: string };
};

let cachedRead: Client | null = null;
let cachedServer: rpc.Server | null = null;

/** Reads never need a wallet: the SDK simulates them from a throwaway account. */
function readClient(): Client {
  cachedRead ??= new Client({
    contractId: CONTRACT_ID,
    networkPassphrase: NETWORK_PASSPHRASE,
    rpcUrl: RPC_URL,
  });
  return cachedRead;
}

function server(): rpc.Server {
  cachedServer ??= new rpc.Server(RPC_URL);
  return cachedServer;
}

/** Writes are signed by the player's Freighter installation. */
function writeClient(address: string): Client {
  return new Client({
    contractId: CONTRACT_ID,
    networkPassphrase: NETWORK_PASSPHRASE,
    rpcUrl: RPC_URL,
    publicKey: address,
    signTransaction: {
      address,
      signTransaction: async (xdr: string) => {
        const signedTxXdr = await signTransactionXdr(xdr, address);
        return { signedTxXdr, signerAddress: address };
      },
    },
  });
}

function unwrapResult<T>(result: RustResult<T>): T {
  if (result.isErr()) {
    throw new ContractRejection(result.unwrapErr().message);
  }
  return result.unwrap();
}

async function submit(tx: AssembledTransaction<unknown>, hooks: TxHooks): Promise<void> {
  hooks.onPhase?.("signing");
  await tx.signAndSend({
    watcher: {
      onSubmitted: () => hooks.onPhase?.("pending"),
    },
  });
  hooks.onPhase?.("confirmed");
}

export async function readConfig(): Promise<Config> {
  const tx = await readClient().get_config();
  return tx.result;
}

export async function readGame(address: string): Promise<GameView | null> {
  const tx = await readClient().get_game({ player: address });
  return tx.result ?? null;
}

export async function readStats(address: string): Promise<PlayerStats> {
  const tx = await readClient().get_stats({ player: address });
  return tx.result;
}

export async function readLeaderboard(): Promise<LeaderboardEntry[]> {
  const tx = await readClient().get_leaderboard();
  return tx.result;
}

export async function latestLedger(): Promise<number> {
  const { sequence } = await server().getLatestLedger();
  return sequence;
}

/** Starts (or restarts) the session; the caller re-reads the view afterwards. */
export async function startGame(address: string, hooks: TxHooks = {}): Promise<void> {
  const tx = await writeClient(address).new_game({ player: address });
  unwrapResult(tx.result);
  await submit(tx, hooks);
}

/** Fires one torpedo. Rule violations surface as `ContractRejection`. */
export async function fireAt(
  address: string,
  cell: number,
  hooks: TxHooks = {},
): Promise<void> {
  const tx = await writeClient(address).fire({ player: address, cell });
  unwrapResult(tx.result);
  await submit(tx, hooks);
}
