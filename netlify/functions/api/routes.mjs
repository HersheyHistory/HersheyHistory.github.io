// The editor's server code: every /api/... request lands here, both on
// Netlify (index.mjs) and in the local dev server (vite.config.js).
import {
  clearSessionCookie,
  makeSessionCookie,
  sessionName,
  verifyPassword,
} from "./auth.mjs";
import { ConflictError, blobVersion } from "./stores.mjs";
import {
  describeChanges,
  hasChanges,
  newCheckpointId,
  slugify,
  splitForPublishing,
  todayInHershey,
  toJsonText,
} from "../../../src/siteRules.js";

const DRAFT = "public/landmarks.json";
const INDEX = "public/content/checkpoints.json";
const CHECKPOINTS = "public/content/checkpoints";
const IMAGES = "public/images";
const CHECKPOINT_ID = /^[a-z0-9]+(?:-[a-z0-9]+)*$/;
const IMAGE_PATH = /^images\/[A-Za-z0-9][A-Za-z0-9._-]*$/;
const MAX_PHOTO_BYTES = 5 * 1024 * 1024;
const MAX_TEXT = 20000;

// The fields a site may carry, and what each must be. Anything else is dropped.
const FIELDS = {
  id: "int",
  title: "text",
  shortTitle: "text",
  photoYear: "year",
  nowYear: "year",
  yearScoring: "text",
  pointsPerMile: "number",
  lat: "number",
  lng: "number",
  hint: "text",
  history: "text",
  historicLabel: "text",
  modernLabel: "text",
  thenImage: "image",
  nowImage: "image",
  fullHistory: "text",
  archiveLinks: "links",
  googleMapUrl: "url",
  thenFocus: "focus",
  nowFocus: "focus",
};

class BadRequest extends Error {}

function json(status, data, headers = {}) {
  return new Response(JSON.stringify(data), {
    status,
    headers: { "Content-Type": "application/json", "Cache-Control": "no-store", ...headers },
  });
}

const isUrl = (v) => typeof v === "string" && /^https?:\/\/\S+$/i.test(v) && v.length <= 4000;

/** A clean copy of the site list, or BadRequest naming what's wrong. */
export function cleanSites(sites) {
  if (!Array.isArray(sites)) throw new BadRequest("The site list is missing.");
  if (sites.length > 300) throw new BadRequest("That's more sites than the editor allows.");
  const ids = new Set();
  return sites.map((site, n) => {
    if (!site || typeof site !== "object") throw new BadRequest(`Site ${n + 1} is not readable.`);
    const out = {};
    for (const [field, kind] of Object.entries(FIELDS)) {
      const v = site[field];
      if (v === undefined || v === null || v === "") continue;
      const bad = () => new BadRequest(`Site ${n + 1}: ${field} is not valid.`);
      switch (kind) {
        case "int":
          if (!Number.isInteger(v)) throw bad();
          break;
        case "year":
          if (!Number.isInteger(v) || v < 1000 || v > 2999) throw bad();
          break;
        case "number":
          if (!Number.isFinite(v)) throw bad();
          break;
        case "text":
          if (typeof v !== "string" || v.length > MAX_TEXT) throw bad();
          break;
        case "image":
          if (typeof v !== "string" || !(IMAGE_PATH.test(v) || isUrl(v))) throw bad();
          break;
        case "url":
          if (!isUrl(v)) throw bad();
          break;
        case "links":
          if (
            !Array.isArray(v) ||
            !v.every((l) => l && typeof l.label === "string" && l.label.length <= 500 && isUrl(l.url))
          )
            throw bad();
          out[field] = v.map((l) => ({ label: l.label, url: l.url }));
          continue;
        case "focus":
          if (!v || !(v.x >= 0 && v.x <= 1 && v.y >= 0 && v.y <= 1)) throw bad();
          out[field] = { x: v.x, y: v.y };
          continue;
      }
      out[field] = v;
    }
    if (!Number.isInteger(out.id)) throw new BadRequest(`Site ${n + 1} has no id.`);
    if (ids.has(out.id)) throw new BadRequest(`Two sites share id ${out.id}.`);
    ids.add(out.id);
    if (!out.archiveLinks) out.archiveLinks = [];
    return out;
  });
}

