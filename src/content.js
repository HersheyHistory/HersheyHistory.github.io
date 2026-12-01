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
  if (id !== DRAFT_ID && !ID_PATTERN.test(id)) throw Error("Not a checkpoint name");
  const path =
    id === DRAFT_ID ? "landmarks.json" : `content/checkpoints/${id}.json`;
  const res = await fetch(assetUrl(path), { cache: "no-cache" });
  if (!res.ok) throw Error(`Unable to load ${path}`);
  const data = await res.json();
  if (!Array.isArray(data) || data.length === 0) throw Error("Site list is empty");
  return data;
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
