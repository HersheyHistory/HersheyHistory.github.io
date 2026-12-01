/**
 * Where the game's content lives on GitHub. The editor saves here, and the
 * draft preview (?checkpoint=draft) reads the newest draft straight from here,
 * so a preview never waits for the site to rebuild.
 */
export const GITHUB_REPO = "HersheyHistory/HersheyHistory.github.io";
export const GITHUB_BRANCH = "master";

/** Base address for files in public/ as of one commit. Never cached stale. */
export function rawPublicBase(commit, repo = GITHUB_REPO) {
  return `https://raw.githubusercontent.com/${repo}/${commit}/public/`;
}
