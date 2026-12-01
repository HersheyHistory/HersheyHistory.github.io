/**
 * Where the game's sites come from, and the player's saved progress.
 *
 * public/landmarks.json is the draft. Players get the newest checkpoint listed
 * in public/content/checkpoints.json, or the one named by ?checkpoint=<id>.
 * ?checkpoint=draft previews landmarks.json. With no checkpoints at all, the
 * game falls back to landmarks.json, as it worked before checkpoints existed.
 * tools/checkpoint.py creates checkpoints.
 */
import { assetUrl } from "./assetUrl.js";
import { GITHUB_BRANCH, GITHUB_REPO, rawPublicBase } from "./repo.js";
import { isPlayable } from "./siteRules.js";

export const DRAFT_ID = "draft";
const ID_PATTERN = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const PROGRESS_KEY = "hhh-progress-v1";

/** The checkpoint asked for in the address bar, or null. */
export function requestedCheckpointId() {
  return new URLSearchParams(window.location.search).get("checkpoint");
}

/** Address of the game playing one checkpoint; the newest plays at the plain address. */
export function playUrl(id, { newest = false } = {}) {
  const base = import.meta.env.BASE_URL;
  return newest ? base : `${base}?checkpoint=${encodeURIComponent(id)}`;
}

export function checkpointsPageUrl() {
  return `${import.meta.env.BASE_URL}checkpoints/`;
}

/** All checkpoints, newest first. Empty if none have been published. */
export async function loadCheckpointIndex() {
  try {
    const res = await fetch(assetUrl("content/checkpoints.json"), { cache: "no-cache" });
    if (!res.ok) return [];
    const data = await res.json();
    return Array.isArray(data.checkpoints) ? data.checkpoints : [];
  } catch {
    return [];
  }
}

/** The site list for one checkpoint (or the draft). Throws if unavailable. */
export async function loadSites(id) {
  if (id === DRAFT_ID) return loadDraft();
  if (!ID_PATTERN.test(id)) throw Error("Not a checkpoint name");
  return fetchSiteList(assetUrl(`content/checkpoints/${id}.json`));
}

async function fetchSiteList(url) {
  const res = await fetch(url, { cache: "no-cache" });
  if (!res.ok) throw Error(`Unable to load ${url}`);
  const data = await res.json();
  if (!Array.isArray(data) || data.length === 0) throw Error("Site list is empty");
  return data;
}

/**
 * The draft as the editor last saved it. Read straight from GitHub, with
 * photos from the same commit, so a preview never waits for a rebuild. Falls
 * back to this site's own copy (always, under npm run dev). Unfinished sites
 * are left out, as they would be from a published checkpoint.
 */
async function loadDraft() {
  let sites = null;
  if (!import.meta.env.DEV) {
    try {
      const res = await fetch(
        `https://api.github.com/repos/${GITHUB_REPO}/commits/${GITHUB_BRANCH}`,
        { headers: { Accept: "application/vnd.github.sha" }, cache: "no-store" },
      );
      if (!res.ok) throw Error("no commit");
      const base = rawPublicBase((await res.text()).trim());
      sites = (await fetchSiteList(`${base}landmarks.json`)).map((site) => ({
        ...site,
        thenImage: site.thenImage && new URL(site.thenImage, base).href,
        nowImage: site.nowImage && new URL(site.nowImage, base).href,
      }));
    } catch {
      sites = null;
    }
  }
  if (!sites) sites = await fetchSiteList(assetUrl("landmarks.json"));
  const playable = sites.filter((site) => isPlayable(site));
  if (playable.length === 0) throw Error("No finished sites in the draft");
  return playable;
}

/** Saved progress on this device: { checkpointId, scores, distances, savedAt } or null. */
export function readProgress() {
  try {
    const saved = JSON.parse(window.localStorage.getItem(PROGRESS_KEY) || "null");
    if (
      !saved ||
      typeof saved.checkpointId !== "string" ||
      !Array.isArray(saved.scores) ||
      !Array.isArray(saved.distances) ||
      saved.scores.length === 0
    )
      return null;
    return saved;
  } catch {
    return null;
  }
}

export function writeProgress(checkpointId, scores, distances) {
  try {
    window.localStorage.setItem(
      PROGRESS_KEY,
      JSON.stringify({ checkpointId, scores, distances, savedAt: new Date().toISOString() }),
    );
  } catch {
    // Private browsing or storage turned off: the game still plays, it just can't resume.
  }
}

export function clearProgress() {
  try {
    window.localStorage.removeItem(PROGRESS_KEY);
  } catch {
    // see writeProgress
  }
}

/** "December 1, 2026" from "2026-12-01", without time-zone drift. */
export function formatDate(isoDate) {
  const [y, m, d] = (isoDate || "").split("-").map(Number);
  if (!y || !m || !d) return isoDate || "";
  return new Date(y, m - 1, d).toLocaleDateString("en-US", {
    year: "numeric",
    month: "long",
    day: "numeric",
  });
}
