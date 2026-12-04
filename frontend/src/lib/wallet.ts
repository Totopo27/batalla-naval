import { StrKey, TransactionBuilder } from "@stellar/stellar-sdk";

import { NETWORK_PASSPHRASE } from "./config";

/**
 * A write capability captured at connection time. Contract calls receive this
 * object rather than querying mutable global wallet state later.
 */
export interface WalletSession {
  walletId: string;
  walletName: string;
  address: string;
  signTransactionXdr(xdr: string): Promise<string>;
}

export type RememberedWallet = {
  walletId: string;
  walletName: string;
  address: string;
};

export interface WalletKitAdapter {
  authModal(): Promise<{ address: string; walletId: string; walletName: string }>;
  setWallet(walletId: string): void | Promise<void>;
  getAddress(options?: { skipRequestAccess?: boolean }): Promise<{ address: string }>;
  getNetwork(): Promise<{ network: string; networkPassphrase: string }>;
  signTransaction(
    xdr: string,
    options: { address: string; networkPassphrase: string },
  ): Promise<{ signedTxXdr: string; signerAddress?: string }>;
  disconnect(): Promise<void>;
}

/**
 * Any failure raised by the web wallet layer. `errors.ts` turns it into
 * Spanish copy the player can act on.
 */
export class WalletError extends Error {
  readonly code: number | undefined;

  constructor(message: string, code?: number) {
    super(message);
    this.name = "WalletError";
    this.code = code;
  }
}

type LoadedKit = typeof import("@creit.tech/stellar-wallets-kit");

let kitPromise: Promise<LoadedKit> | null = null;

/**
 * Loads and initializes Stellar Wallets Kit lazily in the browser so Node SSR
 * tests never evaluate browser-only / UMD wallet bundles at module import time.
 */
async function loadKit(): Promise<LoadedKit> {
  if (!kitPromise) {
    kitPromise = (async () => {
      const [kit, utils] = await Promise.all([
        import("@creit.tech/stellar-wallets-kit"),
        import("@creit.tech/stellar-wallets-kit/modules/utils"),
      ]);
      const network =
        (NETWORK_PASSPHRASE as string) === kit.Networks.PUBLIC
          ? kit.Networks.PUBLIC
          : kit.Networks.TESTNET;
      kit.StellarWalletsKit.init({
        modules: utils.defaultModules(),
        network,
        theme: kit.SwkAppLightTheme,
      });
      return kit;
    })().catch((error) => {
      kitPromise = null;
      throw error;
    });
  }
  return kitPromise;
}

function defaultAdapter(): WalletKitAdapter {
  return {
    authModal: async () => {
      const { StellarWalletsKit } = await loadKit();
      const { address } = await StellarWalletsKit.authModal();
      const selected = StellarWalletsKit.selectedModule;
      return {
        address,
        walletId: selected.productId,
        walletName: selected.productName,
      };
    },
    setWallet: async (walletId) => {
      const { StellarWalletsKit } = await loadKit();
      StellarWalletsKit.setWallet(walletId);
    },
    getAddress: async (options) => {
      const { StellarWalletsKit } = await loadKit();
      return StellarWalletsKit.selectedModule.getAddress(options);
    },
    getNetwork: async () => {
      const { StellarWalletsKit } = await loadKit();
      return StellarWalletsKit.getNetwork();
    },
    signTransaction: async (xdr, options) => {
      const { StellarWalletsKit } = await loadKit();
      return StellarWalletsKit.signTransaction(xdr, options);
    },
    disconnect: async () => {
      const { StellarWalletsKit } = await loadKit();
      return StellarWalletsKit.disconnect();
    },
  };
}

export function assertPublicKey(address: string): string {
  if (!StrKey.isValidEd25519PublicKey(address)) {
    throw new WalletError("La wallet no devolvió una cuenta pública válida.");
  }
  return address;
}

function sameBytes(left: Uint8Array, right: Uint8Array): boolean {
  return left.length === right.length && left.every((value, index) => value === right[index]);
}

/**
 * Signatures may change the envelope, but the transaction hash (and therefore
 * the requested operation body) must remain identical.
 */
