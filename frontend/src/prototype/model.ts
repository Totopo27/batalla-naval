import {
  STATUS_LOST,
  STATUS_PLAYING,
  STATUS_WON,
  bitFor,
  CELL_COUNT,
  countCells,
  type BoardInput,
} from "../lib/battleship";

// Deliberately predictable, memory-only trial data. Never used by the contract.
const TRIAL_FLEET = [
  [12, 13, 14, 15, 16],
  [31, 41, 51, 61],
  [38, 48, 58],
  [73, 74, 75],
  [86, 87],
].map((cells) => cells.reduce((mask, cell) => mask | bitFor(cell), 0n));

export const TRIAL_SHOT_LIMIT = 60;
export const TRIAL_DELAY_MS = 850;

export type Wreck = { cells: number[]; impact: number; animate?: boolean };

export type TrialState = BoardInput & {
  wrecks: Wreck[];
  selected: number | null;
  pending: number | null;
  shots_used: number;
  ships_left: number;
  sunk_sizes: number[];
  lastCell: number | null;
  lastOutcome: "miss" | "hit" | "sunk" | null;
};

export type TrialAction =
  | { type: "select"; cell: number }
  | { type: "attack" | "resolve" | "reset" };

export function createTrial(): TrialState {
  return {
    shots: 0n,
    hits: 0n,
    status: STATUS_PLAYING,
    reveal: [],
    wrecks: [],
    selected: null,
    pending: null,
    shots_used: 0,
    ships_left: TRIAL_FLEET.length,
    sunk_sizes: [],
    lastCell: null,
    lastOutcome: null,
  };
}

function available(state: TrialState, cell: number): boolean {
  return Number.isInteger(cell) && cell >= 0 && cell < 100 &&
    (state.shots & bitFor(cell)) === 0n;
}

export function trialReducer(state: TrialState, action: TrialAction): TrialState {
  if (action.type === "reset") return createTrial();
  if (action.type === "resolve") {
    if (state.pending === null) return state;
    const cell = state.pending;
    const shots = state.shots | bitFor(cell);
    const ship = TRIAL_FLEET.find((mask) => (mask & bitFor(cell)) !== 0n);
    const hits = ship ? state.hits | bitFor(cell) : state.hits;
    const sunk = TRIAL_FLEET.filter((mask) => (mask & hits) === mask);
    const sizes = sunk.map(countCells);
    const destroyed = ship !== undefined && (ship & hits) === ship;
    const shotsUsed = state.shots_used + 1;
    const status = sunk.length === TRIAL_FLEET.length
      ? STATUS_WON
      : shotsUsed === TRIAL_SHOT_LIMIT ? STATUS_LOST : STATUS_PLAYING;
    return {
      ...state,
      shots,
      hits,
      status,
      reveal: status === STATUS_PLAYING ? [] : TRIAL_FLEET,
      selected: null,
      pending: null,
      shots_used: shotsUsed,
      ships_left: TRIAL_FLEET.length - sunk.length,
      sunk_sizes: sizes,
      wrecks: destroyed ? [...state.wrecks, {
        cells: Array.from({ length: CELL_COUNT }, (_, i) => i).filter(i => (bitFor(i) & ship) !== 0n),
        impact: cell,
      }] : state.wrecks,
      lastCell: cell,
      lastOutcome: !ship ? "miss" : destroyed ? "sunk" : "hit",
    };
  }
  if (state.status !== STATUS_PLAYING || state.pending !== null) return state;
  if (action.type === "select") {
    return available(state, action.cell) ? { ...state, selected: action.cell } : state;
  }
  if (state.selected === null || !available(state, state.selected)) return state;
  return { ...state, pending: state.selected };
}
