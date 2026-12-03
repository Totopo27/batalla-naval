const RANKS = ["Almirante", "Capitán", "Teniente", "Grumete", "Superviviente"];

type HeroProps = {
  maxShots: number;
};

export function Hero({ maxShots }: HeroProps) {
  return (
    <section className="hero" aria-labelledby="hero-title">
      <div className="hero-copy">
        <span className="eyebrow">Soroban · Stellar Testnet</span>
        <h1 className="display" id="hero-title">
          Hunde la <em>flota</em> del almirante.
        </h1>
        <p className="hero-lead">
          Un tablero de 10×10, una flota oculta y <strong>{maxShots} torpedos</strong>. Cada
          disparo se firma con tu wallet y lo valida el contrato: las reglas, el
          resultado y el ranking viven en Stellar, no en tu navegador.
        </p>
        <div className="hero-actions">
          <a className="btn btn-primary" href="#juego">
            Tomar el mando
          </a>
          <a className="btn btn-ghost" href="#como-jugar">
            Cómo se juega
          </a>
        </div>
        <ul className="hero-facts">
          <li>5 naves · 17 celdas</li>
          <li>{maxShots} disparos</li>
          <li>{RANKS.length} rangos</li>
          <li>TTL de sesión: 7 días</li>
        </ul>
      </div>
      <div className="hero-visual" aria-hidden="true">
        <div className="sonar">
          <span className="sonar-ring" />
          <span className="sonar-ring" />
          <span className="sonar-ring" />
          <span className="sonar-cross h" />
          <span className="sonar-cross v" />
          <span className="sonar-blip" />
          <span className="sonar-blip" data-tone="sonar" />
          <span className="sonar-blip" />
          <span className="sonar-label">BARRIDO 10×10</span>
        </div>
      </div>
    </section>
  );
}
