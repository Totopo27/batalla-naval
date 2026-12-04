import { useMemo, useState } from "react";
import type { GameView } from "batalla-naval-client";

import type { GamePhase } from "../hooks/useGame";
import {
  COLUMN_LABELS,
  STATUS_PLAYING,
  buildBoard,
  ledgersLeft,
  type CellMark,
} from "../lib/battleship";
import { FREIGHTER_URL } from "../lib/config";
import type { TxPhase } from "../lib/contract";
import { formatLedgerWindow } from "../lib/format";
import { SESSION_THRESHOLD_LEDGERS } from "../lib/ttl";
import { ResultPanel } from "./ResultPanel";
import {
  IconAlert,
  IconAnchor,
  IconBolt,
  IconCrosshair,
  IconRadar,
  IconRefresh,
  IconWallet,
} from "./icons";

type BoardProps = {
  game: GameView | null;
  maxShots: number;
  ledger: number;
  loading: boolean;
  address: string | null;
  installed: boolean | null;
  connecting: boolean;
  phase: GamePhase;
  txPhase: TxPhase | null;
  pendingCell: number | null;
  lastCell: number | null;
  confirmingNewGame: boolean;
  onShoot: (cell: number) => void;
  onStart: () => void;
  onConnect: () => void;
  onRequestNewGame: () => void;
  onConfirmNewGame: () => void;
  onCancelNewGame: () => void;
};

const MARK_LABELS: Record<CellMark, string> = {
  empty: "sin disparar",
  miss: "agua",
  hit: "impacto",
  sunk: "barco hundido",
  afloat: "barco a la vista",
};

function statusCopy(phase: GamePhase, txPhase: TxPhase | null, left: number, finished: boolean): string {
  if (phase === "starting") {
    if (txPhase === "signing") return "Confirma en tu wallet la partida nueva…";
    if (txPhase === "pending") return "Colocando la flota en Testnet…";
    return "Preparando la partida…";
  }
  if (phase === "shooting") {
    if (txPhase === "signing") return "Confirma el disparo en tu wallet…";
    if (txPhase === "pending") return "Esperando que el ledger cierre el disparo…";
    return "Enviando el disparo…";
  }
  if (finished) return "Partida terminada · revisa el resultado";
  return `Quedan ${left} ${left === 1 ? "disparo" : "disparos"}`;
}