function photoType(buf) {
  if (buf[0] === 0xff && buf[1] === 0xd8 && buf[2] === 0xff) return "jpg";
  if (buf.slice(0, 8).equals(Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]))) return "png";
  return null;
}

function authorFor(name) {
  return { name, email: `${slugify(name)}@editor.hersheyhistory.invalid`, date: new Date().toISOString() };
}

async function readJson(store, path, fallback) {
  const file = await store.read(path);
  return file ? { data: JSON.parse(file.text), version: file.version } : { data: fallback, version: null };
}

async function loadIndex(store) {
  const { data, version } = await readJson(store, INDEX, { checkpoints: [] });
  return { checkpoints: Array.isArray(data.checkpoints) ? data.checkpoints : [], version };
}

async function loadCheckpointSites(store, id) {
  if (!CHECKPOINT_ID.test(id)) return null;
  const file = await store.read(`${CHECKPOINTS}/${id}.json`);
  return file ? JSON.parse(file.text) : null;
}

async function imageChecker(store) {
  const names = new Set(await store.listDir(IMAGES));
  return (path) => path.startsWith("images/") && names.has(path.slice("images/".length));
}

/**
 * env: { store, accounts (Map from parseAccounts), sessionSecret, secureCookies }
 */
export async function handleApi(request, env) {
  const url = new URL(request.url);
  const route = `${request.method} ${url.pathname.replace(/\/+$/, "")}`;
  const { store, accounts, sessionSecret, secureCookies } = env;

  if (!sessionSecret || accounts.size === 0) {
    return json(500, {
      error:
        "The editor isn't set up yet. Its Netlify settings need SESSION_SECRET and EDITOR_ACCOUNTS (see EDITOR-SETUP.md).",
    });
  }

  // Changes must come from the editor page itself: JSON, from this site.
  if (request.method !== "GET") {
    const type = request.headers.get("content-type") || "";
    const origin = request.headers.get("origin");
    if (!type.startsWith("application/json") || (origin && origin !== url.origin)) {
      return json(403, { error: "That request didn't come from the editor." });
    }
  }

  try {
    if (route === "POST /api/login") {
      const { name, password } = await request.json();
      const account = accounts.get(String(name || "").trim().toLowerCase());
      if (!account || !verifyPassword(password, account.hash)) {
        await new Promise((r) => setTimeout(r, 1000)); // slow down guessing
        return json(401, { error: "That name and password don't match. Check them and try again." });
      }
      return json(200, { name: account.name }, {
        "Set-Cookie": makeSessionCookie(account.name, sessionSecret, { secure: secureCookies }),
      });
    }

    if (route === "POST /api/logout") {
      return json(200, {}, { "Set-Cookie": clearSessionCookie({ secure: secureCookies }) });
    }

    // Everything below needs a signed-in volunteer who still has an account.
    const signedIn = sessionName(request, sessionSecret);
    const account = signedIn && accounts.get(signedIn.toLowerCase());
    if (!account) return json(401, { error: "Please sign in." });
    const editor = account.name;

    if (route === "GET /api/session") return json(200, { name: editor });

    if (route === "GET /api/draft") {
      const commit = await store.head();
      const draft = await store.read(DRAFT);
      const { checkpoints } = await loadIndex(store);
      const newest = checkpoints.length ? await loadCheckpointSites(store, checkpoints[0].id) : null;
      return json(200, {
        sites: JSON.parse(draft.text),
        version: draft.version,
        photoBase: store.photoBase(commit),
        images: await store.listDir(IMAGES),
        checkpoints,
        newestSites: newest,
      });
    }

    if (route === "PUT /api/draft") {
      const { sites, version, summary } = await request.json();
      const clean = cleanSites(sites);
      const text = toJsonText(clean);
      const message = `Editor: ${String(summary || "Edit the draft").slice(0, 200)}\n\nSaved by ${editor} with the site editor.`;
      const { commit } = await store.commit({
        files: [{ path: DRAFT, text }],
        message,
        author: authorFor(editor),
        expect: { [DRAFT]: version },
      });
      return json(200, { version: blobVersion(text), photoBase: store.photoBase(commit) });
    }

    if (route === "POST /api/photos") {
      const { name, data } = await request.json();
      const buf = Buffer.from(String(data || ""), "base64");
      const ext = photoType(buf);
      if (!ext) throw new BadRequest("That file isn't a JPEG or PNG photo.");
      if (buf.length > MAX_PHOTO_BYTES) throw new BadRequest("That photo is too large, even after shrinking.");
      const suffix = Math.random().toString(36).slice(2, 6);
      const file = `${slugify(name).slice(0, 40)}-${todayInHershey()}-${suffix}.${ext}`;
      const { commit } = await store.commit({
        files: [{ path: `${IMAGES}/${file}`, base64: buf.toString("base64") }],
        message: `Editor: add photo ${file}\n\nUploaded by ${editor} with the site editor.`,
        author: authorFor(editor),
        expect: { [`${IMAGES}/${file}`]: null },
      });
      return json(200, { path: `images/${file}`, photoBase: store.photoBase(commit) });
    }

    if (route === "GET /api/checkpoint") {
      const sites = await loadCheckpointSites(store, url.searchParams.get("id") || "");
      return sites ? json(200, { sites }) : json(404, { error: "That checkpoint wasn't found." });
    }

    if (route === "POST /api/publish") {
      const body = await request.json();
      const name = String(body.name || "").trim().slice(0, 80);
      const note = String(body.note || "").trim().slice(0, 500);
      if (!name) throw new BadRequest("Give this set of sites a name before publishing.");

      const draft = await store.read(DRAFT);
      const { checkpoints, version: indexVersion } = await loadIndex(store);
      const { ready, heldBack } = splitForPublishing(JSON.parse(draft.text), await imageChecker(store));
      if (ready.length === 0) throw new BadRequest("No site is finished yet, so there is nothing to publish.");

      const newest = checkpoints.length ? await loadCheckpointSites(store, checkpoints[0].id) : null;
      if (newest && !hasChanges(describeChanges(newest, ready))) {
        throw new BadRequest(`Nothing has changed since “${checkpoints[0].name}” was published.`);
      }

      const id = newCheckpointId(name, checkpoints.map((c) => c.id));
      const entry = { id, name, publishedAt: todayInHershey(), siteCount: ready.length };
      if (note) entry.note = note;
      entry.publishedBy = editor;

      await store.commit({
        files: [
          { path: `${CHECKPOINTS}/${id}.json`, text: toJsonText(ready) },
          { path: INDEX, text: toJsonText({ checkpoints: [entry, ...checkpoints] }) },
        ],
        message: `Publish checkpoint “${name}”\n\nPublished by ${editor} with the site editor.`,
        author: authorFor(editor),
        expect: { [DRAFT]: draft.version, [INDEX]: indexVersion },
      });
      return json(200, {
        checkpoint: entry,
        heldBack: heldBack.map(({ site }) => site.shortTitle || site.title || "New site"),
      });
    }

    return json(404, { error: "Not found." });
  } catch (err) {
    if (err instanceof BadRequest) return json(400, { error: err.message });
    if (err instanceof ConflictError) {
      return json(409, {
        error: "Someone else saved changes while you were working. Reload to see them, then make your change again.",
      });
    }
    if (err instanceof SyntaxError) return json(400, { error: "The editor sent something unreadable." });
    console.error(err);
    return json(502, { error: `Saving to GitHub failed. Try again in a minute. (${err.message})` });
  }
}
