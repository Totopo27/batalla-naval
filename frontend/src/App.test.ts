import { createElement } from "react";
import { renderToStaticMarkup } from "react-dom/server";
import { beforeEach, describe, expect, it, vi } from "vitest";

const state = vi.hoisted(() => ({
  wallet: {
    session: null as null | {
      walletId: string;
      walletName: string;
      address: string;
      signTransactionXdr: () => Promise<string>;
    },
    address: null as string | null,
    walletName: null as string | null,
    connecting: false,
    notice: null as null | { tone: "error" | "warning" | "info"; title: string; detail: string },
    connect: vi.fn(async () => undefined),
    disconnect: vi.fn(async () => undefined),
    dismiss: vi.fn(),
  },
  config: {
    config: null as null | {
      max_shots: number;
      fleet_sizes: number[];
      fleet_cells: number;
      session_ttl_ledgers: number;
      version: number;
    },
    compatible: true as boolean | null,
    notice: null as null | { tone: "error" | "warning" | "info"; title: string; detail: string },
    loading: false,
    refresh: vi.fn(async () => undefined),
    dismiss: vi.fn(),
  },
  game: {
    view: null as null | {
      player: string;
      game_id: number;
      board_size: number;
      shots: bigint;
      hits: bigint;
      ships_left: number;
      fleet_cells: number;
      shots_used: number;
      max_shots: number;
      status: number;
      started_at: bigint;
      finished_at: bigint;
      sunk_sizes: number[];
      sunk_ships: bigint[];
      expires_at: number;
      current_ledger: number;
      reveal: bigint[];
    },
    wrecks: [],
    phase: "idle" as "idle" | "starting" | "shooting",
    txPhase: null as null | "signing" | "pending" | "confirmed",
    pendingCell: null as number | null,
    lastShot: null,
    liveFinished: false,
    notice: null as null | { tone: "error" | "warning" | "info"; title: string; detail: string },
    loading: false,
    refresh: vi.fn(async () => undefined),
    start: vi.fn(async () => undefined),
    shoot: vi.fn(async () => undefined),
    dismiss: vi.fn(),
  },
}));

vi.mock("./hooks/useWallet", () => ({ useWallet: () => state.wallet }));
vi.mock("./hooks/useContractData", () => ({ useConfig: () => state.config }));
vi.mock("./hooks/useGame", () => ({ useGame: () => state.game }));

import App from "./App";

const ADDRESS = "GB65EQY4QP2NCINYFMWGLHRIEOYJGUNXW7TSSSHM55IUJFR2JDLN4GXX";

describe("App Stellar minimalist integration", () => {
  beforeEach(() => {
    state.wallet.session = null;
    state.wallet.address = null;
    state.wallet.walletName = null;
    state.config.compatible = true;
    state.config.config = {
      max_shots: 60,
      fleet_sizes: [5, 4, 3, 3, 2],
      fleet_cells: 17,
      session_ttl_ledgers: 120_960,
      version: 2,
    };
    state.config.notice = null;
    state.game.view = null;
    state.game.loading = false;
    state.game.notice = null;
  });

  it("renders the approved minimalist board without 2D/3D switcher, QR, or stats/ranking/TTL", () => {
    const html = renderToStaticMarkup(createElement(App));

    expect(html).toContain('class="tile-canvas"');
    expect(html).toContain("Conectar wallet");
    expect(html).not.toContain("WalletConnect");
    expect(html).not.toContain("Vista 2D");
    expect(html).not.toContain("Vista 3D");
    expect(html).not.toContain("Tu historial");
    expect(html).not.toContain("Ranking");
    expect(html).not.toContain("Alquiler TTL");
  });

  it("surfaces outdated v1 contract incompatibility without enabling start", () => {
    state.wallet.address = ADDRESS;
    state.wallet.walletName = "Albedo";
    state.wallet.session = {
      walletId: "albedo",
      walletName: "Albedo",
      address: ADDRESS,
      signTransactionXdr: vi.fn(async () => "signed"),
    };
    state.config.compatible = false;
    state.config.config = null;
    state.config.notice = {
      tone: "warning",
      title: "Contrato desactualizado en Testnet",
      detail: "Despliega v2",
    };

    const html = renderToStaticMarkup(createElement(App));

    expect(html).toContain("Contrato desactualizado en Testnet");
    expect(html).not.toContain("Iniciar partida");
  });

  it("shows active game controls, web wallet label, Friendbot link and restart option", () => {
    state.wallet.address = ADDRESS;
    state.wallet.walletName = "Albedo";
    state.wallet.session = {
      walletId: "albedo",
      walletName: "Albedo",
      address: ADDRESS,
      signTransactionXdr: vi.fn(async () => "signed"),
    };
    state.game.view = {
      player: ADDRESS,
      game_id: 9,
      board_size: 10,
      shots: 0n,
      hits: 0n,
      ships_left: 5,
      fleet_cells: 17,
      shots_used: 0,
      max_shots: 60,
      status: 0,
      started_at: 1_700_000_000n,
      finished_at: 0n,
      sunk_sizes: [],
      sunk_ships: [],
      expires_at: 120_960,
      current_ledger: 1,
      reveal: [],
    };

    const html = renderToStaticMarkup(createElement(App));

    expect(html).toContain("Partida #9");
    expect(html).toContain("Albedo");
    expect(html).toContain("Atacar");
    expect(html).toContain("Nueva partida");
    expect(html).toContain("Pedir XLM de prueba");
  });
});
