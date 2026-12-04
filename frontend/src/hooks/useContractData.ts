import { useCallback, useEffect, useRef, useState } from "react";
import type { Config, LeaderboardEntry } from "batalla-naval-client";

import {
  IncompatibleContractError,
  checkContractCompatibility,
  readLeaderboard,
} from "../lib/contract";
import type { Notice } from "../lib/errors";
import { describeError } from "../lib/errors";

export type ContractCompatibility = {
  config: Config | null;
  compatible: boolean | null;
  notice: Notice | null;
  loading: boolean;
  refresh: () => Promise<void>;
  dismiss: () => void;
};

export function useConfig(): ContractCompatibility {
  const [config, setConfig] = useState<Config | null>(null);
  const [compatible, setCompatible] = useState<boolean | null>(null);
  const [notice, setNotice] = useState<Notice | null>(null);
  const [loading, setLoading] = useState(true);
  const generationRef = useRef(0);

  const refresh = useCallback(async () => {
    const gen = ++generationRef.current;
    setLoading(true);
    try {
      const next = await checkContractCompatibility();
      if (generationRef.current !== gen) return;
      setConfig(next);
      setCompatible(true);
      setNotice(null);
    } catch (error) {
      if (generationRef.current !== gen) return;
      setConfig(null);
      setCompatible(error instanceof IncompatibleContractError ? false : null);
      setNotice(describeError(error));
    } finally {
      if (generationRef.current === gen) setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    return () => {
      generationRef.current += 1;
    };
  }, [refresh]);

  const dismiss = useCallback(() => setNotice(null), []);

  return { config, compatible, notice, loading, refresh, dismiss };
}

export type Leaderboard = {
  entries: LeaderboardEntry[];
  loading: boolean;
  notice: Notice | null;
  refresh: () => Promise<void>;
};

/** Public data: no wallet needed, refreshed after every finished game. */
export function useLeaderboard(): Leaderboard {
  const [entries, setEntries] = useState<LeaderboardEntry[]>([]);
  const [loading, setLoading] = useState(true);
  const [notice, setNotice] = useState<Notice | null>(null);

  const refresh = useCallback(async () => {
    try {
      const next = await readLeaderboard();
      setEntries(next);
      setNotice(null);
    } catch (error) {
      setNotice(describeError(error));
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    void refresh();
    const onFocus = () => void refresh();
    window.addEventListener("focus", onFocus);
    return () => window.removeEventListener("focus", onFocus);
  }, [refresh]);

  return { entries, loading, notice, refresh };
}
