import { StrictMode } from "react";
import { createRoot } from "react-dom/client";

import { Prototype } from "./Prototype";
import "./prototype.css";

const container = document.getElementById("root");
if (!container) throw new Error("Prototype root is missing");

createRoot(container).render(
  <StrictMode>
    <Prototype />
  </StrictMode>,
);
