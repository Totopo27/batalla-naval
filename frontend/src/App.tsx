import { useCallback, useEffect, useMemo, useRef, useState } from "react";

import { NoticeStack, type StackedNotice } from "./components/NoticeStack";
import { WalletButton } from "./components/WalletButton";
import { useConfig } from "./hooks/useContractData";
import { useGame } from "./hooks/useGame";
import { useWallet } from "./hooks/useWallet";
import {
  FLEET_SIZES,
  STATUS_PLAYING,
  STATUS_WON,
  buildBoard,
  cellLabel,
  sunkFlags,
  type BoardInput,
} from "./lib/battleship";
import { MatchOutcome } from "./prototype/MatchOutcome";
import { TileScene } from "./prototype/TileScene";
import hitSound from "./prototype/audio/massive-explosion-2-397983.mp3";
import missSound from "./prototype/audio/large-underwater-explosion-190270.mp3";
import { createShotAudio } from "./prototype/shot-audio";

const DEFAULT_MAX_SHOTS = 60;

const EMPTY_BOARD: BoardInput = {
  shots: 0n,
  hits: 0n,
  status: STATUS_PLAYING,
  reveal: [],
  sunk_ships: [],
};

const MARKS = {
  miss: "agua",
  hit: "impacto",
  sunk: "hundido",
} as const;

function Symbol({ kind }: { kind: "reset" | "help" | "sound" | "arrow" }) {
  const paths = {
    reset: "M3 10a8 8 0 1 1 2 8M3 4v6h6",
    help: "M9 9a3 3 0 1 1 5 2c-2 1-2 2-2 3M12 17h.01",
    sound: "M11 4 6 8H3v8h3l5 4V4ZM15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14",
    arrow: "M4 12h16M14 6l6 6-6 6",
  };
  return (
    <svg
      width="20"
      height="20"
      viewBox="0 0 24 24"
      fill="none"
      stroke="currentColor"
      strokeWidth="1.6"
      strokeLinecap="round"
      strokeLinejoin="round"
      aria-hidden="true"
    >
      <path d={paths[kind]} />
      {kind === "help" ? <circle cx="12" cy="12" r="10" /> : null}
    </svg>
  );
}

