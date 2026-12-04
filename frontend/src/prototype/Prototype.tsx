import { useCallback, useEffect, useMemo, useReducer, useRef, useState } from "react";

import {
  FLEET_SIZES,
  STATUS_PLAYING,
  STATUS_WON,
  buildBoard,
  cellLabel,
  sunkFlags,
} from "../lib/battleship";
import { TRIAL_DELAY_MS, TRIAL_SHOT_LIMIT, createTrial, trialReducer } from "./model";
import { TileScene } from "./TileScene";
import { createShotAudio } from "./shot-audio";
import missSound from "./audio/large-underwater-explosion-190270.mp3";
import hitSound from "./audio/massive-explosion-2-397983.mp3";

const MARKS = {
  empty: "sin disparar",
  miss: "agua",
  hit: "impacto",
  sunk: "hundido",
  afloat: "barco revelado",
};

function Symbol({ kind }: { kind: "reset" | "help" | "sound" | "arrow" }) {
  const paths = {
    reset: "M3 10a8 8 0 1 1 2 8M3 4v6h6",
    help: "M9 9a3 3 0 1 1 5 2c-2 1-2 2-2 3M12 17h.01",
    sound: "M11 4 6 8H3v8h3l5 4V4ZM15 8a6 6 0 0 1 0 8M18 5a10 10 0 0 1 0 14",
    arrow: "M4 12h16M14 6l6 6-6 6",
  };
  return (
    <svg width="20" height="20" viewBox="0 0 24 24" fill="none" stroke="currentColor"
      strokeWidth="1.6" strokeLinecap="round" strokeLinejoin="round" aria-hidden="true">
      <path d={paths[kind]} />
      {kind === "help" ? <circle cx="12" cy="12" r="10" /> : null}
    </svg>
  );
}

