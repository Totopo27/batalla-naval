import { networks } from "batalla-naval-client";

/**
 * Network wiring. The contract id comes from the generated bindings, so a
 * redeploy only needs `scripts/deploy-testnet.ps1` plus `npm run client:build`.
 */
export const CONTRACT_ID = networks.testnet.contractId;
export const NETWORK_PASSPHRASE = networks.testnet.networkPassphrase;
export const NETWORK_LABEL = "Testnet";

export const RPC_URL = "https://soroban-testnet.stellar.org";

/** Testnet closes a ledger every five seconds, near enough for TTL readouts. */
export const LEDGER_SECONDS = 5;

export const EXPLORER_CONTRACT_URL = `https://stellar.expert/explorer/testnet/contract/${CONTRACT_ID}`;

export function explorerAccountUrl(address: string): string {
  return `https://stellar.expert/explorer/testnet/account/${address}`;
}

export function explorerTxUrl(hash: string): string {
  return `https://stellar.expert/explorer/testnet/tx/${hash}`;
}

export const FREIGHTER_URL = "https://www.freighter.app/";

export function friendbotUrl(address: string): string {
  return `https://friendbot.stellar.org/?addr=${encodeURIComponent(address)}`;
}
