import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import App from "./App";
import "./prototype/prototype.css";
import "./styles/game.css";

const container = document.getElementById("root");

if (!container) {
  throw new Error("Root container is missing");
}

createRoot(container).render(
  <StrictMode>
    <App />
  </StrictMode>,
);
