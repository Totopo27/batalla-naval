import { useCallback, useEffect, useRef, useState } from "react";

import type { Notice } from "../lib/errors";
import { describeError } from "../lib/errors";
import {
  connectWebWallet,
  disconnectWebWallet,
  restoreWebWallet,
  type RememberedWallet,
  type WalletSession,
} from "../lib/wallet";

const STORAGE_KEY = "batalla-naval:wallet";
const LEGACY_STORAGE_KEY = "batalla-naval:remember";

function readRememberedWallet(): RememberedWallet | null {
  try {
    const raw = window.localStorage.getItem(STORAGE_KEY);
    if (!raw) return null;
    const value = JSON.parse(raw) as Partial<RememberedWallet>;
    if (
      typeof value.walletId === "string" &&
      typeof value.walletName === "string" &&
      typeof value.address === "string"
    ) {
      return {
        walletId: value.walletId,
        walletName: value.walletName,
        address: value.address,
      };
    }
  } catch {
    /* Invalid or blocked storage means there is no restore opt-in. */
  }
  return null;
}

function saveRememberedWallet(value: RememberedWallet | null): void {
  try {
    window.localStorage.removeItem(LEGACY_STORAGE_KEY);
    if (value) window.localStorage.setItem(STORAGE_KEY, JSON.stringify(value));
    else window.localStorage.removeItem(STORAGE_KEY);
  } catch {
    /* Private mode blocks storage; the active in-memory session still works. */
  }
}

function isModalDismissed(error: unknown): boolean {
  if (!error || typeof error !== "object") return false;
  const value = error as { message?: unknown };
  return typeof value.message === "string" && /closed the modal/i.test(value.message);
}

export type Wallet = {
  session: WalletSession | null;
  address: string | null;
  walletName: string | null;
  connecting: boolean;
  notice: Notice | null;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  dismiss: () => void;
};

/**
 * Owns web multi-wallet connection and silent reload restore. A generation
 * counter prevents stale async restore or connect approvals from committing.
 */
export function useWallet(): Wallet {
  const [session, setSession] = useState<WalletSession | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);
  const generationRef = useRef(0);
  const pendingRef = useRef(false);

  useEffect(() => {
    const generation = ++generationRef.current;
    let active = true;

    void (async () => {
      const remembered = readRememberedWallet();
      if (!remembered) return;
      const restored = await restoreWebWallet(remembered);
      if (!active || generationRef.current !== generation) return;
      if (restored) {
        setSession(restored);
      } else {
        saveRememberedWallet(null);
      }
    })();

    return () => {
      active = false;
      generationRef.current += 1;
    };
  }, []);

  const connect = useCallback(async () => {
    if (pendingRef.current) return;
    pendingRef.current = true;
    const generation = ++generationRef.current;
    setConnecting(true);
    setNotice(null);

    try {
      const next = await connectWebWallet();
      if (generationRef.current !== generation) return;
      setSession(next);
      saveRememberedWallet({
        walletId: next.walletId,
        walletName: next.walletName,
        address: next.address,
      });
    } catch (error) {
      if (generationRef.current === generation && !isModalDismissed(error)) {
        setNotice(describeError(error));
      }
    } finally {
      if (generationRef.current === generation) {
        pendingRef.current = false;
        setConnecting(false);
      }
    }
  }, []);

  const disconnect = useCallback(async () => {
    const generation = ++generationRef.current;
    pendingRef.current = false;
    setSession(null);
    setConnecting(false);
    setNotice(null);
    saveRememberedWallet(null);
    try {
      await disconnectWebWallet();
    } catch (error) {
      if (generationRef.current === generation) setNotice(describeError(error));
    }
  }, []);

  const dismiss = useCallback(() => setNotice(null), []);

  return {
    session,
    address: session?.address ?? null,
    walletName: session?.walletName ?? null,
    connecting,
    notice,
    connect,
    disconnect,
    dismiss,
  };
}
