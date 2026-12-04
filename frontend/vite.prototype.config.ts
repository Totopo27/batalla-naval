import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

export default defineConfig({
  base: process.env.VITE_BASE_PATH ?? "/batalla-naval/",
  plugins: [react()],
  build: {
    target: "es2022",
    outDir: "dist-prototype",
    rolldownOptions: { input: "prototype.html" },
  },
});
