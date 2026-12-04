import type { Config, GameView } from "batalla-naval-client";

import { ledgersLeft } from "../lib/battleship";
import { formatLedgerWindow } from "../lib/format";
import {
  INSTANCE_THRESHOLD_LEDGERS,
  INSTANCE_TTL_LEDGERS,
  PERSISTENT_THRESHOLD_LEDGERS,
  PERSISTENT_TTL_LEDGERS,
  SESSION_THRESHOLD_LEDGERS,
  SESSION_TTL_LEDGERS,
} from "../lib/ttl";
import { IconDatabase, IconLayers, IconTrophy } from "./icons";

type TtlPanelProps = {
  config: Config | null;
  game: GameView | null;
  ledger: number;
};

function percent(remaining: number, total: number): number {
  if (total <= 0) return 0;
  return Math.min(100, Math.max(0, Math.round((remaining / total) * 100)));
}

/**
 * Explains the three storage tiers and shows the live session window. The
 * numbers are the contract's own: a session renews from one day left, while the
 * stats survive months of silence.
 */
export function TtlPanel({ config, game, ledger }: TtlPanelProps) {
  const sessionTtl = config ? Number(config.session_ttl_ledgers) : SESSION_TTL_LEDGERS;
  const current = game ? Math.max(ledger, Number(game.current_ledger)) : ledger;
  const left = game ? ledgersLeft(Number(game.expires_at), current) : sessionTtl;
  const fill = percent(left, sessionTtl);
  const low = game !== null && left < Number(SESSION_THRESHOLD_LEDGERS);

  return (
    <section className="section" id="ttl" aria-labelledby="ttl-title">
      <div className="section-head">
        <div className="section-head-copy">
          <h2 className="section-title" id="ttl-title">
            TTL: lo que dura cada recuerdo
          </h2>
          <p className="section-lead">
            En Soroban una entrada de almacenamiento caduca si nadie la renueva. Aquí cada dato
            tiene su ventana: la partida vive días, tu historial y el ranking viven meses, y las
            reglas se leen tan seguido que se renuevan solas.
          </p>
        </div>
        <span className="chip" data-tone={low ? "amber" : undefined}>
          <span className="dot" />
          {game ? `Sesión: ${formatLedgerWindow(left)}` : "Sin sesión activa"}
        </span>
      </div>

      <div className="ttl-layout">
        <div className="panel ttl-live">
          <span className="eyebrow">Ventana de la sesión</span>
          <div className="ttl-live-number">
            <strong>{formatLedgerWindow(left)}</strong>
            <span>{game ? "antes de que la red la reclame" : "de ventana completa"}</span>
          </div>
          <div
            className="ttl-meter"
            role="progressbar"
            aria-label="Ventana de la sesión restante"
            aria-valuemin={0}
            aria-valuemax={100}
            aria-valuenow={fill}
          >
            <span className="ttl-meter-fill" style={{ width: `${fill}%` }} />
          </div>
          <dl className="ttl-facts">
            <div>
              <dt>Estado</dt>
              <dd>{game ? `Partida #${game.game_id}` : "Sin partida"}</dd>
            </div>
            <div>
              <dt>Ventana</dt>
              <dd>{formatLedgerWindow(sessionTtl)}</dd>
            </div>
            <div>
              <dt>Umbral</dt>
              <dd>{formatLedgerWindow(SESSION_THRESHOLD_LEDGERS)}</dd>
            </div>
            <div>
              <dt>Se renueva</dt>
              <dd>Solo al disparar</dd>
            </div>
          </dl>
          <p className="tiny muted">
            {game
              ? "Cuando queda 1 día o menos, un disparo confirmado renueva la ventana a 7 días. Si dejas la partida a medias más de 7 días, la sesión desaparece y tu historial queda intacto."
              : "Sin sesión abierta no hay nada que renovar: el contrato solo guarda tus estadísticas y la configuración."}
          </p>
        </div>

        <div className="ttl-cards">
          <article className="storage-card" data-kind="temporary">
            <header>
              <IconDatabase size={16} />
              <h4>Sesión de juego</h4>
            </header>
            <p>
              Tablero, flota oculta y disparos. Es la única entrada que caduca pronto: una partida
              abandonada no merece pagar alquiler eterno.
            </p>
            <div className="storage-facts">
              <span>
                <em>Duración</em> {formatLedgerWindow(SESSION_TTL_LEDGERS)}
              </span>
              <span>
                <em>Umbral</em> {formatLedgerWindow(SESSION_THRESHOLD_LEDGERS)}
              </span>
              <span>
                <em>Renueva</em> al disparar
              </span>
            </div>
          </article>

          <article className="storage-card" data-kind="persistent">
            <header>
              <IconTrophy size={16} />
              <h4>Estadísticas y ranking</h4>
            </header>
            <p>
              Partidas, victorias y tu mejor marca. No puede evaporarse con la partida, así que
              vive en almacenamiento persistente y sobrevive meses de silencio.
            </p>
            <div className="storage-facts">
              <span>
                <em>Duración</em> {formatLedgerWindow(PERSISTENT_TTL_LEDGERS)}
              </span>
              <span>
                <em>Umbral</em> {formatLedgerWindow(PERSISTENT_THRESHOLD_LEDGERS)}
              </span>
              <span>
                <em>Renueva</em> al jugar
              </span>
            </div>
          </article>

          <article className="storage-card" data-kind="instance">
            <header>
              <IconLayers size={16} />
              <h4>Reglas y contador</h4>
            </header>
            <p>
              Tamaño del tablero, flota, disparos máximos y el contador de partidas. Se leen al
              consultar la configuración y al abrir cada partida, así que jugar las mantiene vivas.
            </p>
            <div className="storage-facts">
              <span>
                <em>Duración</em> {formatLedgerWindow(INSTANCE_TTL_LEDGERS)}
              </span>
              <span>
                <em>Umbral</em> {formatLedgerWindow(INSTANCE_THRESHOLD_LEDGERS)}
              </span>
              <span>
                <em>Renueva</em> en cada partida
              </span>
            </div>
          </article>
        </div>
      </div>
    </section>
  );
}
