import { describe, expect, it } from "vitest";

import {
  BOARD_SIZE,
  STATUS_LOST,
  STATUS_PLAYING,
  STATUS_WON,
  bitFor,
  buildBoard,
  cellLabel,
  ledgersLeft,
  rankFor,
  shotPressure,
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
