import { useCallback, useEffect, useRef, useState } from "react";
import type { GameView, PlayerStats } from "batalla-naval-client";

import { STATUS_PLAYING, bitFor, cellLabel } from "../lib/battleship";
import type { TxPhase } from "../lib/contract";
import { fireAt, latestLedger, readGame, readStats, startGame } from "../lib/contract";
import type { Notice } from "../lib/errors";
import { describeError } from "../lib/errors";

export type ShotOutcome = "miss" | "hit" | "sunk";

export type LogEntry = {
  id: string;
  shot: number;
  cell: number;
  label: string;
  outcome: ShotOutcome;
};

export type GamePhase = "idle" | "starting" | "shooting";

type Options = { onFinished?: () => void };

export type Game = {
  view: GameView | null;
  stats: PlayerStats | null;
  ledger: number;
  log: LogEntry[];
  phase: GamePhase;
  txPhase: TxPhase | null;
  pendingCell: number | null;
  lastCell: number | null;
  notice: Notice | null;
  loading: boolean;
  refresh: () => Promise<void>;
  start: () => Promise<void>;
  shoot: (cell: number) => Promise<void>;
  dismiss: () => void;
};

const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

function logKey(address: string, gameId: number): string {
  return `batalla-naval:log:${address}:${gameId}`;
}

function loadLog(address: string, gameId: number): LogEntry[] {
  try {
    const raw = window.localStorage.getItem(logKey(address, gameId));
    if (!raw) return [];
    const parsed: unknown = JSON.parse(raw);
    return Array.isArray(parsed) ? (parsed as LogEntry[]) : [];
  } catch {
    return [];
  }
}

function saveLog(address: string, gameId: number, entries: LogEntry[]): void {
  try {
    window.localStorage.setItem(logKey(address, gameId), JSON.stringify(entries));
  } catch {
    /* The log is a convenience; the board always mirrors on-chain state. */
  }
}

function outcomeOf(previous: GameView, next: GameView, cell: number): ShotOutcome {
  if ((next.hits & bitFor(cell)) === 0n) return "miss";
  return next.ships_left < previous.ships_left ? "sunk" : "hit";
}

/**
 * Reads the session again until the shot lands. The RPC that accepted the
 * transaction is the same one serving this call, but a freshly closed ledger
 * takes a moment to show up.
 */
async function waitForShot(address: string, expectedShots: number): Promise<GameView | null> {
  for (let attempt = 0; attempt < 4; attempt += 1) {
    const view = await readGame(address);
    if (view && view.shots_used >= expectedShots) return view;
    await sleep(600);
  }
  return readGame(address);
}

/**
 * Owns the whole session: the on-chain view, the local shot log, the wallet
 * handoff and the ledger window the TTL is measured against.
 */
export function useGame(address: string | null, options: Options = {}): Game {
  const [view, setView] = useState<GameView | null>(null);
  const [stats, setStats] = useState<PlayerStats | null>(null);
  const [ledger, setLedger] = useState(0);
  const [log, setLog] = useState<LogEntry[]>([]);
  const [phase, setPhase] = useState<GamePhase>("idle");
  const [txPhase, setTxPhase] = useState<TxPhase | null>(null);
  const [pendingCell, setPendingCell] = useState<number | null>(null);
  const [lastCell, setLastCell] = useState<number | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [loading, setLoading] = useState(true);

  const { onFinished } = options;
  const finishedRef = useRef<string | null>(null);

  const refreshStats = useCallback(async (owner: string) => {
    try {
      setStats(await readStats(owner));
    } catch {
      /* Stats are decoration; the session above is the source of truth. */
    }
  }, []);

  const refresh = useCallback(async () => {
    if (!address) {
      setView(null);
      setStats(null);
      setLoading(false);
      return;
    }
    try {
      const [next, latest] = await Promise.all([readGame(address), latestLedger().catch(() => 0)]);
      setView(next);
      if (latest) setLedger(latest);
      await refreshStats(address);
      setNotice(null);
    } catch (error) {
      setNotice(describeError(error, address));
    } finally {
      setLoading(false);
    }
  }, [address, refreshStats]);

  useEffect(() => {
    setLoading(true);
    setLastCell(null);
    void refresh();
  }, [refresh]);

  useEffect(() => {
    if (!address || !view) {
      setLog([]);
      return;
    }
    setLog(loadLog(address, view.game_id));
  }, [address, view?.game_id]);

  const announceFinished = useCallback(
    (next: GameView) => {
      const key = `${next.game_id}:${next.status}`;
      if (next.status === STATUS_PLAYING || finishedRef.current === key) return;
      finishedRef.current = key;
      onFinished?.();
      void refreshStats(next.player);
    },
    [onFinished, refreshStats],
  );

  const start = useCallback(async () => {
    if (!address) return;
    setNotice(null);
    setPhase("starting");
    setTxPhase(null);
    try {
      await startGame(address, { onPhase: setTxPhase });
      const next = await readGame(address);
      setView(next);
      setLastCell(null);
      if (next) {
        setLog([]);
        saveLog(address, next.game_id, []);
      }
      await refreshStats(address);
      const latest = await latestLedger().catch(() => 0);
      if (latest) setLedger(latest);
    } catch (error) {
      setNotice(describeError(error, address));
    } finally {
      setPhase("idle");
      setTxPhase(null);
    }
  }, [address, refreshStats]);

  const shoot = useCallback(
    async (cell: number) => {
      if (!address || phase !== "idle") return;
      const previous = view;
      if (previous && (previous.status !== STATUS_PLAYING || (previous.shots & bitFor(cell)) !== 0n)) {
        return;
      }

      setNotice(null);
      setPhase("shooting");
      setTxPhase(null);
      setPendingCell(cell);

      try {
        await fireAt(address, cell, { onPhase: setTxPhase });
        const next = await waitForShot(address, (previous?.shots_used ?? 0) + 1);
        if (next) {
          setView(next);
          if (previous && next.shots_used > previous.shots_used) {
            const entry: LogEntry = {
              id: `${next.game_id}-${next.shots_used}`,
              shot: next.shots_used,
              cell,
              label: cellLabel(cell),
              outcome: outcomeOf(previous, next, cell),
            };
            const merged = [...log, entry];
            setLog(merged);
            saveLog(address, next.game_id, merged);
            setLastCell(cell);
          }
          announceFinished(next);
        }
        const latest = await latestLedger().catch(() => 0);
        if (latest) setLedger(latest);
      } catch (error) {
        setNotice(describeError(error, address));
        void refresh();
      } finally {
        setPendingCell(null);
        setPhase("idle");
        setTxPhase(null);
      }
    },
    [address, announceFinished, log, phase, refresh, view],
  );

  const dismiss = useCallback(() => setNotice(null), []);

  return {
    view,
    stats,
    ledger,
    log,
    phase,
    txPhase,
    pendingCell,
    lastCell,
    notice,
    loading,
    refresh,
    start,
    shoot,
    dismiss,
  };
}
