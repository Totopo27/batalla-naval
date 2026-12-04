import type { GameView, ShotResult } from "batalla-naval-client";

/** Everything the board and the HUD need, without touching the network. */

export const BOARD_SIZE = 10;
export const CELL_COUNT = BOARD_SIZE * BOARD_SIZE;
export const COLUMN_LABELS = ["A", "B", "C", "D", "E", "F", "G", "H", "I", "J"] as const;

/** Mirrors `types.rs`; the contract exposes plain `u32` statuses. */
export const STATUS_PLAYING = 0;
export const STATUS_WON = 1;
export const STATUS_LOST = 2;

/** Mirrors `types.rs`; single-shot outcomes returned by `fire`. */
export const OUTCOME_MISS = 0;
export const OUTCOME_HIT = 1;
export const OUTCOME_SUNK = 2;
export const OUTCOME_WON = 3;
export const OUTCOME_LOST = 4;

export type BoardWreck = { cells: number[]; impact: number; animate?: boolean };

/** Hull lengths the contract places, longest first: carrier, battleship, two cruisers, patrol. */
export const FLEET_SIZES = [5, 4, 3, 3, 2] as const;
export const FLEET_CELLS = FLEET_SIZES.reduce((sum, size) => sum + size, 0);

export type CellMark = "empty" | "miss" | "hit" | "sunk" | "afloat";

export type BoardSquare = {
  /** 0..99, row-major: A1 is 0 and J10 is 99. */
  index: number;
  row: number;
  col: number;
  label: string;
  mark: CellMark;
};

/** The subset of `GameView` the board reads, so the builder stays testable. */
export type BoardInput = {
  shots: bigint;
  hits: bigint;
  status: number;
  reveal: readonly bigint[];
  /** Completed hull masks reported by the adapted contract. */
  sunk_ships?: readonly bigint[];
};

export function bitFor(cell: number): bigint {
  return 1n << BigInt(cell);
}

export function rowOf(cell: number): number {
  return Math.floor(cell / BOARD_SIZE);
}

export function colOf(cell: number): number {
  return cell % BOARD_SIZE;
}

export function cellLabel(cell: number): string {
  if (cell < 0 || cell >= CELL_COUNT) return "??";
  return `${COLUMN_LABELS[colOf(cell)]}${rowOf(cell) + 1}`;
}

export function isShipCell(mask: bigint, cell: number): boolean {
  return (mask & bitFor(cell)) !== 0n;
}

/** Number of cells set in a mask; the HUD uses it for the hit counter. */
export function countCells(mask: bigint): number {
  let total = 0;
  for (let cell = 0; cell < CELL_COUNT; cell += 1) {
    if ((mask & bitFor(cell)) !== 0n) total += 1;
  }
  return total;
}

/**
 * Pairs the sunk lengths reported by the contract with the fleet strip, so a
 * page reload keeps showing which ships went down. Ship order is preserved and
 * repeated lengths (3 and 3) are consumed one at a time.
 */
export function sunkFlags(
  sunkSizes: readonly number[],
  fleetSizes: readonly number[],
): boolean[] {
  const pending = new Map<number, number>();
  for (const size of sunkSizes) {
    pending.set(size, (pending.get(size) ?? 0) + 1);
  }

  return fleetSizes.map((size) => {
    const left = pending.get(size) ?? 0;
    if (left === 0) return false;
    pending.set(size, left - 1);
    return true;
  });
}

export function cellsOfMask(mask: bigint): number[] {
  const cells: number[] = [];
  for (let cell = 0; cell < CELL_COUNT; cell += 1) {
    if ((mask & bitFor(cell)) !== 0n) cells.push(cell);
  }
  return cells;
}

/**
 * Applies a confirmed `ShotResult` to the active `GameView` without waiting for
 * an extra `get_game` RPC poll.
 */
export function applyConfirmedShot(previous: GameView, result: ShotResult): GameView {
  const shotBit = bitFor(result.cell);
  const shots = previous.shots | shotBit;
  const isHit =
    result.outcome !== OUTCOME_MISS &&
    (result.outcome !== OUTCOME_LOST || result.sunk_ship !== 0n);
  const hits = isHit ? previous.hits | shotBit : previous.hits;
  const sunkShips = [...previous.sunk_ships];
  const sunkSizes = [...previous.sunk_sizes];
  if (result.sunk_ship !== 0n && !sunkShips.includes(result.sunk_ship)) {
    sunkShips.push(result.sunk_ship);
    sunkSizes.push(result.sunk_size);
  }
  return {
    ...previous,
    shots,
    hits,
    shots_used: result.shots_used,
    ships_left: result.ships_left,
    status: result.status,
    sunk_ships: sunkShips,
    sunk_sizes: sunkSizes,
  };
}

/**
 * Reconciles sunk-hull wrecks by cell-mask identity rather than fleet-list order
 * so reloading or sinking an earlier-index hull only animates the newly sunk ship.
 */
