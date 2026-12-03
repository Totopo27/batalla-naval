import { useEffect, useRef, useState } from "react";

import type { Wallet } from "../hooks/useWallet";
import { FREIGHTER_URL, NETWORK_LABEL, explorerAccountUrl } from "../lib/config";
import { shortAddress } from "../lib/format";
import { IconArrowUpRight, IconChevronDown, IconWallet } from "./icons";

type WalletButtonProps = Pick<
  Wallet,
  "address" | "installed" | "connecting" | "connect" | "disconnect"
>;

/**
 * Three states in one control: install the extension, connect it, or open the
 * account menu. Spectators never see a wallet popup on load.
 */
export function WalletButton({
  address,
  installed,
  connecting,
  connect,
  disconnect,
}: WalletButtonProps) {
  const [open, setOpen] = useState(false);
  const root = useRef<HTMLDivElement>(null);

  useEffect(() => {
    if (!open) return;
    const onClick = (event: MouseEvent) => {
      if (root.current && !root.current.contains(event.target as Node)) setOpen(false);
    };
    const onKey = (event: KeyboardEvent) => {
      if (event.key === "Escape") setOpen(false);
    };
    document.addEventListener("mousedown", onClick);
    document.addEventListener("keydown", onKey);
    return () => {
      document.removeEventListener("mousedown", onClick);
      document.removeEventListener("keydown", onKey);
    };
  }, [open]);

  useEffect(() => {
    if (!address) setOpen(false);
  }, [address]);

  if (installed === false) {
    return (
      <a className="wallet-trigger" href={FREIGHTER_URL} target="_blank" rel="noreferrer">
        <IconWallet size={16} />
        Instalar Freighter
      </a>
    );
  }

  if (!address) {
    return (
      <button
        type="button"
        className="wallet-trigger"
        onClick={() => void connect()}
        disabled={connecting || installed === null}
      >
        <IconWallet size={16} />
        {connecting ? "Conectando…" : installed === null ? "Detectando…" : "Conectar wallet"}
      </button>
    );
  }

  return (
    <div className="wallet" ref={root}>
      <button
        type="button"
        className="wallet-trigger"
        data-connected="true"
        onClick={() => setOpen((value) => !value)}
        aria-expanded={open}
        aria-haspopup="menu"
      >
        <span className="wallet-avatar" aria-hidden="true">
          {address.slice(-2)}
        </span>
        <span>{shortAddress(address)}</span>
        <IconChevronDown size={14} />
      </button>

      {open ? (
        <div className="wallet-menu" role="menu">
          <dl>
            <div>
              <dt>Cuenta</dt>
              <dd>{address}</dd>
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
          <button type="button" onClick={disconnect} role="menuitem">
            Desconectar
          </button>
        </div>
      ) : null}
    </div>
  );
}