export function Board({
  game,
  maxShots,
  ledger,
  loading,
  address,
  installed,
  connecting,
  phase,
  txPhase,
  pendingCell,
  lastCell,
  confirmingNewGame,
  onShoot,
  onStart,
  onConnect,
  onRequestNewGame,
  onConfirmNewGame,
  onCancelNewGame,
}: BoardProps) {
  const [dismissed, setDismissed] = useState<string | null>(null);

  const squares = useMemo(
    () =>
      game
        ? buildBoard({
            shots: game.shots,
            hits: game.hits,
            status: game.status,
            reveal: game.reveal,
          })
        : [],
    [game],
  );

  const finished = game ? game.status !== STATUS_PLAYING : false;
  const currentLedger = game ? Math.max(ledger, game.current_ledger) : 0;
  const ttlLeft = game ? ledgersLeft(game.expires_at, currentLedger) : 0;
  const left = game ? Math.max(0, game.max_shots - game.shots_used) : maxShots;
  const busy = phase !== "idle";
  const overlayKey = game ? `${game.game_id}:${game.status}` : "";
  const showResult = finished && dismissed !== overlayKey;

  return (
    <section className="panel board-card" aria-labelledby="board-title">
      <div className="board-topline">
        <h2 id="board-title">
          <IconCrosshair size={18} />
          Tablero de combate
        </h2>
        <div className="board-meta">
          <span className="chip" data-tone="muted">
            10 × 10
          </span>
          {game ? (
            <>
              <span className="chip">
                <span className="dot" />
                Partida #{game.game_id}
              </span>
              <span
                className="chip"
                data-tone={ttlLeft < SESSION_THRESHOLD_LEDGERS ? "amber" : undefined}
                title="Ventana temporal antes de que la sesión expire"
              >
                <span className="dot" />
                TTL {formatLedgerWindow(ttlLeft)}
              </span>
            </>
          ) : (
            <span className="chip" data-tone="muted">
              <span className="dot" />
              Sin partida
            </span>
          )}
        </div>
      </div>

      {loading && address ? (
        <div className="board-empty">
          <IconRadar size={30} />
          <strong>Leyendo tu partida…</strong>
          <p>Consultando el contrato en Testnet. La flota no aparece hasta que termines.</p>
        </div>
      ) : !address ? (
        <div className="board-empty">
          <IconAnchor size={30} />
          <strong>Conecta tu wallet para tomar el mando</strong>
          <p>
            Tu wallet firma cada disparo. Sin wallet puedes mirar el ranking, el TTL y las
            reglas: nada de eso necesita una cuenta.
          </p>
          <div className="hero-actions">
            <button type="button" className="btn btn-primary" onClick={onConnect} disabled={connecting}>
              <IconWallet size={16} />
              {connecting ? "Conectando…" : "Conectar wallet"}
            </button>
            <a className="btn btn-ghost" href="#como-jugar">
              Ver reglas
            </a>
          </div>
          {installed === false ? (
            <p className="tiny">
              ¿Todavía no la tienes?{" "}
              <a href={FREIGHTER_URL} target="_blank" rel="noreferrer">
                Instala Freighter
              </a>{" "}
              y recarga la página.
            </p>
          ) : null}
        </div>
      ) : !game ? (
        <div className="board-empty">
          <IconRadar size={30} />
          <strong>Tu tablero está en puerto</strong>
          <p>
            El contrato colocará una flota nueva y te dará {maxShots} torpedos. Tú solo eliges
            coordenadas.
          </p>
          <button type="button" className="btn btn-primary" onClick={onStart} disabled={busy}>
            <IconBolt size={16} />
            {busy ? "Preparando…" : "Iniciar partida"}
          </button>
        </div>
      ) : (
        <>
          <div className="board-shell">
            <div className="board-frame">
              <div className="board-corner" />
              <div className="board-cols" aria-hidden="true">
                {COLUMN_LABELS.map((label) => (
                  <span key={label}>{label}</span>
                ))}
              </div>
              <div className="board-rows" aria-hidden="true">
                {Array.from({ length: 10 }, (_, row) => (
                  <span key={row}>{row + 1}</span>
                ))}
              </div>
              <div className="board-grid" role="grid" aria-label="Tablero de 10 por 10">
                {squares.map((square) => {
                  const shot =
                    square.mark === "miss"
                      ? "miss"
                      : square.mark === "hit" || square.mark === "sunk"
                        ? "hit"
                        : undefined;
                  const mark =
                    square.mark === "sunk" || square.mark === "afloat" ? square.mark : undefined;
                  const isPending = pendingCell === square.index;
                  const isLast = lastCell === square.index;
                  const blocked = busy || finished || square.mark !== "empty";

                  return (
                    <button
                      key={square.index}
                      type="button"
                      className="cell"
                      data-shot={shot}
                      data-mark={mark}
                      data-pending={isPending ? "true" : undefined}
                      data-last={isLast ? "true" : undefined}
                      disabled={blocked}
                      onClick={() => onShoot(square.index)}
                      aria-label={`${square.label}: ${MARK_LABELS[square.mark]}`}
                      title={`${square.label} · ${MARK_LABELS[square.mark]}`}
                    >
                      <span className="cell-marker" aria-hidden="true" />
                    </button>
                  );
                })}
              </div>
            </div>

            {showResult && game ? (
              <ResultPanel
                game={game}
                onPlayAgain={onConfirmNewGame}
                onInspect={() => setDismissed(overlayKey)}
              />
            ) : null}
          </div>

          <div className="board-legend" aria-hidden="true">
            <span>
              <span className="legend-dot" data-kind="empty" /> sin disparar
            </span>
            <span>
              <span className="legend-dot" data-kind="miss" /> agua
            </span>
            <span>
              <span className="legend-dot" data-kind="hit" /> impacto
            </span>
            <span>
              <span className="legend-dot" data-kind="sunk" /> hundido
            </span>
            <span>
              <span className="legend-dot" data-kind="afloat" /> a flote al final
            </span>
          </div>

          <div className="board-actions">
            <button
              type="button"
              className="btn btn-ghost btn-sm"
              onClick={onRequestNewGame}
              disabled={busy}
            >
              <IconRefresh size={15} />
              {finished ? "Jugar otra vez" : "Nueva partida"}
            </button>
            <span className="status-text" aria-live="polite">
              {statusCopy(phase, txPhase, left, finished)}
            </span>
          </div>

          {confirmingNewGame ? (
            <div className="confirm-row" role="alert">
              <IconAlert size={16} />
              <p>Abandonar esta partida reinicia el tablero y cuenta como derrota si ya disparaste.</p>
              <button type="button" className="btn btn-danger btn-sm" onClick={onConfirmNewGame}>
                Reiniciar
              </button>
              <button type="button" className="btn btn-ghost btn-sm" onClick={onCancelNewGame}>
                Seguir jugando
              </button>
            </div>
          ) : null}
        </>
      )}
    </section>
  );
}
