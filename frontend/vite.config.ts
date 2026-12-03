import { defineConfig } from "vitest/config";
import react from "@vitejs/plugin-react";

// GitHub Pages serves the app from `/<repo>/`, so the base path is injected at
// build time. Local dev and preview fall back to the repository name.
const base = process.env.VITE_BASE_PATH ?? "/batalla-naval/";

export default defineConfig({
  base,
  plugins: [react()],
  build: {
    target: "es2022",
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
