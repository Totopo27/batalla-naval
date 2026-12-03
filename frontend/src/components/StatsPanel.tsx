import type { PlayerStats } from "batalla-naval-client";

import { formatDate, formatCount } from "../lib/format";
import { IconShield, IconWallet } from "./icons";

type StatsPanelProps = {
  stats: PlayerStats | null;
  address: string | null;
  loading: boolean;
  onConnect: () => void;
};

function winRate(games: number, wins: number): string {
  if (games === 0) return "—";
  return `${Math.round((wins / games) * 100)} %`;
}

/** Persistent history: unlike the session, these counters outlive the 7-day TTL. */
export function StatsPanel({ stats, address, loading, onConnect }: StatsPanelProps) {
  const games = stats?.games ?? 0;
  const wins = stats?.wins ?? 0;
  const losses = stats?.losses ?? 0;
  const best = stats?.best_shots ?? 0;

  return (
    <section className="panel" aria-labelledby="stats-title">
      <div className="panel-head">
        <h2 className="panel-title" id="stats-title">
          <IconShield size={17} />
          Tu historial
        </h2>
        <span className="chip" data-tone="muted">
          Persistente
        </span>
      </div>

      {!address ? (
        <div className="empty">
          <IconWallet size={26} />
          <strong>Conecta la wallet para ver tu historial</strong>
          <p>Las estadísticas viven en el contrato y sobreviven a la partida.</p>
          <button type="button" className="btn btn-ghost btn-sm" onClick={onConnect}>
            Conectar Freighter
          </button>
        </div>
      ) : (
        <div className="panel-body">
          <dl className="stat-grid">
            <div className="stat-tile">
              <dt>Partidas</dt>
              <dd>{loading ? "…" : formatCount(games)}</dd>
            </div>
            <div className="stat-tile">
              <dt>Victorias</dt>
              <dd>{loading ? "…" : formatCount(wins)}</dd>
            </div>
            <div className="stat-tile">
              <dt>Derrotas</dt>
              <dd>{loading ? "…" : formatCount(losses)}</dd>
            </div>
            <div className="stat-tile">
              <dt>Mejor marca</dt>
              <dd>
                {best > 0 ? (
                  <>
                    {best} <small>disparos</small>
                  </>
                ) : (
                  "—"
                )}
              </dd>
            </div>
          </dl>

          <div className="stat-foot">
            <span>Victorias {winRate(games, wins)}</span>
            <span>
              {stats && stats.last_played > 0
                ? `Última partida ${formatDate(Number(stats.last_played))}`
                : "Sin partidas registradas"}
            </span>
          </div>
        </div>
      )}
    </section>
  );
}
