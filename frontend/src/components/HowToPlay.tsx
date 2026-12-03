import { FLEET_CELLS, FLEET_SIZES, RANK_TIERS } from "../lib/battleship";
import { IconCrosshair, IconShip, IconTrophy, IconWallet } from "./icons";

const stepsFor = (maxShots: number) => [
  {
    icon: IconWallet,
    title: "Conecta Freighter",
    text: "Tu wallet firma cada movimiento. El contrato es el árbitro: no hay servidor que pueda mover la flota por ti.",
  },
  {
    icon: IconShip,
    title: "Inicia la partida",
    text: `El contrato coloca ${FLEET_SIZES.length} naves ocultas (${FLEET_CELLS} celdas) y te entrega ${maxShots} torpedos.`,
  },
  {
    icon: IconCrosshair,
    title: "Dispara coordenadas",
    text: "Toca una celda de la A1 a la J10. La respuesta es agua, impacto o barco hundido, y queda escrita en la cadena.",
  },
  {
    icon: IconTrophy,
    title: "Gana el rango",
    text: "Hunde la flota antes de quedarte sin torpedos. Cuantos menos gastes, mejor puesto en el ranking.",
  },
];

const RANK_NOTES: Record<string, string> = {
  Almirante: "Precisión de escuela naval",
  Capitán: "Mando firme y pocos torpedos",
  Teniente: "Misión cumplida con margen",
  Grumete: "Victoria ajustada, pero victoria",
  Superviviente: "La flota cayó por los pelos",
};

const RANK_ACCENT: Record<string, string | undefined> = {
  Almirante: "amber",
  Capitán: "amber",
  Grumete: "danger",
  Superviviente: "danger",
};

type HowToPlayProps = {
  maxShots: number;
};

export function HowToPlay({ maxShots }: HowToPlayProps) {
  const steps = stepsFor(maxShots);
  return (
    <section className="section" id="como-jugar" aria-labelledby="howto-title">
      <div className="section-head">
        <div className="section-head-copy">
          <h2 className="section-title" id="howto-title">
            Cómo se juega
          </h2>
          <p className="section-lead">
            Cuatro pasos y una regla: hundir la flota oculta antes de gastar los {maxShots} torpedos.
            Después, el contrato cuenta la verdad y firma tu marca.
          </p>
        </div>
      </div>

      <div className="howto-grid">
        {steps.map((step, index) => {
          const Icon = step.icon;
          return (
            <article key={step.title} className="step-card">
              <span className="step-index">{String(index + 1).padStart(2, "0")}</span>
              <h4>
                <Icon size={15} /> {step.title}
              </h4>
              <p>{step.text}</p>
            </article>
          );
        })}
      </div>

      <div className="rank-table">
        {RANK_TIERS.map((tier, index) => (
          <div
            key={tier.name}
            className="rank-row"
            data-accent={RANK_ACCENT[tier.name]}
          >
            <span className="rank-medal">{String(index + 1).padStart(2, "0")}</span>
            <span className="rank-name">
              <strong>{tier.name}</strong>
              <span>{RANK_NOTES[tier.name]}</span>
            </span>
            <span className="rank-threshold">
              {Number.isFinite(tier.max) ? `≤ ${tier.max} disparos` : "56 o más"}
            </span>
          </div>
        ))}
      </div>

      <p className="tiny muted rank-foot">
        La flota solo se revela cuando la partida termina: mientras juegas, el contrato no te dice
        dónde están las naves que siguen a flote.
      </p>
    </section>
  );
}
