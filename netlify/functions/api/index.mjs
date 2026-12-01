// Netlify runs this for every /api/... request. See routes.mjs for what each
// one does, and EDITOR-SETUP.md for the settings below.
import { parseAccounts } from "./auth.mjs";
import { handleApi } from "./routes.mjs";
import { GitHubStore } from "./stores.mjs";

export default async (request) => {
  if (!process.env.GITHUB_TOKEN) {
    return Response.json(
      { error: "The editor isn't set up yet. Its Netlify settings need GITHUB_TOKEN (see EDITOR-SETUP.md)." },
      { status: 500 },
    );
  }
  const store = new GitHubStore({
    token: process.env.GITHUB_TOKEN,
    repo: process.env.GITHUB_REPO || "HersheyHistory/HersheyHistory.github.io",
    branch: process.env.GITHUB_BRANCH || "master",
  });
  let accounts;
  try {
    accounts = parseAccounts(process.env.EDITOR_ACCOUNTS);
  } catch {
    accounts = new Map();
  }
  return handleApi(request, {
    store,
    accounts,
    sessionSecret: process.env.SESSION_SECRET,
    secureCookies: true,
  });
};

export const config = { path: "/api/*" };
