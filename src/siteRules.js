/**
 * Rules about sites shared by the game, the editor and the editor's server
 * code, so they can never disagree. tools/checkpoint.py follows the same rules.
 */

/**
 * What stops a site from being played, in plain words. Empty means it's ready.
 * imageExists(path) is optional; without it, photo files aren't checked.
 */
export function siteProblems(site, imageExists) {
  const problems = [];
  if (!site.title || !String(site.title).trim()) problems.push("It has no title.");
  if (!Number.isFinite(site.lat) || !Number.isFinite(site.lng))
    problems.push("It has no location on the map.");
  if (!site.thenImage) problems.push("It has no old photo.");
  if (imageExists) {
    for (const field of ["thenImage", "nowImage"]) {
      const path = site[field];
      if (path && !/^https?:\/\//i.test(path) && !imageExists(path))
        problems.push(`The photo ${path} is missing.`);
    }
  }
  return problems;
}

export function isPlayable(site, imageExists) {
  return siteProblems(site, imageExists).length === 0;
}

/** Split a draft into the sites that go into a checkpoint and those held back. */
export function splitForPublishing(sites, imageExists) {
  const ready = [];
  const heldBack = [];
  for (const site of sites) {
    const problems = siteProblems(site, imageExists);
    if (problems.length) heldBack.push({ site, problems });
    else ready.push(site);
  }
  return { ready, heldBack };
}

/** JSON with keys sorted and empty values dropped, so field order never counts as a change. */
function canonical(value) {
  if (Array.isArray(value)) return `[${value.map(canonical).join(",")}]`;
  if (value && typeof value === "object") {
    const keys = Object.keys(value)
      .filter((k) => value[k] !== null && value[k] !== undefined && value[k] !== "")
      .filter((k) => !(Array.isArray(value[k]) && value[k].length === 0))
      .sort();
    return `{${keys.map((k) => `${JSON.stringify(k)}:${canonical(value[k])}`).join(",")}}`;
  }
  return JSON.stringify(value);
}

function siteName(site) {
  return site.shortTitle || site.title || "New site";
}

/**
 * What changed between two site lists, matched by id:
 * { added: [names], removed: [names], changed: [names], reordered: bool }
 */
export function describeChanges(before, after) {
  const beforeById = new Map((before || []).map((s) => [s.id, s]));
  const afterById = new Map((after || []).map((s) => [s.id, s]));
  const added = after.filter((s) => !beforeById.has(s.id)).map(siteName);
  const removed = (before || []).filter((s) => !afterById.has(s.id)).map(siteName);
  const changed = after
    .filter((s) => beforeById.has(s.id))
    .filter((s) => canonical(s) !== canonical(beforeById.get(s.id)))
    .map(siteName);
  const commonBefore = (before || []).map((s) => s.id).filter((id) => afterById.has(id));
  const commonAfter = after.map((s) => s.id).filter((id) => beforeById.has(id));
  const reordered = commonBefore.join(",") !== commonAfter.join(",");
  return { added, removed, changed, reordered };
}

export function hasChanges(c) {
  return c.added.length + c.removed.length + c.changed.length > 0 || c.reordered;
}

/** Today's date where the Historical Society is, as YYYY-MM-DD. */
export function todayInHershey(now = new Date()) {
  return new Intl.DateTimeFormat("en-CA", {
    timeZone: "America/New_York",
    year: "numeric",
    month: "2-digit",
    day: "2-digit",
  }).format(now);
}

export function slugify(text) {
  const slug = String(text || "")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "")
    .slice(0, 50)
    .replace(/-+$/, "");
  return slug || "checkpoint";
}

/** A new checkpoint id like 2026-12-01-holiday-tour, unique among existing ids. */
export function newCheckpointId(name, existingIds, today = todayInHershey()) {
  const base = `${today}-${slugify(name)}`;
  const taken = new Set(existingIds);
  let id = base;
  for (let n = 2; taken.has(id); n++) id = `${base}-${n}`;
  return id;
}

/** The address Google Maps uses for a pin, filled in when a location is set. */
export function googleMapUrlFor(lat, lng) {
  return `https://www.google.com/maps/search/?api=1&query=${lat}%2C${lng}`;
}

export function isAutoMapUrl(url) {
  return !url || /^https:\/\/www\.google\.com\/maps\/search\/\?api=1&query=-?[\d.]+%2C-?[\d.]+$/.test(url);
}

/** Checkpoint files and the index are written with two-space indents, like tools/checkpoint.py. */
export function toJsonText(value) {
  return JSON.stringify(value, null, 2) + "\n";
}
