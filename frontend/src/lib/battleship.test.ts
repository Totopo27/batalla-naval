import { describe, expect, it } from "vitest";

import {
  BOARD_SIZE,
  FLEET_CELLS,
  FLEET_SIZES,
  OUTCOME_HIT,
  OUTCOME_MISS,
  OUTCOME_SUNK,
  OUTCOME_WON,
  STATUS_LOST,
  STATUS_PLAYING,
  STATUS_WON,
  applyConfirmedShot,
  bitFor,
  buildBoard,
  cellLabel,
  cellsOfMask,
  countCells,
  ledgersLeft,
  rankFor,
  reconcileWrecks,
  sessionChip,
  shotOutcome,
  shotPressure,
  sunkFlags,
} from "./battleship";

const maskOf = (...cells: number[]): bigint =>
  cells.reduce((acc, cell) => acc | bitFor(cell), 0n);

describe("coordinates", () => {
  it("maps the corners of a 10x10 board", () => {
    expect(BOARD_SIZE).toBe(10);
    expect(cellLabel(0)).toBe("A1");
    expect(cellLabel(9)).toBe("J1");
    expect(cellLabel(90)).toBe("A10");
    expect(cellLabel(99)).toBe("J10");
    expect(cellLabel(55)).toBe("F6");
  });

  it("returns a placeholder outside the board", () => {
    expect(cellLabel(-1)).toBe("??");
    expect(cellLabel(100)).toBe("??");
  });
});

describe("buildBoard", () => {
  it("keeps the fleet hidden while the session runs", () => {
    const squares = buildBoard({
      shots: maskOf(0, 11),
      hits: maskOf(0),
      status: STATUS_PLAYING,
      reveal: [maskOf(0, 1, 2)],
    });

    expect(squares[0]).toMatchObject({ label: "A1", mark: "hit" });
    expect(squares[11]).toMatchObject({ label: "B2", mark: "miss" });
    expect(squares[1]).toMatchObject({ label: "B1", mark: "empty" });
    expect(squares).toHaveLength(100);
  });

  it("marks only contract-reported completed hulls while play continues", () => {
    const completed = maskOf(0, 1);
    const squares = buildBoard({
      shots: completed | maskOf(5, 9),
      hits: completed | maskOf(5),
      status: STATUS_PLAYING,
      reveal: [],
      sunk_ships: [completed],
    });

    expect(squares[0]!.mark).toBe("sunk");
    expect(squares[1]!.mark).toBe("sunk");
    expect(squares[5]!.mark).toBe("hit");
    expect(squares[6]!.mark).toBe("empty");
    expect(squares[7]!.mark).toBe("empty");
    expect(squares[9]!.mark).toBe("miss");
    expect(squares.filter(({ mark }) => mark === "sunk")).toHaveLength(2);
  });

  it("paints the whole sunk fleet after a win", () => {
    const ship = maskOf(0, 1, 2);
    const squares = buildBoard({
      shots: ship,
      hits: ship,
      status: STATUS_WON,
      reveal: [ship],
    });

    expect(squares[0]!.mark).toBe("sunk");
    expect(squares[1]!.mark).toBe("sunk");
    expect(squares[2]!.mark).toBe("sunk");
    expect(squares[3]!.mark).toBe("empty");
  });

  it("separates sunk hulls from the ones still afloat after a loss", () => {
    const sunk = maskOf(0, 1);
    const afloat = maskOf(5, 6, 7);
    const squares = buildBoard({
      shots: maskOf(0, 1, 5, 9),
      hits: maskOf(0, 1, 5),
      status: STATUS_LOST,
      reveal: [sunk, afloat],
    });

    expect(squares[0]!.mark).toBe("sunk");
    expect(squares[5]!.mark).toBe("hit");
    expect(squares[6]!.mark).toBe("afloat");
    expect(squares[7]!.mark).toBe("afloat");
    expect(squares[9]!.mark).toBe("miss");
  });
});

describe("countCells", () => {
  it("counts the bits set in a cell mask", () => {
    expect(countCells(0n)).toBe(0);
    expect(countCells(bitFor(0))).toBe(1);
    expect(countCells(maskOf(0, 5, 99))).toBe(3);
    expect(countCells((1n << 100n) - 1n)).toBe(100);
  });
});

