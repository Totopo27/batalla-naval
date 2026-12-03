import { LEDGER_SECONDS } from "./config";

const MINUTE = 60;
const HOUR = 60 * MINUTE;
const DAY = 24 * HOUR;

export function formatCount(value: number): string {
  return value.toLocaleString("es");
}

/** `7 días`, `3 h`, `12 min`. Used for the session TTL readout. */
export function formatSeconds(totalSeconds: number): string {
  if (!Number.isFinite(totalSeconds) || totalSeconds <= 0) return "agotado";
  if (totalSeconds >= DAY) {
    const days = Math.floor(totalSeconds / DAY);
    return days === 1 ? "1 día" : `${days} días`;
  }
  if (totalSeconds >= HOUR) return `${Math.floor(totalSeconds / HOUR)} h`;
  if (totalSeconds >= MINUTE) return `${Math.floor(totalSeconds / MINUTE)} min`;
  return `${Math.floor(totalSeconds)} s`;
}

/** Converts a ledger window into a human duration. */
export function formatLedgerWindow(ledgers: number): string {
  return formatSeconds(ledgers * LEDGER_SECONDS);
}

/** `GB65…4GXX`, short enough for a button and still unambiguous. */
export function shortAddress(address: string): string {
  if (address.length <= 12) return address;
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

/** Contract timestamps are Unix seconds taken from the ledger close time. */export function formatDateTime(unixSeconds: number): string {
  if (!unixSeconds) return "—";
  return new Date(unixSeconds * 1000).toLocaleString("es", {
    day: "2-digit",
    month: "short",
    hour: "2-digit",
    minute: "2-digit",
  });
}

export function formatDate(unixSeconds: number): string {
  if (!unixSeconds) return "—";
  return new Date(unixSeconds * 1000).toLocaleDateString("es", {
    day: "2-digit",
    month: "short",
  });
}
