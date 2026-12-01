import { resolve } from "node:path";
import { defineConfig } from "vite";
import react from "@vitejs/plugin-react";

// A GitHub Pages project site lives in a subfolder (e.g. /hershey-02/), while
// a <owner>.github.io site (as now) and local dev serve it from the root. The
// Pages workflow sets VITE_BASE_PATH from GitHub's own answer; everything else
// falls through to "/".
const base = process.env.VITE_BASE_PATH || "/";

// The site editor needs the server code only Netlify runs, so GitHub Pages
// builds leave it out. Netlify sets NETLIFY=true while it builds.
const withEditor = process.env.NETLIFY === "true" || process.env.HHH_BUILD_EDITOR === "1";

/**
 * `npm run dev` answers the editor's /api/... requests itself, saving to the
 * files in this folder instead of GitHub. Sign in as "Volunteer" with the
 * password "history", unless EDITOR_ACCOUNTS is set.
 */
function localEditorApi() {
  let env;
  return {
    name: "hhh-local-editor-api",
    apply: "serve",
    async configureServer(server) {
      const { parseAccounts, hashPassword } = await import("./netlify/functions/api/auth.mjs");
      const { handleApi } = await import("./netlify/functions/api/routes.mjs");
      const { LocalStore } = await import("./netlify/functions/api/stores.mjs");
      const accounts = process.env.EDITOR_ACCOUNTS
        ? parseAccounts(process.env.EDITOR_ACCOUNTS)
        : parseAccounts(JSON.stringify({ Volunteer: hashPassword("history") }));
      env = {
        store: new LocalStore(__dirname),
        accounts,
        sessionSecret: process.env.SESSION_SECRET || "local-dev-only",
        secureCookies: false,
      };

      server.middlewares.use(async (req, res, next) => {
        if (!req.url.startsWith("/api/")) return next();
        const chunks = [];
        for await (const chunk of req) chunks.push(chunk);
        const headers = new Headers();
        for (const [key, value] of Object.entries(req.headers)) {
          if (value != null) headers.set(key, Array.isArray(value) ? value.join(", ") : value);
        }
        const request = new Request(`http://${req.headers.host}${req.url}`, {
          method: req.method,
          headers,
          body: req.method === "GET" || req.method === "HEAD" ? undefined : Buffer.concat(chunks),
        });
        const response = await handleApi(request, env);
        res.statusCode = response.status;
        response.headers.forEach((value, key) => res.setHeader(key, value));
        res.end(Buffer.from(await response.arrayBuffer()));
      });
    },
  };
}

export default defineConfig({
  base,
  plugins: [react(), localEditorApi()],
  build: {
    rollupOptions: {
      // The game, the page listing every published set of sites, and (on
      // Netlify) the site editor.
      input: {
        main: resolve(__dirname, "index.html"),
        checkpoints: resolve(__dirname, "checkpoints/index.html"),
        ...(withEditor ? { editor: resolve(__dirname, "editor/index.html") } : {}),
      },
    },
  },
});
