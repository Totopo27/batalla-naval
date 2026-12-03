import {
  getAddress,
  getNetwork,
  isAllowed,
  isConnected,
  requestAccess,
  signTransaction,
} from "@stellar/freighter-api";

import { NETWORK_PASSPHRASE } from "./config";

type FreighterError = { code: number; message: string; ext?: string[] };

/**
 * Any failure raised by the browser extension. `errors.ts` turns it into
 * Spanish copy the player can act on.
 */
export class WalletError extends Error {
  readonly code: number | undefined;
  readonly ext: string[] | undefined;

  constructor(message: string, code?: number, ext?: string[]) {
    super(message);
    this.name = "WalletError";
    this.code = code;
    this.ext = ext;
  }
}

function assertOk(result: { error?: FreighterError }): void {
  const error = result.error;
  if (error) {
    throw new WalletError(error.message, error.code, error.ext);
  }
}

/** The extension is present and its content script answered. */
export async function isFreighterInstalled(): Promise<boolean> {
  try {
    const result = await isConnected();
    return result.isConnected === true;
  } catch {
    return false;
  }
}

/**
 * Asks the extension for the address. This is the call that opens the popup,
 * so it only runs after an explicit click.
 */
export async function connectWallet(): Promise<string> {
  const result = await requestAccess();
  assertOk(result);
  if (!result.address) {
    throw new WalletError("Freighter no devolvió ninguna dirección.");
  }
  return result.address;
}

/**
 * Silent restore for a returning player: reads the address only when this site
 * is already on the extension's allow-list, so no popup opens on page load.
 */
export async function restoreWallet(): Promise<string | null> {
  try {
    const allowed = await isAllowed();
    if (allowed.error || !allowed.isAllowed) return null;
    const result = await getAddress();
    if (result.error || !result.address) return null;
    return result.address;
  } catch {
    return null;
  }
}

export async function walletNetwork(): Promise<{ network: string; networkPassphrase: string }> {
  const result = await getNetwork();
  assertOk(result);
  return { network: result.network, networkPassphrase: result.networkPassphrase };
}

/** Signs a prepared Soroban transaction and returns the signed XDR envelope. */
export async function signTransactionXdr(xdr: string, address: string): Promise<string> {
  const result = await signTransaction(xdr, {
    networkPassphrase: NETWORK_PASSPHRASE,
    address,
  });
  assertOk(result);
  if (!result.signedTxXdr) {
    throw new WalletError("Freighter no devolvió la transacción firmada.");
  }
  return result.signedTxXdr;
}

/** `GB65…N4GXX` — enough to recognise a wallet without wrapping the header. */
export function shortAddress(address: string): string {
  if (address.length <= 12) return address;
  return `${address.slice(0, 5)}…${address.slice(-4)}`;
}
