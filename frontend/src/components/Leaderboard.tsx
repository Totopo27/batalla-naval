import type { LeaderboardEntry } from "batalla-naval-client";

import { formatDate } from "../lib/format";
import { IconTrophy } from "./icons";

type LeaderboardProps = {
  entries: LeaderboardEntry[];
  loading: boolean;
  address: string | null;
};

function shorten(address: string): string {
  if (address.length <= 12) return address;
  return `${address.slice(0, 4)}…${address.slice(-4)}`;
}

/** Only wins are ranked, ordered by fewest shots and then by earliest date. */
export function Leaderboard({ entries, loading, address }: LeaderboardProps) {
  return (
    <section className="panel" id="ranking" aria-labelledby="leaderboard-title">
      <div className="panel-head">
        <h2 className="panel-title" id="leaderboard-title">
          <IconTrophy size={17} />
          Mejores marcas
        </h2>
        <span className="chip" data-tone="muted">
          Top 10
        </span>
      </div>

      {loading ? (
        <div className="empty">
          <IconTrophy size={26} />
          <strong>Leyendo el ranking…</strong>
        </div>
      ) : entries.length === 0 ? (
        <div className="empty">
          <IconTrophy size={26} />
          <strong>Nadie ha hundido la flota todavía</strong>
          <p>La primera victoria abre la tabla. Menos disparos, mejor posición.</p>
        </div>
      ) : (
        <ol className="leaderboard">
          {entries.map((entry, index) => {
            const place = index + 1;
            const you = address !== null && entry.player === address;
            return (
              <li
                key={`${entry.player}-${entry.played_at}`}
                className="lb-row"
                data-you={you ? "true" : undefined}
                data-podium={place <= 3 ? String(place) : undefined}
              >
                <span className="lb-rank">{String(place).padStart(2, "0")}</span>
                <span className="lb-player">
                  <span className="lb-avatar" aria-hidden="true">
                    {entry.player.slice(-2)}
                  </span>
                  <span className="lb-address" title={entry.player}>
                    {shorten(entry.player)}
                  </span>
                  {you ? <span className="lb-you">Tú</span> : null}
                </span>
                <span className="lb-shots">
                  {entry.shots}
                  <small>disparos</small>
                </span>
                <span className="lb-date">{formatDate(Number(entry.played_at))}</span>
              </li>
            );
          })}
        </ol>
      )}
    </section>
  );
}
