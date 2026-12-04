import { describe, expect, it } from "vitest";

import { bitFor, buildBoard } from "../lib/battleship";
import { createTrial, trialReducer } from "./model";

describe("physical tile trial", () => {
  it("reveals only completed hulls, with the exact cells and finishing shot", () => {
    let state = createTrial();
    const groups = [[61, 31, 51, 41], [16, 12, 13, 14, 15]];
    const completed: { cells: number[]; impact: number }[] = [];
    for (const group of groups) {
      for (const cell of group) {
        state = trialReducer(trialReducer(state, { type: "select", cell }), { type: "attack" });
        expect(state.wrecks).toEqual(completed);
        state = trialReducer(state, { type: "resolve" });
        if (cell === group.at(-1)) completed.push({ cells: [...group].sort((a,b) => a-b), impact: cell });
        expect(state.wrecks).toEqual(completed);
        expect(state.reveal).toEqual([]);
      }
    }
    expect(trialReducer(state, { type: "reset" }).wrecks).toEqual([]);
  });
  it("starts with a hidden 10 by 10 fleet and no selected target", () => {
    const state = createTrial();
    expect(state.selected).toBeNull();
    expect(state.pending).toBeNull();
    expect(state.shots).toBe(0n);
    expect(state.ships_left).toBe(5);
    expect(buildBoard(state)).toHaveLength(100);
    expect(buildBoard(state).every((cell) => cell.mark === "empty")).toBe(true);
  });

  it("selects a target without revealing or spending a shot", () => {
    const selected = trialReducer(createTrial(), { type: "select", cell: 12 });
    expect(selected.selected).toBe(12);
    expect(selected.shots_used).toBe(0);
    expect(selected.hits).toBe(0n);
    expect(selected.shots).toBe(0n);
  });

  it("waits for confirmation before turning over a selected tile", () => {
    const selected = trialReducer(createTrial(), { type: "select", cell: 12 });
    const pending = trialReducer(selected, { type: "attack" });
    expect(pending.pending).toBe(12);
    expect(pending.shots_used).toBe(0);
    expect(buildBoard(pending)[12]!.mark).toBe("empty");
    expect(trialReducer(pending, { type: "select", cell: 13 })).toBe(pending);
    expect(trialReducer(pending, { type: "attack" })).toBe(pending);
    const confirmed = trialReducer(pending, { type: "resolve" });
    expect(confirmed.pending).toBeNull();
    expect(confirmed.shots_used).toBe(1);
    expect(confirmed.shots & bitFor(12)).not.toBe(0n);
    expect(buildBoard(confirmed)[12]!.mark).toBe("hit");
    expect(trialReducer(confirmed, { type: "resolve" })).toBe(confirmed);
  });

  it("rejects fired and out-of-board cells without changing any state", () => {
    const pending = trialReducer(
      trialReducer(createTrial(), { type: "select", cell: 0 }),
      { type: "attack" },
    );
    const confirmed = trialReducer(pending, { type: "resolve" });
    expect(buildBoard(confirmed)[0]!.mark).toBe("miss");
    for (const cell of [0, -1, 100, 1.5, NaN]) {
      expect(trialReducer(confirmed, { type: "select", cell })).toBe(confirmed);
    }
    expect(trialReducer(createTrial(), { type: "attack" }).shots_used).toBe(0);
  });

  it("counts a sunk ship once and resets all trial memory", () => {
    let state = createTrial();
    for (const cell of [12, 13, 14, 15, 16]) {
      state = trialReducer(state, { type: "select", cell });
      state = trialReducer(state, { type: "attack" });
      state = trialReducer(state, { type: "resolve" });
    }
    expect(state.ships_left).toBe(4);
    expect(state.sunk_sizes).toEqual([5]);
    expect(state.lastOutcome).toBe("sunk");
    expect(trialReducer(state, { type: "reset" })).toEqual(createTrial());
  });

  it("ends after 60 misses or after the whole fleet is hit", () => {
    let lost = createTrial();
    const occupied = new Set([12, 13, 14, 15, 16, 31, 41, 51, 61, 38, 48, 58, 73, 74, 75, 86, 87]);
    for (let cell = 0; lost.shots_used < 60; cell += 1) {
      if (occupied.has(cell)) continue;
      lost = trialReducer(lost, { type: "select", cell });
      lost = trialReducer(lost, { type: "attack" });
      lost = trialReducer(lost, { type: "resolve" });
    }
    expect(lost.status).toBe(2);
    expect(trialReducer(lost, { type: "select", cell: 12 })).toBe(lost);
    expect(buildBoard(lost).filter((cell) => cell.mark === "afloat")).toHaveLength(17);
    let won = createTrial();
    for (const cell of occupied) {
      won = trialReducer(won, { type: "select", cell });
      won = trialReducer(won, { type: "attack" });
      won = trialReducer(won, { type: "resolve" });
    }
    expect(won.status).toBe(1);
    expect(won.ships_left).toBe(0);
    expect(won.shots_used).toBe(17);
  });
});
