import { useCallback, useEffect, useState } from "react";

import { NETWORK_PASSPHRASE } from "../lib/config";
import type { Notice } from "../lib/errors";
import { describeError } from "../lib/errors";
import {
  connectWallet,
  isFreighterInstalled,
  restoreWallet,
  walletNetwork,
} from "../lib/wallet";

const REMEMBER_KEY = "batalla-naval:remember";

function remember(): boolean {
  try {
    return window.localStorage.getItem(REMEMBER_KEY) === "1";
  } catch {
    return false;
  }
}

function setRemember(value: boolean): void {
  try {
    if (value) window.localStorage.setItem(REMEMBER_KEY, "1");
    else window.localStorage.removeItem(REMEMBER_KEY);
  } catch {
    /* Private mode blocks storage; the session simply stays unremembered. */
  }
}

export type Wallet = {
  address: string | null;
  /** `null` until the extension check finishes. */
  installed: boolean | null;
  connecting: boolean;
  notice: Notice | null;
  connect: () => Promise<void>;
  disconnect: () => void;
  dismiss: () => void;
};

/**
 * Freighter is the only wallet wired up. A returning player is restored
 * silently, but only when they opted in on a previous visit, so the page never
 * opens a popup on load.
 */
export function useWallet(): Wallet {
  const [address, setAddress] = useState<string | null>(null);
  const [installed, setInstalled] = useState<boolean | null>(null);
  const [connecting, setConnecting] = useState(false);
  const [notice, setNotice] = useState<Notice | null>(null);

  useEffect(() => {
    let cancelled = false;

    void (async () => {
      const present = await isFreighterInstalled();
      if (cancelled) return;
      setInstalled(present);
      if (!present || !remember()) return;
      const restored = await restoreWallet();
      if (!cancelled && restored) setAddress(restored);
    })();

    return () => {
      cancelled = true;
    };
  }, []);

  const connect = useCallback(async () => {
    setConnecting(true);
    setNotice(null);
    try {
      const next = await connectWallet();
      setAddress(next);
      setInstalled(true);
      setRemember(true);

      const network = await walletNetwork();
      if (network.networkPassphrase !== NETWORK_PASSPHRASE) {
        setNotice({
          tone: "warning",
          title: "Freighter está en otra red",
          detail:
            "La partida vive en Testnet. Cambia la red de la extensión a “Test SDF Network ; September 2015” para firmar.",
        });
      }
    } catch (error) {
      setNotice(describeError(error));
    } finally {
      setConnecting(false);
    }
  }, []);

  const disconnect = useCallback(() => {
    setAddress(null);
    setNotice(null);
    setRemember(false);
  }, []);

  const dismiss = useCallback(() => setNotice(null), []);

  return { address, installed, connecting, notice, connect, disconnect, dismiss };
}