export function reconcileWrecks(
  previous: readonly BoardWreck[],
  sunkShips: readonly bigint[],
  confirmedSink?: { mask: bigint; impact: number } | null,
): BoardWreck[] {
  if (sunkShips.length === 0) return [];
  const byKey = new Map<string, BoardWreck>();
  for (const wreck of previous) {
    byKey.set(wreck.cells.join(","), wreck);
  }

  const wrecks: BoardWreck[] = [];
  for (const mask of sunkShips) {
    const cells = cellsOfMask(mask);
    if (cells.length === 0) continue;
    const key = cells.join(",");
    const existing = byKey.get(key);
    if (existing) {
      wrecks.push({ ...existing, animate: false });
    } else if (confirmedSink && confirmedSink.mask === mask) {
      const impact = cells.includes(confirmedSink.impact) ? confirmedSink.impact : cells[0]!;
      wrecks.push({ cells, impact, animate: true });
    } else {
      wrecks.push({ cells, impact: cells[0]!, animate: false });
    }
  }
  return wrecks;
}

/**
 * Turns the three bitmasks into a full 10x10 grid.
 *
 * While the session runs, only contract-reported completed hulls are painted.
 * Once the contract reveals the fleet, sunk and surviving hulls are painted.
 */
export function buildBoard({
  shots,
  hits,
  status,
  reveal,
  sunk_ships = [],
}: BoardInput): BoardSquare[] {
  const sunk = new Set<number>();
  const afloat = new Set<number>();

  if (status === STATUS_PLAYING || reveal.length === 0) {
    for (const mask of sunk_ships) {
      for (const cell of cellsOfMask(mask)) sunk.add(cell);
    }
  } else {
    for (const mask of reveal) {
      const cells = cellsOfMask(mask);
      if (cells.length === 0) continue;
      const destroyed = cells.every((cell) => (hits & bitFor(cell)) !== 0n);
      for (const cell of cells) (destroyed ? sunk : afloat).add(cell);
    }
  }

  const squares: BoardSquare[] = [];
  for (let index = 0; index < CELL_COUNT; index += 1) {
    const bit = bitFor(index);
    let mark: CellMark = "empty";
    if ((shots & bit) !== 0n) {
      mark = (hits & bit) !== 0n ? "hit" : "miss";
    }
    if (sunk.has(index)) {
      mark = "sunk";
    } else if (afloat.has(index) && mark === "empty") {
      mark = "afloat";
    }
    squares.push({
      index,
      row: rowOf(index),
      col: colOf(index),
      label: cellLabel(index),
      mark,
    });
  }
  return squares;
}

export function isShotAt(shots: bigint, cell: number): boolean {
  return (shots & bitFor(cell)) !== 0n;
}

export type RankTier = {
  /** Best shot count that still earns this rank. */
  max: number;
  name: string;
  blurb: string;
};

export const RANK_TIERS: readonly RankTier[] = [
  { max: 25, name: "Almirante", blurb: "25 disparos o menos" },
  { max: 35, name: "Capitán", blurb: "26 a 35 disparos" },
  { max: 45, name: "Teniente", blurb: "36 a 45 disparos" },
  { max: 55, name: "Grumete", blurb: "46 a 55 disparos" },
  { max: Number.POSITIVE_INFINITY, name: "Superviviente", blurb: "56 disparos o más" },
];

export function rankFor(shotsUsed: number): RankTier {
  return RANK_TIERS.find((tier) => shotsUsed <= tier.max) ?? RANK_TIERS[RANK_TIERS.length - 1]!;
}

export type SessionChip = {
  label: string;
  /** Tone understood by `.chip[data-tone]`; `undefined` is the live sonar tone. */
  tone?: "muted" | "danger";
};

/**
 * The telemetry chip is a status readout, not decoration: a finished session
 * must not keep announcing itself as running.
 */
export function sessionChip(status: number | null): SessionChip {
  if (status === null) return { label: "En puerto", tone: "muted" };
  if (status === STATUS_WON) return { label: "Victoria", tone: undefined };
  if (status === STATUS_LOST) return { label: "Derrota", tone: "danger" };
  return { label: "En curso", tone: undefined };
}

/** Ledgers before the temporary session entry is reclaimed by the network. */
export function ledgersLeft(expiresAt: number, currentLedger: number): number {
  return Math.max(0, expiresAt - currentLedger);
}

/** The part of a shot the log cares about, taken from two on-chain views. */
export type ShotOutcomeInput = {
  hits: bigint;
  ships_left: number;
};

/**
 * The contract answers a shot with the whole board, so the log has to infer
 * what happened. A hit that did not shrink the fleet is an impact; a hit that
 * did sink one is a sinking. The comparison is against the previous view
 * because a single ship can be the last of the fleet.
 */
export function shotOutcome(
  previous: ShotOutcomeInput,
  next: ShotOutcomeInput,
  cell: number,
): "miss" | "hit" | "sunk" {
  if ((next.hits & bitFor(cell)) === 0n) return "miss";
  return next.ships_left < previous.ships_left ? "sunk" : "hit";
}

export function shotPressure(shotsUsed: number, maxShots: number): number {
  if (maxShots <= 0) return 0;
  return Math.min(1, Math.max(0, shotsUsed / maxShots));
}
