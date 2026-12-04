import { FREIGHTER_URL, friendbotUrl } from "./config";
import { IncompatibleContractError } from "./contract";

export type NoticeTone = "error" | "warning" | "info";

export type Notice = {
  tone: NoticeTone;
  title: string;
  detail: string;
  action?: { label: string; href: string };
};

type ContractRule = {
  /** Fragments matched against the decoded error, name or doc comment alike. */
  matches: string[];
  notice: (address?: string) => Notice;
};

/**
 * The contract returns typed `GameError` values. The SDK surfaces them as an
 * object carrying the doc comment, and older builds surface the variant name,
 * so both spellings are matched.
 */
const RULES: ContractRule[] = [
  {
    matches: ["noactivegame", "no live session"],
    notice: () => ({
      tone: "warning",
      title: "No hay partida activa",
      detail:
        "La sesión anterior caducó (vive en almacenamiento temporal) o todavía no empezaste una. Inicia una partida nueva.",
    }),
  },
  {
    matches: ["outofbounds", "outside the 10x10 board"],
    notice: () => ({
      tone: "error",
      title: "Disparo fuera del tablero",
      detail: "Las coordenadas válidas van de A1 a J10.",
    }),
  },
  {
    matches: ["repeatedshot", "already fired at during this session"],
    notice: () => ({
      tone: "warning",
      title: "Ya disparaste ahí",
      detail: "Elige una celda que todavía no tenga marca en el tablero.",
    }),
  },
  {
    matches: ["gamefinished", "already ended"],
    notice: () => ({
      tone: "info",
      title: "La partida ya terminó",
      detail: "Revisa el resultado o inicia una partida nueva para volver a jugar.",
    }),
  },
];

const DECLINED_PATTERN = /declin|denied|rejected|cancel|refus|not signed|closed the modal/i;
const MISSING_EXTENSION_PATTERN = /not connected|not allowed|freighter.*(missing|not found)|extension|not installed/i;
const NOT_FUNDED_PATTERN = /account not found|not funded|insufficient balance|insufficient_fee|op_no_account|underfunded/i;
const NETWORK_ERROR_PATTERN = /failed to fetch|networkerror|timeout|timed out|econnreset|429|503/i;
const SIMULATION_PATTERN = /simulation|host invocation failed|restore/i;

export function contractNotice(raw: string): Notice | null {
  const haystack = raw.toLowerCase();
  for (const rule of RULES) {
    if (rule.matches.some((fragment) => haystack.includes(fragment))) {
      return rule.notice();
    }
  }
  return null;
}

/** Everything the UI shows after a failed action funnels through here. */
export function describeError(error: unknown, address?: string): Notice {
  if (error instanceof IncompatibleContractError) {
    return {
      tone: "warning",
      title: "Contrato desactualizado en Testnet",
      detail:
        "La instancia desplegada corresponde a una versión anterior (v1) y no incluye los datos de barcos hundidos de la v2. Despliega el contrato v2 antes de firmar partidas.",
    };
  }

  const raw =
    error instanceof Error
      ? error.message
      : typeof error === "string"
        ? error
        : error &&
            typeof error === "object" &&
            "message" in error &&
            typeof error.message === "string"
          ? error.message
          : "";

  if (raw && DECLINED_PATTERN.test(raw)) {
    return {
      tone: "warning",
      title: "Cancelaste la firma",
      detail: "La wallet no firmó la transacción, así que no se envió nada a la red.",
    };
  }

  if (raw) {
    const contract = contractNotice(raw);
    if (contract) return contract;
  }

  if (raw && MISSING_EXTENSION_PATTERN.test(raw)) {
    return {
      tone: "error",
      title: "No se encontró la wallet seleccionada",
      detail:
        "Instala o desbloquea una wallet web compatible con Stellar (por ejemplo Freighter, Albedo, xBull o Lobstr) y vuelve a intentar.",
      action: { label: "Instalar Freighter", href: FREIGHTER_URL },
    };
  }

  if (raw && NOT_FUNDED_PATTERN.test(raw)) {
    return {
      tone: "error",
      title: "La cuenta no tiene fondos",
      detail:
        "Una cuenta sin XLM no puede pagar el fee de la red. Pídele lumens de prueba a Friendbot y vuelve a intentar.",
      ...(address ? { action: { label: "Pedir XLM a Friendbot", href: friendbotUrl(address) } } : {}),
    };
  }

  if (raw && NETWORK_ERROR_PATTERN.test(raw)) {
    return {
      tone: "error",
      title: "Testnet no respondió",
      detail: "El RPC público tardó demasiado o rechazó la conexión. Prueba de nuevo en unos segundos.",
    };
  }

  if (raw && SIMULATION_PATTERN.test(raw)) {
    return {
      tone: "error",
      title: "La simulación falló",
      detail: `La red no pudo ejecutar la transacción: ${raw}`,
    };
  }

  return {
    tone: "error",
    title: "Algo salió mal",
    detail: raw || "No pudimos completar la operación. Prueba de nuevo.",
  };
}