describe("sunkFlags", () => {
  const fleet = [5, 4, 3, 3, 2];

  it("marks no ship when nothing sank", () => {
    expect(sunkFlags([], fleet)).toEqual([false, false, false, false, false]);
  });

  it("marks the ship whose length was reported", () => {
    expect(sunkFlags([3], fleet)).toEqual([false, false, true, false, false]);
  });

  it("consumes repeated lengths instead of marking every twin", () => {
    expect(sunkFlags([3], fleet)).toEqual([false, false, true, false, false]);
    expect(sunkFlags([3, 3], fleet)).toEqual([false, false, true, true, false]);
  });

  it("handles sizes reported out of order", () => {
    expect(sunkFlags([2, 5], fleet)).toEqual([true, false, false, false, true]);
  });

  it("ignores lengths that are not part of the fleet", () => {
    expect(sunkFlags([7], fleet)).toEqual([false, false, false, false, false]);
  });
});

describe("fleet", () => {
  it("matches the ships the contract places", () => {
    expect(FLEET_SIZES).toEqual([5, 4, 3, 3, 2]);
    expect(FLEET_CELLS).toBe(17);
    expect(FLEET_SIZES.reduce((sum, size) => sum + size, 0)).toBe(FLEET_CELLS);
  });
});

describe("rankFor", () => {
  it("respects every tier boundary", () => {
    expect(rankFor(17).name).toBe("Almirante");
    expect(rankFor(25).name).toBe("Almirante");
    expect(rankFor(26).name).toBe("Capitán");
    expect(rankFor(35).name).toBe("Capitán");
    expect(rankFor(36).name).toBe("Teniente");
    expect(rankFor(45).name).toBe("Teniente");
    expect(rankFor(46).name).toBe("Grumete");
    expect(rankFor(55).name).toBe("Grumete");
    expect(rankFor(56).name).toBe("Superviviente");
  });
});

describe("session helpers", () => {
  it("never reports a negative window", () => {
    expect(ledgersLeft(120, 100)).toBe(20);
    expect(ledgersLeft(100, 100)).toBe(0);
    expect(ledgersLeft(90, 100)).toBe(0);
  });

  it("clamps the shot pressure between 0 and 1", () => {
    expect(shotPressure(0, 60)).toBe(0);
    expect(shotPressure(30, 60)).toBe(0.5);
    expect(shotPressure(90, 60)).toBe(1);
    expect(shotPressure(5, 0)).toBe(0);
  });
});

describe("sessionChip", () => {
  it("reads the session status the contract reports", () => {
    expect(sessionChip(STATUS_PLAYING)).toEqual({ label: "En curso", tone: undefined });
    expect(sessionChip(STATUS_WON)).toEqual({ label: "Victoria", tone: undefined });
    expect(sessionChip(STATUS_LOST)).toEqual({ label: "Derrota", tone: "danger" });
  });

  it("uses a muted chip when there is no session", () => {
    expect(sessionChip(null)).toEqual({ label: "En puerto", tone: "muted" });
  });
});

describe("shotOutcome", () => {
  const before = { hits: maskOf(), ships_left: 5 };

  it("calls an empty cell water", () => {
    expect(shotOutcome(before, { hits: maskOf(), ships_left: 5 }, 42)).toBe("miss");
  });

  it("calls a hit that leaves the fleet size alone an impact", () => {
    expect(shotOutcome(before, { hits: maskOf(42), ships_left: 5 }, 42)).toBe("hit");
  });

  it("calls a hit that shrinks the fleet a sinking", () => {
    expect(shotOutcome(before, { hits: maskOf(42), ships_left: 4 }, 42)).toBe("sunk");
  });

  it("compares the fleet against the previous view, not the fleet size itself", () => {
    const almost = { hits: maskOf(0, 1), ships_left: 1 };
    expect(shotOutcome(almost, { hits: maskOf(0, 1, 2), ships_left: 0 }, 2)).toBe("sunk");
  });
});

