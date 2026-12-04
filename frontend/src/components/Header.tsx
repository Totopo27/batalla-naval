import { useEffect, useState } from "react";

import type { Wallet } from "../hooks/useWallet";
import { Brand } from "./Brand";
import { WalletButton } from "./WalletButton";
import { IconWaves } from "./icons";

type HeaderProps = {
  wallet: Wallet;
  onRefresh: () => void;
};

const LINKS = [
  { href: "#juego", label: "Jugar" },
  { href: "#ranking", label: "Ranking" },
  { href: "#ttl", label: "TTL" },
  { href: "#como-jugar", label: "Reglas" },
];

export function Header({ wallet, onRefresh }: HeaderProps) {
  const [scrolled, setScrolled] = useState(false);

  useEffect(() => {
    const onScroll = () => setScrolled(window.scrollY > 8);
    onScroll();
    window.addEventListener("scroll", onScroll, { passive: true });
    return () => window.removeEventListener("scroll", onScroll);
  }, []);

  return (
    <header className="site-header" data-scrolled={scrolled ? "true" : undefined}>
      <div className="container header-inner">
        <Brand />

        <nav className="header-nav" aria-label="Secciones">
          {LINKS.map((link) => (
            <a key={link.href} href={link.href}>
              {link.label}
            </a>
          ))}
        </nav>

        <div className="header-actions">
          <span className="chip" title="El contrato vive en Stellar Testnet">
            <IconWaves size={12} />
            Testnet
          </span>
          <WalletButton
            address={wallet.address}
            walletName={wallet.walletName}
            connecting={wallet.connecting}
            connect={wallet.connect}
            disconnect={wallet.disconnect}
            onRefresh={onRefresh}
          />
        </div>
      </div>
    </header>
  );
}