export function Prototype() {
  const [state, dispatch] = useReducer(trialReducer, undefined, createTrial);
  const [flat, setFlat] = useState(false);
  const [unavailable, setUnavailable] = useState(false);
  const [sound, setSound] = useState(false);
  const [soundLoading, setSoundLoading] = useState(false);
  const [soundError, setSoundError] = useState(false);
  const audio = useRef<ReturnType<typeof createShotAudio> | null>(null);
  const board = useMemo(() => {
    const squares = buildBoard(state);
    for (const wreck of state.wrecks) for (const cell of wreck.cells) squares[cell]!.mark = "sunk";
    return squares;
  }, [state]);
  const sunk = sunkFlags(state.sunk_sizes, FLEET_SIZES);
  const busy = state.pending !== null;
  const finished = state.status !== STATUS_PLAYING;
  const select = useCallback((cell: number) => dispatch({ type: "select", cell }), []);
  const fallback = useCallback(() => { setUnavailable(true); setFlat(true); }, []);

  useEffect(() => {
    if (state.pending === null) return;
    const timer = window.setTimeout(() => dispatch({ type: "resolve" }), TRIAL_DELAY_MS);
    return () => window.clearTimeout(timer);
  }, [state.pending]);

  useEffect(() => {
    if (state.lastCell === null) audio.current?.stop();
    else if (state.lastOutcome) audio.current?.play(state.lastOutcome);
  }, [state.lastCell, state.lastOutcome]);

  useEffect(() => () => { audio.current?.dispose(); }, []);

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

  const status = busy ? "Confirmando resultado simulado…"
    : state.status === STATUS_WON ? "Flota completa. Bien jugado."
      : finished ? "Sin disparos. La flota se revela."
        : state.lastCell !== null ? `${cellLabel(state.lastCell)} · ${MARKS[state.lastOutcome === "sunk" ? "sunk" : state.lastOutcome ?? "empty"]}`
          : "Una coordenada. Una decisión.";

  return (
    <main className="tile-trial">
      <header className="trial-header">
        <a className="trial-brand" href="./" aria-label="Abrir la versión Stellar">
          <span className="brand-tiles" aria-hidden="true"><i /><i /><i /><i /></span>
          batalla<br />naval
        </a>
        <span className="trial-label">Prueba local <span>· sin wallet</span></span>
        <nav className="trial-tools" aria-label="Controles de la prueba">
          <button className="tool-button view-toggle" type="button" aria-pressed={flat}
            onClick={() => setFlat(!flat)} disabled={unavailable}>
            {flat ? "Vista 3D" : "Vista 2D"}
          </button>
          <button className="tool-button" type="button" aria-pressed={sound}
            disabled={soundLoading} aria-busy={soundLoading}
            title={soundError ? "No se pudo cargar el sonido. Pulsa para reintentar." : undefined}
            aria-label={soundLoading ? "Cargando sonido" : soundError ? "Reintentar sonido" : sound ? "Desactivar sonido" : "Activar sonido"}
            onClick={() => void toggleSound()}>
            <Symbol kind="sound" /><span>{soundLoading ? "Cargando…" : soundError ? "Reintentar sonido" : sound ? "Sonido" : "Sin sonido"}</span>
          </button>
          <button className="tool-button" type="button" disabled={busy}
            onClick={() => dispatch({ type: "reset" })} aria-label="Reiniciar prueba">
            <Symbol kind="reset" /><span>Reiniciar</span>
          </button>
          <details className="trial-help">
            <summary className="tool-button" aria-label="Cómo jugar"><Symbol kind="help" /></summary>
            <div className="help-content">
              <h2>Encuentra la flota.</h2>
              <p>Selecciona una casilla y pulsa Atacar. La pieza gira cuando se confirma el resultado simulado.</p>
              <p>Usa las flechas del teclado sobre el tablero, o cambia a Vista 2D para recorrer sus botones.</p>
              <p>Agua: círculo azul. Impacto: cruz naranja. Cinco barcos, {TRIAL_SHOT_LIMIT} disparos.</p>
              <small>Esta prueba no usa Stellar, no firma transacciones y no guarda tu progreso.</small>
            </div>
          </details>
        </nav>
      </header>

      <section className="trial-playfield" aria-label="Partida de demostración">
        <aside className="trial-fleet" aria-label="Estado de la flota">
          <h1>Encuentra<br />la flota.</h1>
          <p>{state.ships_left} barcos a flote</p>
          <ol>
            {FLEET_SIZES.map((size, index) => (
              <li key={index} data-sunk={sunk[index]} aria-label={`Barco de ${size} casillas: ${sunk[index] ? "hundido" : "a flote"}`}>
                <span className="ship-pieces" aria-hidden="true">
                  {Array.from({ length: size }, (_, part) => <i key={part} />)}
                </span>
                <span>{sunk[index] ? "Hundido" : `0${index + 1}`}</span>
              </li>
            ))}
          </ol>
          <span className="fleet-rule">17 posiciones ocultas.<br />Cada intento cuenta.</span>
        </aside>

        <div className="trial-board-area">
          <div className="board-overline">
            <span>Tablero de ataque <span className="board-dimension">/ 10 × 10</span></span>
            <span className="shot-counter"><strong>{TRIAL_SHOT_LIMIT - state.shots_used}</strong> disparos</span>
          </div>
          <div className="trial-stage" tabIndex={flat ? -1 : 0} role="group"
            aria-label="Tablero 3D. Usa las flechas para seleccionar una coordenada y Tab para ir a Atacar."
            onKeyDown={(event) => {
              const deltas: Record<string, number> = { ArrowLeft: -1, ArrowRight: 1, ArrowUp: -10, ArrowDown: 10 };
              const delta = deltas[event.key];
              if (delta === undefined || flat) return;
              event.preventDefault();
              select(Math.min(99, Math.max(0, (state.selected ?? 44) + delta)));
            }}>
            {flat ? (
              <div className="flat-board" role="group" aria-label="Tablero accesible de 10 por 10">
                {board.map((cell) => (
                  <button type="button" key={cell.index} data-mark={cell.mark}
                    data-selected={state.selected === cell.index}
                    data-pending={state.pending === cell.index}
                    aria-label={`${cell.label}: ${MARKS[cell.mark]}`}
                    aria-pressed={state.selected === cell.index}
                    disabled={busy || finished || cell.mark !== "empty"}
                    onClick={() => select(cell.index)}>
                    <span>{cell.label}</span>
                    {cell.mark !== "empty" ? (
                      <svg className="flat-mark" viewBox="0 0 24 24" fill="none" stroke="currentColor"
                        strokeWidth="2" aria-hidden="true">
                        {cell.mark === "miss" || cell.mark === "afloat"
                          ? <circle cx="12" cy="12" r="5" />
                          : <path d="m7 7 10 10M7 17 17 7" />}
                      </svg>
                    ) : null}
                  </button>
                ))}
              </div>
            ) : (
              <TileScene squares={board} wrecks={state.wrecks} selected={state.selected} pending={state.pending}
                disabled={busy || finished} onSelect={select} onUnavailable={fallback} />
            )}
          </div>
          <div className="trial-legend" aria-hidden="true">
            <span><i className="legend-water" /> Agua</span>
            <span><i className="legend-impact" /> Impacto</span>
            <span>{unavailable ? "3D no disponible · tablero 2D activo" : flat ? "Selecciona una coordenada" : "Toca una pieza para apuntar"}</span>
          </div>
        </div>
      </section>

      <footer className="trial-bottom">
        <div className="attack-dock">
          <div className="trial-status" role="status" aria-live="polite" aria-atomic="true">
            <span className="status-indicator" data-pending={busy} />
            <span>{status}<small>{busy ? "Espera de demostración, no de red" : "Resultados simulados · solo en este dispositivo"}</small></span>
          </div>
          <div className="target-control">
            <span className="target-label">{state.selected === null ? "Elige tu objetivo" : "Objetivo seleccionado"}
              <strong aria-live="polite">{state.selected === null ? "— —" : cellLabel(state.selected)}</strong>
            </span>
            <button className="attack-button" type="button"
              disabled={state.selected === null || busy || finished}
              onClick={() => dispatch({ type: "attack" })}>
              <span>{busy ? "Confirmando…" : "Atacar"}</span><Symbol kind="arrow" />
            </button>
          </div>
        </div>
        <div className="trial-footnote">
          <span>Prototipo interactivo · Three.js</span>
          <a href="./">Volver al juego en Stellar <Symbol kind="arrow" /></a>
        </div>
      </footer>
    </main>
  );
}
