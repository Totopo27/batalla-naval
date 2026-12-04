import { Account, Keypair, Operation, TransactionBuilder } from "@stellar/stellar-sdk";
import { describe, expect, it, vi } from "vitest";

import {
  connectWebWallet,
  disconnectWebWallet,
  restoreWebWallet,
  shortAddress,
  validateSignedTransaction,
  type WalletKitAdapter,
} from "./wallet";

const ADDRESS = Keypair.random().publicKey();
const OTHER_ADDRESS = Keypair.random().publicKey();
const TESTNET_PASSPHRASE = "Test SDF Network ; September 2015";
const MAINNET_PASSPHRASE = "Public Global Stellar Network ; September 2015";

function buildXdr(source = ADDRESS, sequence = "0"): string {
  return new TransactionBuilder(new Account(source, sequence), {
    fee: "100",
    networkPassphrase: TESTNET_PASSPHRASE,
  })
    .addOperation(Operation.manageData({ name: "batalla", value: "shot" }))
    .setTimeout(0)
    .build()
    .toXDR();
}

function mockAdapter(overrides: Partial<WalletKitAdapter> = {}): WalletKitAdapter {
  return {
    authModal: vi.fn(async () => ({
      address: ADDRESS,
      walletId: "varial",
      walletName: "Varial",
    })),
    setWallet: vi.fn(),
    getAddress: vi.fn(async () => ({ address: ADDRESS })),
    getNetwork: vi.fn(async () => ({
      network: "TESTNET",
      networkPassphrase: TESTNET_PASSPHRASE,
    })),
    signTransaction: vi.fn(async (xdr) => ({
      signedTxXdr: xdr,
      signerAddress: ADDRESS,
    })),
    disconnect: vi.fn(async () => undefined),
    ...overrides,
  };
}

describe("web multi-wallet adapter", () => {
  it("shortens a Stellar address while keeping short inputs intact", () => {
    expect(shortAddress("GB65EQY4QP2NCINYFMWGLHRIEOYJGUNXW7TSSSHM55IUJFR2JDLN4GXX")).toBe(
      "GB65E…4GXX",
    );
    expect(shortAddress("SHORT")).toBe("SHORT");
  });

  it("connects a web wallet, validates Testnet and binds signing to the captured account", async () => {
    const adapter = mockAdapter({
      authModal: vi.fn(async () => ({
        address: ADDRESS,
        walletId: "albedo",
        walletName: "Albedo",
      })),
      getNetwork: vi.fn(async () => {
        throw { code: -3, message: 'Albedo does not support the "getNetwork" function' };
      }),
    });

    const session = await connectWebWallet(adapter);
    expect(session).toMatchObject({
      walletId: "albedo",
      walletName: "Albedo",
      address: ADDRESS,
    });

    const xdr = buildXdr();
    await expect(session.signTransactionXdr(xdr)).resolves.toBe(xdr);
    expect(adapter.signTransaction).toHaveBeenCalledWith(xdr, {
      address: ADDRESS,
      networkPassphrase: TESTNET_PASSPHRASE,
    });
  });

  it("rejects non-Testnet wallets during connect and pre-sign checks", async () => {
    const mainnetAdapter = mockAdapter({
      getNetwork: vi.fn(async () => ({
        network: "PUBLIC",
        networkPassphrase: MAINNET_PASSPHRASE,
      })),
    });

    await expect(connectWebWallet(mainnetAdapter)).rejects.toThrow(/otra red/i);

    const switchAdapter = mockAdapter();
    const session = await connectWebWallet(switchAdapter);
    vi.mocked(switchAdapter.getNetwork).mockResolvedValueOnce({
      network: "PUBLIC",
      networkPassphrase: MAINNET_PASSPHRASE,
    });
    await expect(session.signTransactionXdr(buildXdr())).rejects.toThrow(/otra red/i);
  });

  it("rejects silent account switches and tampered XDR responses", async () => {
    const adapter = mockAdapter();
    const session = await connectWebWallet(adapter);

    vi.mocked(adapter.getAddress).mockResolvedValueOnce({ address: OTHER_ADDRESS });
    await expect(session.signTransactionXdr(buildXdr())).rejects.toThrow(/cuenta activa cambió/i);
    expect(adapter.signTransaction).not.toHaveBeenCalled();

    const requested = buildXdr(ADDRESS, "0");
    const tampered = buildXdr(ADDRESS, "1");
    expect(() => validateSignedTransaction(requested, tampered)).toThrow(/cambió la transacción/i);
    vi.mocked(adapter.signTransaction).mockResolvedValueOnce({
      signedTxXdr: tampered,
      signerAddress: ADDRESS,
    });
    await expect(session.signTransactionXdr(requested)).rejects.toThrow(/cambió la transacción/i);
  });

  it("silently restores a matching remembered wallet without opening authModal", async () => {
    const adapter = mockAdapter();
    const restored = await restoreWebWallet(
      { walletId: "varial", walletName: "Varial", address: ADDRESS },
      adapter,
    );

    expect(adapter.authModal).not.toHaveBeenCalled();
    expect(adapter.setWallet).toHaveBeenCalledWith("varial");
    expect(adapter.getAddress).toHaveBeenCalledWith({ skipRequestAccess: true });
    expect(restored?.address).toBe(ADDRESS);

    vi.mocked(adapter.getAddress).mockResolvedValueOnce({ address: OTHER_ADDRESS });
    await expect(
      restoreWebWallet({ walletId: "varial", walletName: "Varial", address: ADDRESS }, adapter),
    ).resolves.toBeNull();
  });

  it("delegates explicit disconnect to the kit adapter", async () => {
    const adapter = mockAdapter();
    await disconnectWebWallet(adapter);
    expect(adapter.disconnect).toHaveBeenCalledTimes(1);
  });
});
