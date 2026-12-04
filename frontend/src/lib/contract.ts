import { rpc } from "@stellar/stellar-sdk";
import { Client } from "batalla-naval-client";
import type { Config, GameView, LeaderboardEntry, PlayerStats, ShotResult } from "batalla-naval-client";

import { CONTRACT_ID, NETWORK_PASSPHRASE, RPC_URL } from "./config";
import type { WalletSession } from "./wallet";

export const REQUIRED_CONTRACT_VERSION = 2;

export type TxPhase = "signing" | "pending" | "confirmed";

export type TxHooks = { onPhase?: (phase: TxPhase) => void };

/** The contract answered with one of its typed `GameError` variants. */
export class ContractRejection extends Error {
  constructor(message: string) {
    super(message);
    this.name = "ContractRejection";
  }
}

/** The configured contract instance does not match the v2 bindings API. */
export class IncompatibleContractError extends Error {
  readonly detectedVersion: number | null;

  constructor(message: string, detectedVersion: number | null) {
    super(message);
    this.name = "IncompatibleContractError";
    this.detectedVersion = detectedVersion;
  }
}

type RustResult<T> = {
  isErr(): boolean;
  unwrap(): T;
  unwrapErr(): { message: string };
};

type ExecutableTransaction<T> = {
  result: RustResult<T>;
  signAndSend(options?: {
    watcher?: { onSubmitted?: () => void };
  }): Promise<{ result: RustResult<T> }>;
};

let cachedRead: Client | null = null;
let cachedServer: rpc.Server | null = null;
let compatibleConfig: Config | null = null;

export function clearContractCache(): void {
  cachedRead = null;
  cachedServer = null;
  compatibleConfig = null;
}

export function isCompatibleGameView(value: unknown): value is GameView {
  return (
    value !== null &&
    typeof value === "object" &&
    Array.isArray((value as GameView).sunk_ships)
  );
}

export function isCompatibleShotResult(value: unknown): value is ShotResult {
  return (
    value !== null &&
    typeof value === "object" &&
    typeof (value as ShotResult).sunk_ship === "bigint"
  );
}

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

/** Writes stay bound to the provider and address captured by the session. */
function writeClient(session: WalletSession): Client {
  return new Client({
    contractId: CONTRACT_ID,
    networkPassphrase: NETWORK_PASSPHRASE,
    rpcUrl: RPC_URL,
    publicKey: session.address,
    signTransaction: {
      address: session.address,
      signTransaction: async (xdr: string) => {
        const signedTxXdr = await session.signTransactionXdr(xdr);
        return { signedTxXdr, signerAddress: session.address };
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

async function submit<T>(tx: ExecutableTransaction<T>, hooks: TxHooks): Promise<T> {
  hooks.onPhase?.("signing");
  const sent = await tx.signAndSend({
    watcher: {
      onSubmitted: () => hooks.onPhase?.("pending"),
    },
  });
  hooks.onPhase?.("confirmed");
  return unwrapResult(sent.result);
}

export async function readConfig(): Promise<Config> {
  const tx = await readClient().get_config();
  return tx.result;
}

/** Verifies the configured contract implements v2 before requesting any signature. */
export async function checkContractCompatibility(): Promise<Config> {
  if (compatibleConfig) return compatibleConfig;
  const config = await readConfig();
  const version = typeof config?.version === "number" ? config.version : Number(config?.version);
  if (!Number.isFinite(version) || version < REQUIRED_CONTRACT_VERSION) {
    throw new IncompatibleContractError(
      `El contrato desplegado reporta versión ${Number.isFinite(version) ? version : "desconocida"} y se requiere v${REQUIRED_CONTRACT_VERSION}.`,
      Number.isFinite(version) ? version : null,
    );
  }
  compatibleConfig = config;
  return config;
}

export async function readGame(address: string): Promise<GameView | null> {
  const tx = await readClient().get_game({ player: address });
  const result = tx.result ?? null;
  if (result !== null && !isCompatibleGameView(result)) {
    throw new IncompatibleContractError(
      "El contrato devolvió un GameView incompatible sin máscaras de cascos hundidos.",
      null,
    );
  }
  return result;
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

/** Starts (or restarts) the session and returns the confirmed `GameView`. */
export async function startGame(session: WalletSession, hooks: TxHooks = {}): Promise<GameView> {
  await checkContractCompatibility();
  const tx = await writeClient(session).new_game({ player: session.address });
  const simulated = unwrapResult(tx.result);
  if (!isCompatibleGameView(simulated)) {
    throw new IncompatibleContractError(
      "La simulación de new_game no devolvió la estructura v2 esperada.",
      null,
    );
  }
  const confirmed = await submit(tx, hooks);
  if (!isCompatibleGameView(confirmed)) {
    throw new IncompatibleContractError(
      "La respuesta confirmada de new_game no devolvió la estructura v2 esperada.",
      null,
    );
  }
  return confirmed;
}

/** Fires one torpedo and returns the confirmed `ShotResult`. */
export async function fireAt(
  session: WalletSession,
  cell: number,
  hooks: TxHooks = {},
): Promise<ShotResult> {
  await checkContractCompatibility();
  const tx = await writeClient(session).fire({ player: session.address, cell });
  const simulated = unwrapResult(tx.result);
  if (!isCompatibleShotResult(simulated)) {
    throw new IncompatibleContractError(
      "La simulación de fire no devolvió sunk_ship.",
      null,
    );
  }
  const confirmed = await submit(tx, hooks);
  if (!isCompatibleShotResult(confirmed)) {
    throw new IncompatibleContractError(
      "La respuesta confirmada de fire no devolvió sunk_ship.",
      null,
    );
  }
  return confirmed;
}