describe("contract shot and wreck reconciliation", () => {
  const baseView = () => ({
    player: "GB65EQY4QP2NCINYFMWGLHRIEOYJGUNXW7TSSSHM55IUJFR2JDLN4GXX",
    game_id: 7,
    board_size: 10,
    shots: 0n,
    hits: 0n,
    ships_left: 5,
    fleet_cells: 17,
    shots_used: 0,
    max_shots: 60,
    status: STATUS_PLAYING,
    started_at: 1_700_000_000n,
    finished_at: 0n,
    sunk_sizes: [] as number[],
    sunk_ships: [] as bigint[],
    expires_at: 120_960,
    current_ledger: 1,
    reveal: [] as bigint[],
  });

  it("extracts sorted cell indices from a ship mask", () => {
    expect(cellsOfMask(maskOf(15, 12, 14, 13))).toEqual([12, 13, 14, 15]);
  });

  it("applies confirmed miss, hit, sunk and final won results without polling", () => {
    const patrol = maskOf(86, 87);
    const missView = applyConfirmedShot(baseView(), {
      cell: 10,
      outcome: OUTCOME_MISS,
      sunk_size: 0,
      sunk_ship: 0n,
      shots_used: 1,
      shots_left: 59,
      ships_left: 5,
      status: STATUS_PLAYING,
    });
    expect(missView.shots).toBe(maskOf(10));
    expect(missView.hits).toBe(0n);
    expect(missView.shots_used).toBe(1);

    const hitView = applyConfirmedShot(missView, {
      cell: 86,
      outcome: OUTCOME_HIT,
      sunk_size: 0,
      sunk_ship: 0n,
      shots_used: 2,
      shots_left: 58,
      ships_left: 5,
      status: STATUS_PLAYING,
    });
    expect(hitView.hits).toBe(maskOf(86));
    expect(hitView.sunk_ships).toEqual([]);

    const sunkView = applyConfirmedShot(hitView, {
      cell: 87,
      outcome: OUTCOME_SUNK,
      sunk_size: 2,
      sunk_ship: patrol,
      shots_used: 3,
      shots_left: 57,
      ships_left: 4,
      status: STATUS_PLAYING,
    });
    expect(sunkView.sunk_ships).toEqual([patrol]);
    expect(sunkView.sunk_sizes).toEqual([2]);

    const carrier = maskOf(0, 1, 2, 3, 4);
    const wonView = applyConfirmedShot(sunkView, {
      cell: 4,
      outcome: OUTCOME_WON,
      sunk_size: 5,
      sunk_ship: carrier,
      shots_used: 17,
      shots_left: 43,
      ships_left: 0,
      status: STATUS_WON,
    });
    expect(wonView.status).toBe(STATUS_WON);
    expect(wonView.sunk_ships).toEqual([patrol, carrier]);
    expect(wonView.sunk_sizes).toEqual([2, 5]);
  });

  it("identifies newly sunk hulls by mask identity rather than fleet-list order", () => {
    const patrol = maskOf(86, 87);
    const carrier = maskOf(0, 1, 2, 3, 4);

    // Initial load / reload never animates old hulls.
    const initial = reconcileWrecks([], [patrol]);
    expect(initial).toEqual([{ cells: [86, 87], impact: 86, animate: false }]);

    // Contract returns fleet order [carrier, patrol]: carrier appears BEFORE patrol.
    const updated = reconcileWrecks(initial, [carrier, patrol], { mask: carrier, impact: 3 });
    expect(updated).toEqual([
      { cells: [0, 1, 2, 3, 4], impact: 3, animate: true },
      { cells: [86, 87], impact: 86, animate: false },
    ]);

    // Subsequent updates clear the transient animate flag and empty masks clear all wrecks.
    const settled = reconcileWrecks(updated, [carrier, patrol]);
    expect(settled.every((wreck) => wreck.animate === false)).toBe(true);
    expect(reconcileWrecks(settled, [])).toEqual([]);
  });

  it("preserves completed sunk hulls when terminal view has not yet populated reveal", () => {
    const ship1 = maskOf(0, 1);
    const ship2 = maskOf(10, 11, 12);
    const wonView = applyConfirmedShot(
      {
        ...baseView(),
        shots: ship1 | maskOf(10, 11),
        hits: ship1 | maskOf(10, 11),
        ships_left: 1,
        shots_used: 4,
        sunk_sizes: [2],
        sunk_ships: [ship1],
      },
      {
        cell: 12,
        outcome: OUTCOME_WON,
        sunk_size: 3,
        sunk_ship: ship2,
        shots_used: 5,
        shots_left: 55,
        ships_left: 0,
        status: STATUS_WON,
      },
    );

    const squares = buildBoard(wonView);
    expect([squares[0]!.mark, squares[1]!.mark, squares[12]!.mark]).toEqual([
      "sunk",
      "sunk",
      "sunk",
    ]);
  });
});
