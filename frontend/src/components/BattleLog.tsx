import type { LogEntry } from "../hooks/useGame";
import { IconList, IconRadar } from "./icons";

type BattleLogProps = {
  entries: LogEntry[];
};

const OUTCOME_COPY: Record<LogEntry["outcome"], string> = {
  miss: "agua",
  hit: "impacto",
  sunk: "barco hundido",
};

/**
 * The local shot log, newest first. It is memorabilia only: the board above is
 * always rebuilt from the on-chain view, so a lost log costs nothing.
 */
export function BattleLog({ entries }: BattleLogProps) {
  const newestFirst = [...entries].reverse();

  return (
    <section className="panel log-panel" aria-labelledby="log-title">
      <div className="panel-head">
        <h2 className="panel-title" id="log-title">
          <IconList size={17} />
          Registro de disparos
        </h2>
        <span className="chip" data-tone="muted">
          {entries.length}
        </span>
      </div>

      {entries.length === 0 ? (
        <div className="log-empty">
          <IconRadar size={26} />
          <span>Cada torpedo aparece aquí en cuanto el ledger lo confirma.</span>
        </div>
      ) : (
        <div className="panel-body">
          <ol className="log-list">
            {newestFirst.map((entry) => (
              <li key={entry.id} className="log-entry" data-outcome={entry.outcome}>
                <span className="log-cell">{entry.label}</span>
                <span className="log-text">
                  Disparo {entry.shot} · {OUTCOME_COPY[entry.outcome]}
                </span>
                <span className="log-mark" aria-hidden="true" />
              </li>
            ))}
          </ol>
        </div>
      )}
    </section>
  );
}
