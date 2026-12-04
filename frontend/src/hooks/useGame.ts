import { useCallback, useEffect, useRef, useState } from "react";
import type { GameView } from "batalla-naval-client";

import {
  OUTCOME_HIT,
  OUTCOME_SUNK,
  STATUS_LOST,
  STATUS_PLAYING,
  STATUS_WON,
  applyConfirmedShot,
  bitFor,
  reconcileWrecks,
  type BoardWreck,
} from "../lib/battleship";
import type { TxPhase } from "../lib/contract";
import {
  ContractRejection,
  IncompatibleContractError,
  fireAt,
  readGame,
  startGame,
} from "../lib/contract";
import type { Notice } from "../lib/errors";
import { describeError } from "../lib/errors";
import { WalletError, type WalletSession } from "../lib/wallet";

export type ShotOutcome = "miss" | "hit" | "sunk";

export type LogEntry = {
  id: string;
  shot: number;
  cell: number;
  label: string;
  outcome: ShotOutcome;
};

export type ConfirmedShot = {
  id: number;
  cell: number;
  outcome: ShotOutcome;
};

export type GamePhase = "idle" | "starting" | "shooting";

export type Game = {
  view: GameView | null;
  wrecks: BoardWreck[];
  phase: GamePhase;
  txPhase: TxPhase | null;
  pendingCell: number | null;
  lastShot: ConfirmedShot | null;
  liveFinished: boolean;
  notice: Notice | null;
  loading: boolean;
  refresh: () => Promise<void>;
  start: () => Promise<void>;
  shoot: (cell: number) => Promise<void>;
  dismiss: () => void;
};

const sleep = (ms: number) => new Promise<void>((resolve) => window.setTimeout(resolve, ms));

/**
 * On shot #60 loss, a freshly closed ledger may take one moment to serve the
 * revealed `reveal` fleet masks. Bound retries to keep the UI responsive.
 */
async function readTerminalGame(address: string, gameId: number): Promise<GameView | null> {
  for (let attempt = 0; attempt < 2; attempt += 1) {
    const view = await readGame(address).catch(() => null);
    if (view && view.game_id === gameId && view.status !== STATUS_PLAYING) return view;
    await sleep(500);
  }
  return readGame(address).catch(() => null);
}

/**
 * Owns the on-chain game view, mask-identity wrecks, confirmed shot audio
 * signals, and wallet-session guards against stale or duplicate writes.
 */
