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
    rolldownOptions: {
      output: {
        // The wallet and the Stellar SDK are the heaviest and least frequently
        // changed dependencies: keeping them in their own chunks means a game
        // UI tweak does not invalidate the code a returning player has cached.
        codeSplitting: {
          groups: [
            {
              name: "stellar",
              test: /node_modules[\\/](@stellar|@noble|@scure|bignumber|asn1|buffer)[\\/]/,
            },
            {
              name: "react",
              test: /node_modules[\\/](react|react-dom|scheduler)[\\/]/,
            },
          ],
        },
      },
    },
  },
  test: {
    environment: "node",
    include: ["src/**/*.test.ts"],
  },
});
