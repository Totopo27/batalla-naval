import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { describe, expect, it, vi } from "vitest";

vi.mock("../lib/config", () => ({
  NETWORK_LABEL: "Testnet",
  explorerAccountUrl: (address: string) => `https://stellar.expert/account/${address}`,
  friendbotUrl: (address: string) => `https://friendbot.stellar.org/?addr=${encodeURIComponent(address)}`,
}));

import { WalletButton, type WalletButtonProps } from "./WalletButton";

const ADDRESS = "GB65EQY4QP2NCINYFMWGLHRIEOYJGUNXW7TSSSHM55IUJFR2JDLN4GXX";

function render(overrides: Partial<WalletButtonProps> = {}): string {
  const props: WalletButtonProps = {
    address: null,
    walletName: null,
    connecting: false,
    connect: vi.fn(async () => undefined),
    disconnect: vi.fn(async () => undefined),
    onRefresh: vi.fn(),
    ...overrides,
  };
  return renderToStaticMarkup(createElement(WalletButton, props));
}

describe("WalletButton", () => {
  it("renders a single connect control without QR or Reown configuration prompts", () => {
    const html = render();

    expect(html).toContain("Conectar wallet");
    expect(html).not.toContain("VITE_WALLETCONNECT_PROJECT_ID");
    expect(html).not.toContain("WalletConnect");
  });

  it("exposes Testnet funding, refresh, and web wallet name when connected", () => {
    const html = render({
      address: ADDRESS,
      walletName: "Albedo",
    });

    expect(html).toContain("Albedo");
    expect(html).toContain("Pedir XLM de prueba");
    expect(html).toContain(`addr=${ADDRESS}`);
    expect(html).toContain("Actualizar partida");
    expect(html).not.toContain('class="wallet-disconnect" role="menuitem">Actualizar partida');
    expect(html).toContain('class="wallet-disconnect"');
  });
});
