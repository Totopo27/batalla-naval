import type { GameView } from "batalla-naval-client";

import { STATUS_WON, countCells, rankFor } from "../lib/battleship";
import { IconAnchor, IconGrid, IconRefresh, IconTrophy } from "./icons";

type ResultPanelProps = {
  game: GameView;
  onPlayAgain: () => void;
  onInspect: () => void;
};

/**
 * End-of-game card shown over the board. The fleet behind it is already
 * revealed by the contract, so closing the card lets the player sweep the
 * wreck.
 */
export function ResultPanel({ game, onPlayAgain, onInspect }: ResultPanelProps) {
  const won = game.status === STATUS_WON;
  const rank = rankFor(game.shots_used);
  const hits = countCells(game.hits);
  const left = Math.max(0, game.max_shots - game.shots_used);

  return (
    <div className="board-overlay">
      <div className="overlay-card" data-tone={won ? "won" : "lost"} role="dialog" aria-labelledby="result-title">
        <div className="overlay-icon">{won ? <IconTrophy size={28} /> : <IconAnchor size={28} />}</div>
        <h3 id="result-title">{won ? "Flota hundida" : "Te quedaste sin torpedos"}</h3>
        <p>
          {won
            ? `Hundiste las ${game.fleet_cells} celdas de la flota enemiga en ${game.shots_used} disparos.`
            : `La flota resistió con ${game.ships_left} ${game.ships_left === 1 ? "nave" : "naves"} a flote. La próxima saldrá mejor.`}
        </p>

        <dl className="overlay-stats">
          <div>
            <dt>Disparos</dt>
            <dd>{game.shots_used}</dd>
          </div>
          <div>
            <dt>Rango</dt>
            <dd>{won ? rank.name : "Sin rango"}</dd>
          </div>
          <div>
            <dt>{won ? "Sobrantes" : "A flote"}</dt>
            <dd>{won ? left : game.ships_left}</dd>
          </div>
        </dl>

        <div className="overlay-actions">
          <button type="button" className="btn btn-primary" onClick={onPlayAgain}>
            <IconRefresh size={16} />
            Jugar otra vez
          </button>
          <button type="button" className="btn btn-ghost" onClick={onInspect}>
            <IconGrid size={16} />
            Ver el tablero
          </button>
        </div>

        <p className="overlay-note">
          {won
            ? `Impactos: ${hits} de ${game.fleet_cells} celdas. El ranking ya recibió tu marca.`
            : "La flota revelada queda en el tablero para que estudies la próxima partida."}
        </p>
      </div>
    </div>
  );
}