export function useGame(session: WalletSession | null): Game {
  const address = session?.address ?? null;
  const [view, setView] = useState<GameView | null>(null);
  const [wrecks, setWrecks] = useState<BoardWreck[]>([]);
  const [phase, setPhase] = useState<GamePhase>("idle");
  const [txPhase, setTxPhase] = useState<TxPhase | null>(null);
  const [pendingCell, setPendingCell] = useState<number | null>(null);
  const [lastShot, setLastShot] = useState<ConfirmedShot | null>(null);
  const [liveFinished, setLiveFinished] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [loading, setLoading] = useState(true);

  const viewRef = useRef<GameView | null>(null);
  const wrecksRef = useRef<BoardWreck[]>([]);
  const generationRef = useRef(0);
  const shotCounterRef = useRef(0);

  const applyView = useCallback((next: GameView | null, nextWrecks: BoardWreck[]) => {
    viewRef.current = next;
    wrecksRef.current = nextWrecks;
    setView(next);
    setWrecks(nextWrecks);
  }, []);

  const refresh = useCallback(async () => {
    const gen = generationRef.current;
    if (!address) {
      applyView(null, []);
      setLastShot(null);
      setLiveFinished(false);
      setLoading(false);
      return;
    }
    try {
      const next = await readGame(address);
      if (generationRef.current !== gen) return;
      const nextWrecks = reconcileWrecks([], next?.sunk_ships ?? [], null);
      applyView(next, nextWrecks);
      setLastShot(null);
      setLiveFinished(false);
      setNotice(null);
    } catch (error) {
      if (generationRef.current === gen) setNotice(describeError(error, address));
    } finally {
      if (generationRef.current === gen) setLoading(false);
    }
  }, [address, applyView]);

  useEffect(() => {
    generationRef.current += 1;
    setPhase("idle");
    setTxPhase(null);
    setPendingCell(null);
    setLastShot(null);
    setLiveFinished(false);
    setNotice(null);
    setLoading(true);
    void refresh();
    return () => {
      generationRef.current += 1;
    };
  }, [refresh, session]);

  const start = useCallback(async () => {
    if (!session || phase !== "idle") return;
    const gen = generationRef.current;
    const owner = session.address;
    setNotice(null);
    setPhase("starting");
    setTxPhase(null);
    try {
      const next = await startGame(session, {
        onPhase: (nextPhase) => {
          if (generationRef.current === gen) setTxPhase(nextPhase);
        },
      });
      if (generationRef.current !== gen) return;
      applyView(next, []);
      setLastShot(null);
      setLiveFinished(false);
    } catch (error) {
      if (generationRef.current === gen) setNotice(describeError(error, owner));
    } finally {
      if (generationRef.current === gen) {
        setPhase("idle");
        setTxPhase(null);
      }
    }
  }, [applyView, phase, session]);

  const shoot = useCallback(
    async (cell: number) => {
      if (!session || phase !== "idle") return;
      const previous = viewRef.current;
      if (!previous || previous.status !== STATUS_PLAYING || (previous.shots & bitFor(cell)) !== 0n) {
        return;
      }

      const gen = generationRef.current;
      const owner = session.address;
      setNotice(null);
      setPhase("shooting");
      setTxPhase(null);
      setPendingCell(cell);

      try {
        const result = await fireAt(session, cell, {
          onPhase: (nextPhase) => {
            if (generationRef.current === gen) setTxPhase(nextPhase);
          },
        });
        if (generationRef.current !== gen) return;

        const confirmedSink =
          result.sunk_ship !== 0n ? { mask: result.sunk_ship, impact: cell } : null;

        if (result.status === STATUS_WON) {
          const immediateView = applyConfirmedShot(previous, result);
          const nextWrecks = reconcileWrecks(
            wrecksRef.current,
            immediateView.sunk_ships,
            confirmedSink,
          );
          applyView(immediateView, nextWrecks);
          setLastShot({ id: ++shotCounterRef.current, cell, outcome: "sunk" });
          setLiveFinished(true);
          void readGame(owner)
            .then((revealed) => {
              if (
                generationRef.current === gen &&
                revealed &&
                revealed.game_id === immediateView.game_id &&
                revealed.status === STATUS_WON
              ) {
                viewRef.current = revealed;
                setView(revealed);
              }
            })
            .catch(() => undefined);
        } else if (result.status === STATUS_LOST) {
          const terminalView = await readTerminalGame(owner, previous.game_id);
          if (generationRef.current !== gen) return;
          const nextView =
            terminalView && terminalView.game_id === previous.game_id
              ? terminalView
              : applyConfirmedShot(previous, result);
          const nextWrecks = reconcileWrecks(
            wrecksRef.current,
            nextView.sunk_ships,
            confirmedSink,
          );
          const hit = confirmedSink !== null || (nextView.hits & bitFor(cell)) !== 0n;
          const outcome: ShotOutcome = confirmedSink ? "sunk" : hit ? "hit" : "miss";
          applyView(nextView, nextWrecks);
          setLastShot({ id: ++shotCounterRef.current, cell, outcome });
          setLiveFinished(true);
        } else {
          const nextView = applyConfirmedShot(previous, result);
          const nextWrecks = reconcileWrecks(
            wrecksRef.current,
            nextView.sunk_ships,
            confirmedSink,
          );
          const outcome: ShotOutcome =
            confirmedSink || result.outcome === OUTCOME_SUNK
              ? "sunk"
              : result.outcome === OUTCOME_HIT
                ? "hit"
                : "miss";
          applyView(nextView, nextWrecks);
          setLastShot({ id: ++shotCounterRef.current, cell, outcome });
        }
      } catch (error) {
        if (generationRef.current !== gen) return;
        setNotice(describeError(error, owner));
        if (
          !(error instanceof WalletError) &&
          !(error instanceof ContractRejection) &&
          !(error instanceof IncompatibleContractError)
        ) {
          void readGame(owner)
            .then((synced) => {
              if (generationRef.current === gen && synced) {
                const nextWrecks = reconcileWrecks(wrecksRef.current, synced.sunk_ships, null);
                applyView(synced, nextWrecks);
              }
            })
            .catch(() => undefined);
        }
      } finally {
        if (generationRef.current === gen) {
          setPendingCell(null);
          setPhase("idle");
          setTxPhase(null);
        }
      }
    },
    [applyView, phase, session],
  );

  const dismiss = useCallback(() => setNotice(null), []);

  return {
    view,
    wrecks,
    phase,
    txPhase,
    pendingCell,
    lastShot,
    liveFinished,
    notice,
    loading,
    refresh,
    start,
    shoot,
    dismiss,
  };
}
