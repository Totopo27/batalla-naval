import { useCallback, useEffect, useState } from "react";
import type { Config, LeaderboardEntry } from "batalla-naval-client";

import { readConfig, readLeaderboard } from "../lib/contract";
import type { Notice } from "../lib/errors";
import { describeError } from "../lib/errors";

export function useConfig(): { config: Config | null; loading: boolean } {
  const [config, setConfig] = useState<Config | null>(null);

  useEffect(() => {
    let cancelled = false;
    void readConfig()
      .then((next) => {
        if (!cancelled) setConfig(next);
      })
      .catch(() => {
        /* The defaults in `lib/config` keep the UI usable without this call. */
      });
    return () => {
      cancelled = true;
    };
  }, []);

  return { config, loading: config === null };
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
