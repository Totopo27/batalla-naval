import { IconAnchor } from "./icons";

/** The wordmark, shared by the header and the footer. */
export function Brand() {
  return (
    <a className="brand" href="#inicio">
      <span className="brand-mark">
        <IconAnchor size={22} />
      </span>
      <span className="brand-text">
        <span className="brand-name">Batalla Naval</span>
        <span className="brand-sub">Stellar · Soroban</span>
      </span>
    </a>
  );
}