export function validateSignedTransaction(requestedXdr: string, signedXdr: string): void {
  let requestedHash: Uint8Array;
  let signedHash: Uint8Array;
  try {
    requestedHash = TransactionBuilder.fromXDR(requestedXdr, NETWORK_PASSPHRASE).hash();
    signedHash = TransactionBuilder.fromXDR(signedXdr, NETWORK_PASSPHRASE).hash();
  } catch {
    throw new WalletError("La wallet devolvió una transacción firmada inválida.");
  }
  if (!sameBytes(requestedHash, signedHash)) {
    throw new WalletError("La wallet cambió la transacción solicitada; no se enviará.");
  }
}

function isUnsupportedNetworkQuery(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const value = error as { code?: unknown; message?: unknown };
  if (value.code === -3) return true;
  return typeof value.message === "string" && /does not support.*getNetwork/i.test(value.message);
}

async function assertTestnet(adapter: WalletKitAdapter): Promise<void> {
  try {
    const network = await adapter.getNetwork();
    if (network.networkPassphrase && network.networkPassphrase !== NETWORK_PASSPHRASE) {
      throw new WalletError(
        "La wallet está en otra red. Selecciona Stellar Testnet y vuelve a intentar.",
      );
    }
  } catch (error) {
    if (error instanceof WalletError) throw error;
    if (isUnsupportedNetworkQuery(error)) return;
    throw error;
  }
}

function supportsSilentAddressCheck(walletId: string): boolean {
  return walletId === "varial" || walletId === "freighter";
}

function createSession(
  adapter: WalletKitAdapter,
  walletId: string,
  walletName: string,
  address: string,
): WalletSession {
  return {
    walletId,
    walletName,
    address,
    signTransactionXdr: async (xdr) => {
      if (supportsSilentAddressCheck(walletId)) {
        const live = await adapter.getAddress({ skipRequestAccess: true });
        if (!live.address || live.address !== address) {
          throw new WalletError(
            "La cuenta activa cambió. Desconecta y vuelve a elegir la cuenta que quieres usar.",
          );
        }
      }
      await assertTestnet(adapter);
      const result = await adapter.signTransaction(xdr, {
        address,
        networkPassphrase: NETWORK_PASSPHRASE,
      });
      if (result.signerAddress && result.signerAddress !== address) {
        throw new WalletError(
          "La wallet firmó con otra cuenta. Desconecta y vuelve a elegir tu cuenta.",
        );
      }
      if (!result.signedTxXdr) {
        throw new WalletError("La wallet no devolvió la transacción firmada.");
      }
      validateSignedTransaction(xdr, result.signedTxXdr);
      return result.signedTxXdr;
    },
  };
}

/**
 * Opens the web multi-wallet picker (`StellarWalletsKit.authModal`) and returns
 * a bound session verified for Stellar Testnet.
 */
export async function connectWebWallet(
  adapter: WalletKitAdapter = defaultAdapter(),
): Promise<WalletSession> {
  const selection = await adapter.authModal();
  const address = assertPublicKey(selection.address);
  await assertTestnet(adapter);
  const walletName = selection.walletName?.trim() || selection.walletId;
  return createSession(adapter, selection.walletId, walletName, address);
}

/**
 * Restores a previously connected web wallet without triggering an interactive
 * popup on page load.
 */
export async function restoreWebWallet(
  remembered: RememberedWallet,
  adapter: WalletKitAdapter = defaultAdapter(),
): Promise<WalletSession | null> {
  try {
    const address = assertPublicKey(remembered.address);
    await adapter.setWallet(remembered.walletId);
    if (supportsSilentAddressCheck(remembered.walletId)) {
      const live = await adapter.getAddress({ skipRequestAccess: true });
      if (!live.address || live.address !== address) return null;
    }
    await assertTestnet(adapter);
    const walletName = remembered.walletName?.trim() || remembered.walletId;
    return createSession(adapter, remembered.walletId, walletName, address);
  } catch {
    return null;
  }
}

export async function disconnectWebWallet(
  adapter: WalletKitAdapter = defaultAdapter(),
): Promise<void> {
  try {
    await adapter.disconnect();
  } catch {
    /* Disconnecting an already inactive module leaves local state clean. */
  }
}

/** `GB65…N4GXX` — enough to recognise a wallet without wrapping the header. */
export function shortAddress(address: string): string {
  if (address.length <= 12) return address;
  return `${address.slice(0, 5)}…${address.slice(-4)}`;
}
