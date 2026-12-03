import { useMemo, useState } from "react";

import { BattleLog } from "./components/BattleLog";
import { Board } from "./components/Board";
import { Footer } from "./components/Footer";
import { Header } from "./components/Header";
import { Hero } from "./components/Hero";
import { HowToPlay } from "./components/HowToPlay";
import { Hud } from "./components/Hud";
import { Leaderboard } from "./components/Leaderboard";
import { NoticeStack, type StackedNotice } from "./components/NoticeStack";
import { StatsPanel } from "./components/StatsPanel";
import { TtlPanel } from "./components/TtlPanel";
import { IconBolt } from "./components/icons";
import { useConfig, useLeaderboard } from "./hooks/useContractData";
import { useGame } from "./hooks/useGame";
import { useWallet } from "./hooks/useWallet";
import { STATUS_PLAYING } from "./lib/battleship";
import { NETWORK_LABEL } from "./lib/config";

const DEFAULT_MAX_SHOTS = 60;

export default function App() {
  const wallet = useWallet();
  const leaderboard = useLeaderboard();
  const { config } = useConfig();
  const game = useGame(wallet.address, {
    onFinished: () => {
      void leaderboard.refresh();
    },
  });

  const [confirming, setConfirming] = useState(false);
  const [dismissedNotice, setDismissedNotice] = useState<string | null>(null);

  const maxShots = config ? Number(config.max_shots) : DEFAULT_MAX_SHOTS;
  const playing = game.view ? game.view.status === STATUS_PLAYING : false;

  const notices = useMemo<StackedNotice[]>(() => {
    const list: StackedNotice[] = [];
    if (wallet.notice) list.push({ id: "wallet", notice: wallet.notice });
    if (game.notice) list.push({ id: "game", notice: game.notice });
    if (leaderboard.notice) {
      const id = `leaderboard:${leaderboard.notice.title}`;
      if (dismissedNotice !== id) list.push({ id, notice: leaderboard.notice });
    }
    return list;
  }, [wallet.notice, game.notice, leaderboard.notice, dismissedNotice]);

  const dismissNotice = (id: string) => {
    if (id === "wallet") wallet.dismiss();
    else if (id === "game") game.dismiss();
    else setDismissedNotice(id);
  };

  const startGame = () => {
    setConfirming(false);
    void game.start();
  };

  const requestNewGame = () => {
    if (!playing) {
      startGame();
      return;
    }
    setConfirming(true);
  };

  return (
    <div className="app">
      <Header wallet={wallet} />

      <main className="site-main" id="inicio">
        <div className="container">
          <Hero maxShots={maxShots} />

          <NoticeStack notices={notices} onDismiss={dismissNotice} />

          <section className="section" id="juego" aria-labelledby="game-title">
            <div className="section-head">
              <div className="section-head-copy">
                <h2 className="section-title" id="game-title">
                  Sala de mando
                </h2>
                <p className="section-lead">
                  Conecta Freighter, inicia la partida y dispara. Cada celda que tocas es una
                  transacción firmada por ti y validada por el contrato.
                </p>
              </div>
              <span className="chip" data-tone={game.view ? undefined : "muted"}>
                <span className="dot" />
                {game.view ? `Partida #${game.view.game_id}` : "Sin partida"}
              </span>
            </div>

            <div className="game-layout">
              <Board
                game={game.view}
                maxShots={maxShots}
                ledger={game.ledger}
                loading={game.loading}
                address={wallet.address}
                installed={wallet.installed}
                connecting={wallet.connecting}
                phase={game.phase}
                txPhase={game.txPhase}
                pendingCell={game.pendingCell}
                lastCell={game.lastCell}
                confirmingNewGame={confirming}
                onShoot={(cell) => void game.shoot(cell)}
                onStart={startGame}
                onConnect={() => void wallet.connect()}
                onRequestNewGame={requestNewGame}
                onConfirmNewGame={startGame}
                onCancelNewGame={() => setConfirming(false)}
              />

              <div className="side-column">
                <Hud game={game.view} maxShots={maxShots} />
                <StatsPanel
                  stats={game.stats}
                  address={wallet.address}
                  loading={game.loading}
                  onConnect={() => void wallet.connect()}
                />
              </div>
            </div>
          </section>

          <section className="section" id="ranking" aria-label="Ranking y registro de disparos">
            <div className="split-layout">
              <Leaderboard
                entries={leaderboard.entries}
                loading={leaderboard.loading}
                address={wallet.address}
              />
              <BattleLog entries={game.log} />
            </div>
          </section>

          <TtlPanel config={config} game={game.view} ledger={game.ledger} />

          <HowToPlay maxShots={maxShots} />

          <section className="section" aria-label="Empezar a jugar">
            <div className="cta-strip">
              <div>
                <h3>La flota no se hunde sola</h3>
                <p>
                  {maxShots} torpedos, 17 celdas y una flota que no se rinde. Entra al tablero
                  cuando quieras: tu historial te espera en {NETWORK_LABEL}.
                </p>
              </div>
              <a className="btn btn-primary" href="#juego">
                <IconBolt size={16} />
                Volver al tablero
              </a>
            </div>
          </section>
        </div>
      </main>

      <Footer />
    </div>
  );
}