export default function App() {
  const wallet = useWallet();
  const configState = useConfig();
  const game = useGame(wallet.session);

  const [selected, setSelected] = useState<number | null>(null);
  const [unavailable, setUnavailable] = useState(false);
  const [confirmingRestart, setConfirmingRestart] = useState(false);
  const [inspectingOutcome, setInspectingOutcome] = useState(false);
  const [sound, setSound] = useState(false);
  const [soundLoading, setSoundLoading] = useState(false);
  const [soundError, setSoundError] = useState(false);
  const audio = useRef<ReturnType<typeof createShotAudio> | null>(null);

  const view = game.view;
  const maxShots = configState.config ? Number(configState.config.max_shots) : DEFAULT_MAX_SHOTS;
  const incompatible = configState.compatible === false;
  const busy = game.phase !== "idle";
  const playing = view ? view.status === STATUS_PLAYING : false;
  const finished = view ? view.status !== STATUS_PLAYING : false;
  const canInteract = Boolean(wallet.session && view && playing && !busy && !incompatible);

  const board = useMemo(
    () =>
      buildBoard(
        view
          ? {
              shots: view.shots,
              hits: view.hits,
              status: view.status,
              reveal: view.reveal,
              sunk_ships: view.sunk_ships,
            }
          : EMPTY_BOARD,
      ),
    [view],
  );

  const sunk = sunkFlags(view ? view.sunk_sizes : [], FLEET_SIZES);
  const shipsLeft = view ? view.ships_left : FLEET_SIZES.length;
  const shotsLeft = view ? Math.max(0, Number(view.max_shots) - view.shots_used) : maxShots;

  useEffect(() => {
    setSelected(null);
    setConfirmingRestart(false);
  }, [wallet.address, view?.game_id, view?.shots_used]);

  useEffect(() => {
    setInspectingOutcome(false);
  }, [view?.game_id, view?.status]);

  useEffect(() => {
    if (!view || view.shots_used === 0) audio.current?.stop();
  }, [view]);

  useEffect(() => {
    if (!game.lastShot) return;
    audio.current?.play(game.lastShot.outcome);
  }, [game.lastShot]);

  useEffect(() => () => audio.current?.dispose(), []);

  const select = useCallback(
    (cell: number) => {
      if (!canInteract) return;
      if (board[cell]?.mark !== "empty") return;
      setSelected(cell);
    },
    [board, canInteract],
  );

  const fallback = useCallback(() => setUnavailable(true), []);

  const toggleSound = async () => {
    if (sound) {
      audio.current?.disable();
      setSound(false);
      return;
    }
    setSoundLoading(true);
    setSoundError(false);
    try {
      audio.current ??= createShotAudio({ miss: missSound, hit: hitSound });
      setSound(await audio.current.enable());
    } catch {
      setSound(false);
      setSoundError(true);
    } finally {
      setSoundLoading(false);
    }
  };

  const startNewGame = () => {
    setConfirmingRestart(false);
    setInspectingOutcome(false);
    void game.start();
  };

  const requestNewGame = () => {
    if (!wallet.session || incompatible || busy) return;
    if (playing && view && view.shots_used > 0) {
      setConfirmingRestart(true);
      return;
    }
    startNewGame();
  };

  const notices = useMemo<StackedNotice[]>(() => {
    const list: StackedNotice[] = [];
    if (configState.notice) list.push({ id: "config", notice: configState.notice });
    if (wallet.notice) list.push({ id: "wallet", notice: wallet.notice });
    if (game.notice) list.push({ id: "game", notice: game.notice });
    return list;
  }, [configState.notice, game.notice, wallet.notice]);

  const dismissNotice = (id: string) => {
    if (id === "config") configState.dismiss();
    else if (id === "wallet") wallet.dismiss();
    else if (id === "game") game.dismiss();
  };

  let statusTitle = "Una coordenada. Una decisión.";
  let statusDetail = "Cada disparo requiere firma y confirmación en Stellar Testnet";
  if (incompatible) {
    statusTitle = "Contrato desactualizado en Testnet";
    statusDetail = "Despliega el contrato v2 para iniciar o continuar partidas";
  } else if (!wallet.address) {
    statusTitle = "Conecta una wallet para comenzar";
    statusDetail = "Elige tu wallet web compatible en Stellar Testnet";
  } else if (game.phase === "starting") {
    statusTitle =
      game.txPhase === "signing"
        ? "Confirma en tu wallet la partida nueva…"
        : game.txPhase === "pending"
          ? "Creando partida en Stellar Testnet…"
          : "Preparando partida en Testnet…";
    statusDetail = "Esperando confirmación del contrato Soroban";
  } else if (game.phase === "shooting") {
    statusTitle =
      game.txPhase === "signing"
        ? "Confirma el disparo en tu wallet…"
        : game.txPhase === "pending"
          ? "Esperando confirmación en Stellar Testnet…"
          : "Enviando disparo…";
    statusDetail =
      game.pendingCell !== null
        ? `Objetivo ${cellLabel(game.pendingCell)}`
        : "Esperando cierre del ledger";
  } else if (!view) {
    statusTitle = game.loading ? "Consultando tu partida…" : "Tablero listo en puerto";
    statusDetail = "Inicia una partida para desplegar la flota en el contrato";
  } else if (view.status === STATUS_WON) {
    statusTitle = "Victoria. Hundiste toda la flota.";
    statusDetail = `Partida #${view.game_id} confirmada en Stellar Testnet`;
  } else if (finished) {
    statusTitle = "Derrota. Se agotaron tus disparos.";
    statusDetail = `Partida #${view.game_id} confirmada en Stellar Testnet`;
  } else if (game.lastShot) {
    statusTitle = `${cellLabel(game.lastShot.cell)} · ${MARKS[game.lastShot.outcome]}`;
    statusDetail = "Resultado confirmado en Stellar Testnet";
  }

  return (
    <main className="tile-trial">
      <header className="trial-header">
        <a className="trial-brand" href="#tablero" aria-label="Batalla Naval en Stellar">
          <span className="brand-tiles" aria-hidden="true">
            <i />
            <i />
            <i />
            <i />
          </span>
          batalla
          <br />
          naval
        </a>
        <span className="trial-label">
          Stellar Testnet {view ? <span>· Partida #{view.game_id}</span> : null}
        </span>
        <nav className="trial-tools" aria-label="Controles del juego">
          <button
            className="tool-button"
            type="button"
            aria-pressed={sound}
            disabled={soundLoading}
            aria-busy={soundLoading}
            title={soundError ? "No se pudo cargar el sonido. Pulsa para reintentar." : undefined}
            aria-label={
              soundLoading
                ? "Cargando sonido"
                : soundError
                  ? "Reintentar sonido"
                  : sound
                    ? "Desactivar sonido"
                    : "Activar sonido"
            }
            onClick={() => void toggleSound()}
          >
            <Symbol kind="sound" />
            <span>
              {soundLoading ? "Cargando…" : soundError ? "Reintentar sonido" : sound ? "Sonido" : "Sin sonido"}
            </span>
          </button>

          {wallet.session && !incompatible ? (
            <button
              className="tool-button"
              type="button"
              disabled={busy}
              onClick={requestNewGame}
              aria-label="Nueva partida"
            >
              <Symbol kind="reset" />
              <span>Nueva partida</span>
            </button>
          ) : null}

          <details className="trial-help">
            <summary className="tool-button" aria-label="Cómo jugar">
              <Symbol kind="help" />
            </summary>
            <div className="help-content">
              <h2>Encuentra la flota.</h2>
              <p>
                Conecta tu wallet web (Freighter, Albedo, xBull, Lobstr…), inicia partida y
                selecciona una casilla antes de pulsar Atacar.
              </p>
              <p>
                Cada disparo se firma y confirma en Stellar Testnet. Agua: círculo azul. Impacto:
                cruz naranja. Cinco barcos, {maxShots} disparos.
              </p>
              <small>
                Si reinicias una partida en curso tras haber disparado, el contrato la registra como
                derrota antes de abrir un tablero nuevo.
              </small>
            </div>
          </details>

          <WalletButton
            address={wallet.address}
            walletName={wallet.walletName}
            connecting={wallet.connecting}
            connect={wallet.connect}
            disconnect={wallet.disconnect}
            onRefresh={() => {
              void configState.refresh();
              void game.refresh();
            }}
          />
        </nav>
      </header>

      <section className="trial-playfield" id="tablero" aria-label="Tablero de juego">
        <aside className="trial-fleet" aria-label="Estado de la flota">
          <h1>
            Encuentra
            <br />
            la flota.
          </h1>
          <p>{shipsLeft} barcos a flote</p>
          <ol>
            {FLEET_SIZES.map((size, index) => (
              <li
                key={index}
                data-sunk={sunk[index]}
                aria-label={`Barco de ${size} casillas: ${sunk[index] ? "hundido" : "a flote"}`}
              >
                <span className="ship-pieces" aria-hidden="true">
                  {Array.from({ length: size }, (_, part) => (
                    <i key={part} />
                  ))}
                </span>
                <span>{sunk[index] ? "Hundido" : `0${index + 1}`}</span>
              </li>
            ))}
          </ol>
          <span className="fleet-rule">
            17 posiciones ocultas.
            <br />
            Cada disparo se confirma en Testnet.
          </span>
        </aside>

        <div className="trial-board-area">
          <div className="board-overline">
            <span>
              Tablero de ataque <span className="board-dimension">/ 10 × 10</span>
            </span>
            <span className="shot-counter">
              <strong>{shotsLeft}</strong> disparos
            </span>
          </div>

          <div
            className="trial-stage"
            tabIndex={unavailable ? -1 : 0}
            role="group"
            aria-label="Tablero. Usa las flechas para seleccionar una coordenada y Tab para ir a Atacar."
            onKeyDown={(event) => {
              const deltas: Record<string, number> = {
                ArrowLeft: -1,
                ArrowRight: 1,
                ArrowUp: -10,
                ArrowDown: 10,
              };
              const delta = deltas[event.key];
              if (delta === undefined || unavailable || !canInteract) return;
              event.preventDefault();
              select(Math.min(99, Math.max(0, (selected ?? 44) + delta)));
            }}
          >
            {unavailable ? (
              <div className="flat-board" role="group" aria-label="Tablero accesible de 10 por 10">
                {board.map((cell) => (
                  <button
                    type="button"
                    key={cell.index}
                    data-mark={cell.mark}
                    data-selected={selected === cell.index}
                    data-pending={game.pendingCell === cell.index}
                    aria-label={`${cell.label}: ${cell.mark}`}
                    aria-pressed={selected === cell.index}
                    disabled={!canInteract || cell.mark !== "empty"}
                    onClick={() => select(cell.index)}
                  >
                    <span>{cell.label}</span>
                    {cell.mark !== "empty" ? (
                      <svg
                        className="flat-mark"
                        viewBox="0 0 24 24"
                        fill="none"
                        stroke="currentColor"
                        strokeWidth="2"
                        aria-hidden="true"
                      >
                        {cell.mark === "miss" || cell.mark === "afloat" ? (
                          <circle cx="12" cy="12" r="5" />
                        ) : (
                          <path d="m7 7 10 10M7 17 17 7" />
                        )}
                      </svg>
                    ) : null}
                  </button>
                ))}
              </div>
            ) : (
              <TileScene
                squares={board}
                wrecks={game.wrecks}
                selected={selected}
                pending={game.pendingCell}
                disabled={!canInteract}
                onSelect={select}
                onUnavailable={fallback}
              />
            )}

            {incompatible && !view ? (
              <section className="stage-card" data-tone="warning" aria-label="Contrato desactualizado">
                <h2>Contrato desactualizado en Testnet</h2>
                <p>
                  La instancia configurada responde con una versión anterior a v2 y no se enviarán
                  transacciones. Puedes reintentar o abrir la prueba local.
                </p>
                <div className="stage-card-actions">
                  <button
                    type="button"
                    className="stage-btn-primary"
                    onClick={() => void configState.refresh()}
                    disabled={configState.loading}
                  >
                    Reintentar comprobación
                  </button>
                  <a className="stage-btn-secondary" href="./prototype.html">
                    Abrir prueba local
                  </a>
                </div>
              </section>
            ) : !wallet.address ? (
              <section className="stage-card" aria-label="Conexión requerida">
                <h2>Conecta tu wallet</h2>
                <p>
                  Elige tu wallet web compatible en Stellar Testnet para iniciar tu partida.
                </p>
                <div className="stage-card-actions">
                  <button
                    type="button"
                    className="stage-btn-primary"
                    onClick={() => void wallet.connect()}
                    disabled={wallet.connecting}
                  >
                    {wallet.connecting ? "Conectando…" : "Conectar wallet"}
                  </button>
                  <a className="stage-btn-secondary" href="./prototype.html">
                    Prueba local sin wallet
                  </a>
                </div>
              </section>
            ) : game.loading && !view ? (
              <section className="stage-card" aria-label="Cargando partida">
                <h2>Consultando tu partida…</h2>
                <p>Leyendo el estado actual del tablero desde Stellar Testnet.</p>
              </section>
            ) : !view ? (
              <section className="stage-card" aria-label="Sin partida activa">
                <h2>Tablero en puerto</h2>
                <p>
                  Aún no tienes una partida activa. Firma el inicio para desplegar la flota oculta
                  en el contrato.
                </p>
                <div className="stage-card-actions">
                  <button
                    type="button"
                    className="stage-btn-primary"
                    onClick={startNewGame}
                    disabled={busy || incompatible}
                  >
                    {game.phase === "starting" ? "Iniciando…" : "Iniciar partida"}
                  </button>
                </div>
              </section>
            ) : finished && !inspectingOutcome ? (
              <MatchOutcome
                state={view}
                immediate={!game.liveFinished}
                replayDisabled={busy || incompatible}
                replayLabel={game.phase === "starting" ? "Preparando…" : "Volver a jugar"}
                onReplay={startNewGame}
                onInspect={() => setInspectingOutcome(true)}
              />
            ) : finished && inspectingOutcome ? (
              <div className="inspect-bar">
                <button
                  type="button"
                  className="stage-btn-secondary"
                  onClick={() => setInspectingOutcome(false)}
                >
                  Ver resultado
                </button>
                <button
                  type="button"
                  className="stage-btn-primary"
                  onClick={startNewGame}
                  disabled={busy || incompatible}
                >
                  {game.phase === "starting" ? "Preparando…" : "Volver a jugar"}
                </button>
              </div>
            ) : null}
          </div>

          <div className="trial-legend" aria-hidden="true">
            <span>
              <i className="legend-water" /> Agua
            </span>
            <span>
              <i className="legend-impact" /> Impacto
            </span>
            <span>{unavailable ? "Tablero accesible activo" : "Toca una pieza para apuntar"}</span>
          </div>
        </div>
      </section>

      <footer className="trial-bottom">
        <NoticeStack notices={notices} onDismiss={dismissNotice} />

        {confirmingRestart ? (
          <div className="restart-confirm" role="alert">
            <p>Si reinicias ahora, la partida en curso contará como derrota.</p>
            <div className="restart-confirm-actions">
              <button type="button" className="stage-btn-primary" onClick={startNewGame}>
                Reiniciar partida
              </button>
              <button
                type="button"
                className="stage-btn-secondary"
                onClick={() => setConfirmingRestart(false)}
              >
                Seguir jugando
              </button>
            </div>
          </div>
        ) : null}

        <div className="attack-dock">
          <div className="trial-status" role="status" aria-live="polite" aria-atomic="true">
            <span className="status-indicator" data-pending={busy} />
            <span>
              {statusTitle}
              <small>{statusDetail}</small>
            </span>
          </div>
          <div className="target-control">
            <span className="target-label">
              {selected === null ? "Elige tu objetivo" : "Objetivo seleccionado"}
              <strong aria-live="polite">{selected === null ? "— —" : cellLabel(selected)}</strong>
            </span>
            <button
              className="attack-button"
              type="button"
              disabled={selected === null || !canInteract}
              onClick={() => {
                if (selected !== null) void game.shoot(selected);
              }}
            >
              <span>{game.phase === "shooting" ? "Confirmando…" : "Atacar"}</span>
              <Symbol kind="arrow" />
            </button>
          </div>
        </div>

        <div className="trial-footnote">
          <span>Stellar Testnet · Soroban</span>
          <a href="./prototype.html">
            Probar versión local sin wallet <Symbol kind="arrow" />
          </a>
        </div>
      </footer>
    </main>
  );
}
