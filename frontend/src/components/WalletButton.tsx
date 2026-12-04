import { useEffect, useRef, useState } from "react";

import { NETWORK_LABEL, explorerAccountUrl, friendbotUrl } from "../lib/config";
import { shortAddress } from "../lib/format";
import { IconArrowUpRight, IconChevronDown, IconWallet } from "./icons";
import "./wallet.css";

export type WalletButtonProps = {
  address: string | null;
  walletName: string | null;
  connecting: boolean;
  connect: () => Promise<void>;
  disconnect: () => Promise<void>;
  onRefresh: () => void;
};

/**
 * Triggers the Stellar Wallets Kit web modal when disconnected and exposes the
 * connected account details, Testnet Friendbot link, refresh, and disconnect.
 */
export function WalletButton({
  address,
  walletName,
  connecting,
  connect,
  disconnect,
  onRefresh,
}: WalletButtonProps) {
  const [menuOpen, setMenuOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!menuOpen) return;
    const onClick = (event: MouseEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) {
        setMenuOpen(false);
      }
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setMenuOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [menuOpen]);

  useEffect(() => {
    if (!address) setMenuOpen(false);
  }, [address]);

  if (!address) {
    return (
      <div className="wallet" ref={root}>
        <button
          type="button"
          className="wallet-trigger"
          onClick={() => void connect()}
          disabled={connecting}
        >
          <IconWallet size={16} />
          {connecting ? "Conectando…" : "Conectar wallet"}
        </button>
      </div>
    );
  }

  return (
    <div className="wallet" ref={root}>
      <button
        type="button"
        className="wallet-trigger"
        data-connected="true"
        onClick={() => setMenuOpen((value) => !value)}
        aria-expanded={menuOpen}
        aria-haspopup="menu"
      >
        <span className="wallet-avatar" aria-hidden="true">
          {address.slice(-2)}
        </span>
        <span>{shortAddress(address)}</span>
        <IconChevronDown size={14} />
      </button>

      <div className="wallet-menu" role="menu" hidden={!menuOpen}>
        <dl>
          <div>
            <dt>Cuenta</dt>
            <dd>{address}</dd>
          </div>
          <div>
            <dt>Wallet</dt>
            <dd>{walletName ?? "Wallet web"}</dd>
          </div>
          <div>
            <dt>Red</dt>
            <dd>{NETWORK_LABEL}</dd>
          </div>
        </dl>
        <a href={explorerAccountUrl(address)} target="_blank" rel="noreferrer" role="menuitem">
          <IconArrowUpRight size={14} />
          Ver en el explorador
        </a>
        <a href={friendbotUrl(address)} target="_blank" rel="noreferrer" role="menuitem">
          <IconArrowUpRight size={14} />
          Pedir XLM de prueba
        </a>
        <button
          type="button"
          onClick={() => {
            setMenuOpen(false);
            onRefresh();
          }}
          role="menuitem"
        >
          Actualizar partida
        </button>
        <button
          type="button"
          className="wallet-disconnect"
          onClick={() => void disconnect()}
          role="menuitem"
        >
          Desconectar
        </button>
      </div>
    </div>
  );
}
