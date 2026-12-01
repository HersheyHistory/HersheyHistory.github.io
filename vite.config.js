import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// A GitHub Pages project site lives in a subfolder (e.g. /hershey-02/), while
// a <owner>.github.io site (as now) and local dev serve it from the root. The
// Pages workflow sets VITE_BASE_PATH from GitHub's own answer; everything else
// falls through to "/".
const base = process.env.VITE_BASE_PATH || "/";

export default defineConfig({
  base,
  plugins: [react()],
  build: {
    rollupOptions: {
      // The game, and the page listing every published set of sites.
      input: {
        main: resolve(__dirname, "index.html"),
        checkpoints: resolve(__dirname, "checkpoints/index.html"),
      },
    },
  },
});
