import { FLEET_SIZES, STATUS_PLAYING, STATUS_WON } from "../lib/battleship";
import type { TrialState } from "./model";

type Props = {
  state: Pick<TrialState, "status" | "shots_used" | "ships_left">;
  onReplay: () => void;
  immediate?: boolean;
  replayDisabled?: boolean;
  replayLabel?: string;
  onInspect?: () => void;
};

export function MatchOutcome({
  state,
  onReplay,
  immediate = false,
  replayDisabled = false,
  replayLabel = "Volver a jugar",
  onInspect,
}: Props) {
  if (state.status === STATUS_PLAYING) return null;
  const won = state.status === STATUS_WON;
  return (
    <section
      className="match-outcome"
      data-result={won ? "won" : "lost"}
      data-immediate={immediate ? "true" : undefined}
      aria-label="Resultado de la partida"
    >
      <svg className="outcome-signal" viewBox="0 0 160 100" fill="none" aria-hidden="true">
        <ellipse className="outcome-wave" cx="80" cy="85" rx="48" ry="8" stroke="currentColor" strokeWidth="2" />
        <path d="M80 17v64" stroke="currentColor" strokeWidth="3" strokeLinecap="round" />
        {won ? (
          <g className="outcome-flags">
            <path className="outcome-flag" d="M82 18h35l-9 13 9 13H82Z" fill="currentColor" />
            <path className="outcome-flag outcome-flag-left" d="M78 39H46l8 12-8 12h32Z" fill="currentColor" />
          </g>
        ) : (
          <g className="outcome-lowered-flag">
            <path d="M82 20h37l-12 12 8 8-21-3-12 7Z" fill="currentColor" />
            <path d="m100 21-5 10 7 6" stroke="#fafbf7" strokeWidth="2" />
          </g>
        )}
      </svg>
      <h2>{won ? "Victoria" : "Derrota"}</h2>
      <p>{won ? "Hundiste toda la flota." : "Se agotaron tus disparos."}</p>
      <p className="outcome-summary">
        {state.shots_used} disparos · {won ? `${FLEET_SIZES.length} barcos hundidos` : `${state.ships_left} barcos a flote`}
      </p>
      {onInspect ? (
        <div className="outcome-actions">
          <button className="outcome-replay" type="button" onClick={onReplay} disabled={replayDisabled}>
            {replayLabel}
          </button>
          <button className="outcome-inspect" type="button" onClick={onInspect}>
            Ver tablero
          </button>
        </div>
      ) : (
        <button className="outcome-replay" type="button" onClick={onReplay} disabled={replayDisabled}>
          {replayLabel}
        </button>
      )}
    </section>
  );
}
