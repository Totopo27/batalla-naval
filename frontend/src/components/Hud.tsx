import type { GameView } from "batalla-naval-client";

import {
  FLEET_CELLS,
  FLEET_SIZES,
  STATUS_LOST,
  STATUS_WON,
  countCells,
  rankFor,
  sessionChip,
  shotPressure,
  sunkFlags,
} from "../lib/battleship";
import { IconCrosshair, IconShip, IconTrophy } from "./icons";

type HudProps = {
  game: GameView | null;
  maxShots: number;
};

function precision(hits: number, shots: number): string {
  if (shots === 0) return "—";
  return `${Math.round((hits / shots) * 100)} %`;
}

/**
 * Live telemetry for the current session. Everything here is derived from the
 * on-chain view, so it survives a reload without trusting local state; the only
 * memory is the sunk fleet, which the contract reports as hull lengths.
 */
export function Hud({ game, maxShots }: HudProps) {
  const shotsUsed = game?.shots_used ?? 0;
  const limit = game?.max_shots ?? maxShots;
  const left = game ? Math.max(0, limit - shotsUsed) : limit;
  const hits = game ? countCells(game.hits) : 0;
  const shipsLeft = game ? game.ships_left : FLEET_SIZES.length;
  const sunk = game ? sunkFlags(game.sunk_sizes, FLEET_SIZES) : FLEET_SIZES.map(() => false);
  const rank = rankFor(shotsUsed);
  const pressure = shotPressure(shotsUsed, limit);
  const tone = pressure >= 0.9 ? "danger" : pressure >= 0.7 ? "amber" : undefined;
  const chip = sessionChip(game ? game.status : null);
  // The rank projects an in-progress game and certifies a victory, but a lost
  // game has no position to report.
  const shownRank = game !== null && game.status !== STATUS_LOST;
  const ranked = game !== null && game.status === STATUS_WON;

  return (
    <section className="panel hud" aria-labelledby="hud-title">
      <div className="hud-head">
        <h3 id="hud-title">Telemetría</h3>
        <span className="chip" data-tone={chip.tone}>
          <span className="dot" />
          {chip.label}
        </span>
      </div>

      <div>
        <div className="hud-big">
          <strong>{left}</strong>
          <span>de {limit} torpedos</span>
        </div>
        <div
          className="shot-meter"
          role="progressbar"
          aria-label="Torpedos usados"
          aria-valuemin={0}
          aria-valuemax={limit}
          aria-valuenow={shotsUsed}
        >
          <div className="shot-meter-track">
            <span
              className="shot-meter-fill"
              data-tone={tone}
              style={{ width: `${Math.round(pressure * 100)}%` }}
            />
          </div>
          <div className="shot-meter-labels">
            <span>0</span>
            <span>{shotsUsed} disparados</span>
          </div>
        </div>
      </div>

      <dl className="hud-grid">
        <div className="metric">
          <dt>
            <IconCrosshair size={12} />
            Impactos
          </dt>
          <dd>
            {hits} <small>de {FLEET_CELLS}</small>
          </dd>
        </div>
        <div className="metric">
          <dt>
            <IconShip size={12} />
            A flote
          </dt>
          <dd>
            {shipsLeft} <small>{shipsLeft === 1 ? "nave" : "naves"}</small>
          </dd>
        </div>
        <div className="metric">
          <dt>Precisión</dt>
          <dd>{precision(hits, shotsUsed)}</dd>
        </div>
        <div className="metric">
          <dt>Rango</dt>
          <dd>{shownRank ? rank.name : "—"}</dd>
        </div>
      </dl>

      <div className="ships-strip">
        <div className="ships-pips">
          {FLEET_SIZES.map((size, index) => (
            <span
              key={`${size}-${index}`}
              className="ship-pip"
              data-sunk={sunk[index] ? "true" : undefined}
              title={sunk[index] ? `Nave de ${size} celdas hundida` : `Nave de ${size} celdas`}
            >
              <IconShip size={11} />
              {size}
            </span>
          ))}
        </div>
      </div>

      <p className="rank-hint">
        <IconTrophy size={16} />
        <span>
          {ranked ? (
            <>
              Rango final: <strong>{rank.name}</strong>. {rank.blurb}.
            </>
          ) : game && game.status === STATUS_LOST ? (
            <>La flota escapó. El rango solo se otorga cuando hundes las cinco naves.</>
          ) : game ? (
            <>
              Vas por <strong>{rank.name}</strong>. {rank.blurb}.
            </>
          ) : (
            <>El rango se calcula con los disparos que gastes: menos torpedos, mejor puesto.</>
          )}
        </span>
      </p>
    </section>
  );
}
