import { useEffect, useRef, useState } from "react";

import { CONTRACT_ID, EXPLORER_CONTRACT_URL, FREIGHTER_URL, NETWORK_LABEL } from "../lib/config";
import { shortAddress } from "../lib/format";
import { Brand } from "./Brand";
import { IconArrowUpRight, IconCheck, IconCopy } from "./icons";

function ContractAddress() {
  const [copied, setCopied] = useState(false);
  const timer = useRef<number | null>(null);

  useEffect(
    () => () => {
      if (timer.current !== null) window.clearTimeout(timer.current);
    },
    [],
  );

  const copy = async () => {
    try {
      await navigator.clipboard.writeText(CONTRACT_ID);
      setCopied(true);
      timer.current = window.setTimeout(() => setCopied(false), 1600);
    } catch {
      /* Clipboard is blocked in some browsers; the explorer link still works. */
    }
  };

  return (
    <div className="footer-contract">
      <span className="tiny muted">Contrato desplegado</span>
      <button type="button" className="address-copy" onClick={() => void copy()} title={CONTRACT_ID}>
        {shortAddress(CONTRACT_ID)}
        {copied ? <IconCheck size={13} /> : <IconCopy size={13} />}
      </button>
    </div>
  );
}

export function Footer() {
  return (
    <footer className="site-footer">
      <div className="container">
        <div className="footer-grid">
          <div className="footer-brand">
            <Brand />
            <p>
              Una batalla naval de 10×10 contra la flota oculta del contrato. Disparas desde el
              navegador, la red valida cada torpedo y el ranking queda en Stellar.
            </p>
            <ContractAddress />
          </div>

          <div className="footer-column">
            <h4>Juego</h4>
            <ul>
              <li>
                <a href="#juego">Tablero</a>
              </li>
              <li>
                <a href="#ranking">Ranking</a>
              </li>
              <li>
                <a href="#ttl">Cómo se usa el TTL</a>
              </li>
              <li>
                <a href="#como-jugar">Reglas y rangos</a>
              </li>
            </ul>
          </div>

          <div className="footer-column">
            <h4>Stellar</h4>
            <ul>
              <li>
                <a href={EXPLORER_CONTRACT_URL} target="_blank" rel="noreferrer">
                  Contrato en el explorador
                </a>
              </li>
              <li>
                <a href={FREIGHTER_URL} target="_blank" rel="noreferrer">
                  Freighter
                </a>
              </li>
              <li>
                <a
                  href="https://developers.stellar.org/docs/build/smart-contracts/overview"
                  target="_blank"
                  rel="noreferrer"
                >
                  Documentación Soroban
                </a>
              </li>
            </ul>
          </div>
        </div>

        <div className="footer-bottom">
          <span>
            Hecho para la batalla naval de Stellar · {NETWORK_LABEL}
          </span>
          <a
            className="address-copy"
            href={EXPLORER_CONTRACT_URL}
            target="_blank"
            rel="noreferrer"
          >
            {shortAddress(CONTRACT_ID)}
            <IconArrowUpRight size={13} />
          </a>
        </div>
      </div>
    </footer>
  );
}
