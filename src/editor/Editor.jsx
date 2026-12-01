// The site editor: sign in, change the draft (saved as you go), preview it,
// and publish it as a checkpoint players get.
import { useCallback, useEffect, useMemo, useRef, useState } from "react";
import { api } from "./api.js";
import { preparePhoto } from "./photos.js";
import SiteForm from "./SiteForm.jsx";
import { Button, Card, Field, Notice, Pill } from "./ui.jsx";
import { describeChanges, hasChanges, siteProblems, splitForPublishing } from "../siteRules.js";
import { formatDate } from "../content.js";

const SAVE_DELAY_MS = 1500;
const isUrl = (v) => typeof v === "string" && /^https?:\/\/\S+$/i.test(v);

/** The draft as the server accepts it: no empty fields, no half-typed links. */
function toSavable(sites) {
  return sites.map((site) => {
    const out = {};
    for (const [key, value] of Object.entries(site)) {
      if (value === null || value === undefined || value === "") continue;
      out[key] = value;
    }
    out.archiveLinks = (site.archiveLinks || []).filter((l) => l.label && l.label.trim() && isUrl(l.url));
    if (out.googleMapUrl && !isUrl(out.googleMapUrl)) delete out.googleMapUrl;
    return out;
  });
}

function readView() {
  const hash = window.location.hash.replace(/^#/, "");
  const m = hash.match(/^site-(\d+)$/);
  if (m) return { name: "site", id: Number(m[1]) };
  if (hash === "publish" || hash === "history") return { name: hash };
  return { name: "list" };
}

function go(hash) {
  window.location.hash = hash;
}

function siteName(site) {
  return site.shortTitle || site.title || "New site";
}

// ---------------------------------------------------------------- sign in

function SignIn({ onSignedIn }) {
  const [name, setName] = useState("");
  const [password, setPassword] = useState("");
  const [error, setError] = useState(null);
  const [busy, setBusy] = useState(false);

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const { name: signedIn } = await api.login(name, password);
      onSignedIn(signedIn);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <Card className="mx-auto mt-6 max-w-md">
      <form onSubmit={submit} className="grid gap-4">
        <h2 className="text-[26px] font-black leading-tight">Sign in to edit the sites</h2>
        <Field label="Your name" id="signin-name">
          <input
            id="signin-name"
            autoComplete="username"
            className="w-full rounded-xl border-2 border-[#d4a574]/60 bg-[#fffdf8] px-3.5 py-2.5 text-[17px]"
            value={name}
            onChange={(e) => setName(e.target.value)}
          />
        </Field>
        <Field label="Password" id="signin-password">
          <input
            id="signin-password"
            type="password"
            autoComplete="current-password"
            className="w-full rounded-xl border-2 border-[#d4a574]/60 bg-[#fffdf8] px-3.5 py-2.5 text-[17px]"
            value={password}
            onChange={(e) => setPassword(e.target.value)}
          />
        </Field>
        {error && <Notice tone="error">{error}</Notice>}
        <Button kind="primary" type="submit" disabled={busy || !name || !password}>
          {busy ? "Signing in…" : "Sign in"}
        </Button>
      </form>
    </Card>
  );
}

// ------------------------------------------------------------- site list

function SiteList({ sites, imageExists, photoUrl, changes, newest, onAdd, onMove, onRemove }) {
  const [confirming, setConfirming] = useState(null);
  return (
    <div className="grid gap-5">
      <div>
        <h2 className="text-[28px] md:text-[34px] font-black leading-tight">Sites in the draft</h2>
        <p className="mt-2 max-w-[62ch] text-[16px] leading-relaxed text-[#3c2415]/75">
          Players play these in this order. Changes are saved as you go, but players don't see
          them until you <b>publish</b>.
        </p>
      </div>

      <Notice tone={hasChanges(changes) ? "warn" : "info"}>
        {newest ? (
          <>
            Players are playing <b>“{newest.name}”</b>, published {formatDate(newest.publishedAt)}.{" "}
          </>
        ) : (
          "Nothing has been published yet. "
        )}
        {hasChanges(changes) ? (
          <>
            Your draft has changes they can't see yet. <a href="#publish" className="font-bold underline">Publish them</a> when you're ready.
          </>
        ) : (
          "The finished sites in your draft match what they see."
        )}
      </Notice>

      <ol className="grid gap-3">
        {sites.map((site, i) => {
          const problems = siteProblems(site, imageExists);
          return (
            <li key={site.id}>
              <Card className="flex flex-wrap items-center gap-4 !p-4">
                <div className="grid h-20 w-28 shrink-0 place-items-center overflow-hidden rounded-lg bg-[#efe0c6] text-[13px] text-[#3c2415]/50">
                  {site.thenImage ? (
                    <img src={photoUrl(site.thenImage)} alt="" className="h-full w-full object-cover sepia" />
                  ) : (
                    "No photo"
                  )}
                </div>
                <div className="min-w-0 flex-1">
                  <div className="text-[13px] font-bold tracking-wide text-[#8b5a2b]">SITE {i + 1}</div>
                  <div className="text-[19px] font-black leading-tight">{site.title || "New site"}</div>
                  <div className="mt-1">
                    {problems.length ? (
                      <Pill tone="todo">Not finished: {problems[0].replace(/\.$/, "").toLowerCase()}</Pill>
                    ) : (
                      <Pill tone="ready">Ready to play</Pill>
                    )}
                  </div>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <Button kind="primary" onClick={() => go(`site-${site.id}`)}>
                    Edit
                  </Button>
                  <Button aria-label={`Move ${siteName(site)} earlier`} disabled={i === 0} onClick={() => onMove(i, -1)}>
                    ↑
                  </Button>
                  <Button
                    aria-label={`Move ${siteName(site)} later`}
                    disabled={i === sites.length - 1}
                    onClick={() => onMove(i, 1)}
                  >
                    ↓
                  </Button>
                  <Button kind="quiet" onClick={() => setConfirming(site.id)}>
                    Remove
                  </Button>
                </div>
                {confirming === site.id && (
                  <div className="basis-full">
                    <Notice tone="warn">
                      Remove <b>{site.title || "this site"}</b> from the draft? Published sets of sites
                      keep it, so you can load one of them back later if you change your mind.
                      <div className="mt-3 flex flex-wrap gap-2">
                        <Button kind="danger" onClick={() => onRemove(site.id)}>
                          Yes, remove it
                        </Button>
                        <Button onClick={() => setConfirming(null)}>Keep it</Button>
                      </div>
                    </Notice>
                  </div>
                )}
              </Card>
            </li>
          );
        })}
      </ol>

      <div>
        <Button kind="primary" onClick={onAdd}>
          + Add a site
        </Button>
      </div>
    </div>
  );
}

// --------------------------------------------------------------- publish

function Publish({ sites, imageExists, newest, newestSites, saveState, onPublished }) {
  const [name, setName] = useState("");
  const [note, setNote] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);
  const [done, setDone] = useState(null);
  const { ready, heldBack } = splitForPublishing(sites, imageExists);
  const changes = describeChanges(newestSites || [], ready);
  const unchanged = newestSites && !hasChanges(changes);

  if (done) {
    return (
      <div className="grid gap-5">
        <h2 className="text-[28px] md:text-[34px] font-black leading-tight">Published</h2>
        <Notice tone="good">
          <b>“{done.checkpoint.name}”</b> is published with {done.checkpoint.siteCount} sites. Players
          will get it in about two minutes, once the website has rebuilt.
          {done.heldBack.length > 0 && <> Left out because they aren't finished: {done.heldBack.join(", ")}.</>}
        </Notice>
        <div>
          <Button kind="primary" onClick={() => go("")}>
            Back to the sites
          </Button>
        </div>
      </div>
    );
  }

  const submit = async (e) => {
    e.preventDefault();
    setBusy(true);
    setError(null);
    try {
      const result = await api.publish(name, note);
      setDone(result);
      onPublished(result.checkpoint, ready);
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  const list = (items) => items.join(", ");

  return (
    <form onSubmit={submit} className="grid gap-5">
      <div>
        <Button kind="quiet" onClick={() => go("")} className="-ml-3">
          ← All sites
        </Button>
        <h2 className="mt-1 text-[28px] md:text-[34px] font-black leading-tight">Publish to players</h2>
        <p className="mt-2 max-w-[62ch] text-[16px] leading-relaxed text-[#3c2415]/75">
          Publishing saves the finished sites as a new set that everyone gets at the game's usual
          address. Earlier sets stay playable, so nothing is lost.
        </p>
      </div>

      <Card className="grid gap-3 text-[16px] leading-relaxed">
        <div>
          <b>{ready.length} sites will be in the game:</b> {list(ready.map(siteName)) || "none"}.
        </div>
        {heldBack.length > 0 && (
          <div>
            <b>Left out because they aren't finished:</b> {list(heldBack.map(({ site }) => siteName(site)))}.
          </div>
        )}
        {newest && (
          <div>
            <b>Compared with “{newest.name}”:</b>{" "}
            {unchanged
              ? "nothing has changed."
              : [
                  changes.added.length && `added ${list(changes.added)}`,
                  changes.removed.length && `removed ${list(changes.removed)}`,
                  changes.changed.length && `changed ${list(changes.changed)}`,
                  changes.reordered && "changed the order",
                ]
                  .filter(Boolean)
                  .join("; ") + "."}
          </div>
        )}
      </Card>

      {unchanged ? (
        <Notice>There's nothing new to publish. Make a change first.</Notice>
      ) : ready.length === 0 ? (
        <Notice tone="warn">No site is finished yet, so there's nothing to publish.</Notice>
      ) : (
        <Card className="grid gap-4">
          <Field
            label="Name for this set of sites"
            help='Players see this on the list of sets, e.g. "Holiday tour 2026".'
            id="publish-name"
          >
            <input
              id="publish-name"
              maxLength={80}
              className="w-full rounded-xl border-2 border-[#d4a574]/60 bg-[#fffdf8] px-3.5 py-2.5 text-[17px]"
              value={name}
              onChange={(e) => setName(e.target.value)}
            />
          </Field>
          <Field label="Note (optional)" help="One line about what's new. Players see it too." id="publish-note">
            <input
              id="publish-note"
              maxLength={500}
              className="w-full rounded-xl border-2 border-[#d4a574]/60 bg-[#fffdf8] px-3.5 py-2.5 text-[17px]"
              value={note}
              onChange={(e) => setNote(e.target.value)}
            />
          </Field>
          {saveState !== "saved" && <Notice>Waiting for your last change to save…</Notice>}
          {error && <Notice tone="error">{error}</Notice>}
          <div>
            <Button kind="primary" type="submit" disabled={busy || !name.trim() || saveState !== "saved"}>
              {busy ? "Publishing…" : "Publish to players"}
            </Button>
          </div>
        </Card>
      )}
    </form>
  );
}

// --------------------------------------------------------------- history

function History({ checkpoints, onLoad }) {
  const [confirming, setConfirming] = useState(null);
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState(null);

  const load = async (c) => {
    setBusy(true);
    setError(null);
    try {
      await onLoad(c);
      setConfirming(null);
      go("");
    } catch (err) {
      setError(err.message);
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid gap-5">
      <div>
        <Button kind="quiet" onClick={() => go("")} className="-ml-3">
          ← All sites
        </Button>
        <h2 className="mt-1 text-[28px] md:text-[34px] font-black leading-tight">Published sets of sites</h2>
        <p className="mt-2 max-w-[62ch] text-[16px] leading-relaxed text-[#3c2415]/75">
          Every set ever published, newest first. To undo changes, load an earlier set into the
          draft, then publish it again.
        </p>
      </div>
      {error && <Notice tone="error">{error}</Notice>}
      <ol className="grid gap-3">
        {checkpoints.map((c, i) => (
          <li key={c.id}>
            <Card className="grid gap-3 !p-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <div className="flex flex-wrap items-center gap-2">
                    <span className="text-[19px] font-black">{c.name}</span>
                    {i === 0 && <Pill tone="info">Players have this one</Pill>}
                  </div>
                  <div className="text-[14px] text-[#3c2415]/70">
                    {c.siteCount} sites • {formatDate(c.publishedAt)}
                    {c.publishedBy && ` • by ${c.publishedBy}`}
                  </div>
                  {c.note && <p className="mt-1 text-[15px]">{c.note}</p>}
                </div>
                <Button onClick={() => setConfirming(c.id)}>Load into the draft</Button>
              </div>
              {confirming === c.id && (
                <Notice tone="warn">
                  Replace everything in the draft with <b>“{c.name}”</b>? Unpublished changes in the
                  draft will be lost.
                  <div className="mt-3 flex flex-wrap gap-2">
                    <Button kind="danger" disabled={busy} onClick={() => load(c)}>
                      {busy ? "Loading…" : "Yes, replace the draft"}
                    </Button>
                    <Button onClick={() => setConfirming(null)}>Cancel</Button>
                  </div>
                </Notice>
              )}
            </Card>
          </li>
        ))}
      </ol>
    </div>
  );
}

// ------------------------------------------------------------------ shell

export default function Editor() {
  const [user, setUser] = useState(undefined); // undefined: checking; null: signed out
  const [data, setData] = useState(null);
  const [loadError, setLoadError] = useState(null);
  const [sites, setSites] = useState(null);
  const [saveState, setSaveState] = useState("saved"); // saved | waiting | saving | error | conflict
  const [saveError, setSaveError] = useState(null);
  const [view, setView] = useState(readView);
  const [previews, setPreviews] = useState({}); // path -> local preview of a just-uploaded photo
  const [uploaded, setUploaded] = useState([]); // paths uploaded this session

  const sitesRef = useRef(null);
  const versionRef = useRef(null);
  const summariesRef = useRef([]);
  const timerRef = useRef(null);
  const savingRef = useRef(false);
  const savedSitesRef = useRef(null);

  useEffect(() => {
    const onHash = () => {
      setView(readView());
      window.scrollTo(0, 0);
    };
    window.addEventListener("hashchange", onHash);
    return () => window.removeEventListener("hashchange", onHash);
  }, []);

  useEffect(() => {
    api.session().then(
      ({ name }) => setUser(name),
      () => setUser(null),
    );
  }, []);

  const load = useCallback(async () => {
    setLoadError(null);
    try {
      const d = await api.draft();
      setData(d);
      setSites(d.sites);
      sitesRef.current = d.sites;
      savedSitesRef.current = d.sites;
      versionRef.current = d.version;
      summariesRef.current = [];
      setSaveState("saved");
      setSaveError(null);
    } catch (err) {
      if (err.status === 401) setUser(null);
      else setLoadError(err.message);
    }
  }, []);

  useEffect(() => {
    if (user) load();
  }, [user, load]);

  // Warn before leaving with a change not yet saved.
  useEffect(() => {
    const onLeave = (e) => {
      if (saveState === "saved") return;
      e.preventDefault();
      e.returnValue = "";
    };
    window.addEventListener("beforeunload", onLeave);
    return () => window.removeEventListener("beforeunload", onLeave);
  }, [saveState]);

  const save = useCallback(async () => {
    if (savingRef.current) return;
    const snapshot = sitesRef.current;
    if (snapshot === savedSitesRef.current) {
      setSaveState("saved");
      return;
    }
    savingRef.current = true;
    setSaveState("saving");
    const summaries = [...new Set(summariesRef.current)];
    summariesRef.current = [];
    try {
      const result = await api.saveDraft(toSavable(snapshot), versionRef.current, summaries.join("; "));
      versionRef.current = result.version;
      savedSitesRef.current = snapshot;
      setData((d) => ({ ...d, photoBase: result.photoBase }));
      setSaveError(null);
      if (sitesRef.current !== snapshot) {
        setSaveState("waiting");
        timerRef.current = setTimeout(save, 200);
      } else {
        setSaveState("saved");
      }
    } catch (err) {
      summariesRef.current = [...summaries, ...summariesRef.current];
      if (err.status === 401) setUser(null);
      setSaveState(err.status === 409 ? "conflict" : "error");
      setSaveError(err.message);
    } finally {
      savingRef.current = false;
    }
  }, []);

  const update = useCallback(
    (next, summary) => {
      sitesRef.current = next;
      setSites(next);
      summariesRef.current.push(summary);
      setSaveState("waiting");
      clearTimeout(timerRef.current);
      timerRef.current = setTimeout(save, SAVE_DELAY_MS);
    },
    [save],
  );

  const imageNames = useMemo(() => new Set(data ? data.images : []), [data]);
  const imageExists = useCallback(
    (path) =>
      uploaded.includes(path) || (path.startsWith("images/") && imageNames.has(path.slice("images/".length))),
    [imageNames, uploaded],
  );
  const photoUrl = useCallback(
    (path) => previews[path] || (/^https?:\/\//i.test(path) ? path : `${data.photoBase}${path}`),
    [previews, data],
  );

  const uploadPhoto = async (file, nameHint) => {
    const { base64, previewUrl, focus } = await preparePhoto(file);
    const { path } = await api.uploadPhoto(nameHint, base64);
    setPreviews((p) => ({ ...p, [path]: previewUrl }));
    setUploaded((u) => [...u, path]);
    return { path, focus };
  };

  const signOut = async () => {
    await api.logout().catch(() => {});
    setUser(null);
    setData(null);
    setSites(null);
  };

  // ----- screens

  let body;
  if (user === undefined) {
    body = <p className="text-[16px]">Loading…</p>;
  } else if (user === null) {
    body = <SignIn onSignedIn={setUser} />;
  } else if (loadError) {
    body = (
      <Notice tone="error">
        {loadError}
        <div className="mt-3">
          <Button onClick={load}>Try again</Button>
        </div>
      </Notice>
    );
  } else if (!data || !sites) {
    body = <p className="text-[16px]">Loading the sites…</p>;
  } else {
    const newest = data.checkpoints[0] || null;
    const { ready } = splitForPublishing(sites, imageExists);
    const changes = describeChanges(data.newestSites || [], ready);

    if (view.name === "site") {
      const index = sites.findIndex((s) => s.id === view.id);
      body =
        index === -1 ? (
          <Notice tone="warn">
            That site isn't in the draft any more. <a href="#" className="font-bold underline">See all sites</a>
          </Notice>
        ) : (
          <SiteForm
            key={view.id}
            site={sites[index]}
            number={index + 1}
            imageExists={imageExists}
            photoUrl={photoUrl}
            onUploadPhoto={uploadPhoto}
            onBack={() => go("")}
            onChange={(patch, summary) =>
              update(
                sites.map((s) => {
                  if (s.id !== view.id) return s;
                  const next = { ...s, ...patch };
                  for (const key of Object.keys(patch)) if (patch[key] == null || patch[key] === "") delete next[key];
                  return next;
                }),
                summary,
              )
            }
          />
        );
    } else if (view.name === "publish") {
      body = (
        <Publish
          sites={sites}
          imageExists={imageExists}
          newest={newest}
          newestSites={data.newestSites}
          saveState={saveState}
          onPublished={(checkpoint, published) =>
            setData((d) => ({ ...d, checkpoints: [checkpoint, ...d.checkpoints], newestSites: published }))
          }
        />
      );
    } else if (view.name === "history") {
      body = (
        <History
          checkpoints={data.checkpoints}
          onLoad={async (c) => {
            const { sites: loaded } = await api.checkpoint(c.id);
            update(loaded, `load “${c.name}” into the draft`);
          }}
        />
      );
    } else {
      body = (
        <SiteList
          sites={sites}
          imageExists={imageExists}
          photoUrl={photoUrl}
          changes={changes}
          newest={newest}
          onAdd={() => {
            const id = Math.max(0, ...sites.map((s) => s.id)) + 1;
            update([...sites, { id, archiveLinks: [] }], "add a site");
            go(`site-${id}`);
          }}
          onMove={(i, step) => {
            const next = [...sites];
            [next[i], next[i + step]] = [next[i + step], next[i]];
            update(next, "change the order of the sites");
          }}
          onRemove={(id) =>
            update(
              sites.filter((s) => s.id !== id),
              `remove ${siteName(sites.find((s) => s.id === id))}`,
            )
          }
        />
      );
    }
  }

  const status = {
    saved: { text: "All changes saved", tone: "ready" },
    waiting: { text: "Saving…", tone: "info" },
    saving: { text: "Saving…", tone: "info" },
    error: { text: "Not saved", tone: "todo" },
    conflict: { text: "Not saved", tone: "todo" },
  }[saveState];

  return (
    <div className="min-h-screen bg-[#fff8e7] text-[#3c2415]">
      <header className="bg-[#3c2415] text-[#fff8e7] border-b-[6px] border-[#d4a574] shadow-lg">
        <div className="mx-auto flex max-w-[900px] flex-wrap items-center justify-between gap-3 px-4 py-4 md:px-8">
          <a href="#" className="flex items-center gap-3">
            <span className="grid h-9 w-9 place-items-center rounded-full bg-[#d4a574] text-[18px] font-black text-[#3c2415]">
              H
            </span>
            <span>
              <span className="block text-[16px] font-black leading-none tracking-[0.12em] md:text-[20px]">
                HERSHEY HISTORY HUNT
              </span>
              <span className="block text-[11px] font-bold tracking-[0.22em] text-[#d4a574] md:text-[12px]">
                SITE EDITOR
              </span>
            </span>
          </a>
          {user && (
            <div className="flex flex-wrap items-center gap-3 text-[14px]">
              {sites && <Pill tone={status.tone}>{status.text}</Pill>}
              <span>{user}</span>
              <button type="button" onClick={signOut} className="underline underline-offset-2 hover:text-[#d4a574]">
                Sign out
              </button>
            </div>
          )}
        </div>
        {user && sites && (
          <nav className="mx-auto flex max-w-[900px] flex-wrap gap-2 px-4 pb-4 md:px-8">
            <a href="#" className="rounded-full bg-[#fff8e7]/10 px-4 py-2 text-[15px] font-bold hover:bg-[#fff8e7]/20">
              Sites
            </a>
            <a
              href="/?checkpoint=draft"
              target="_blank"
              rel="noreferrer"
              className="rounded-full bg-[#fff8e7]/10 px-4 py-2 text-[15px] font-bold hover:bg-[#fff8e7]/20"
            >
              Preview the game ↗
            </a>
            <a href="#publish" className="rounded-full bg-[#d4a574] px-4 py-2 text-[15px] font-bold text-[#3c2415] hover:bg-[#e6c89a]">
              Publish…
            </a>
            <a href="#history" className="rounded-full bg-[#fff8e7]/10 px-4 py-2 text-[15px] font-bold hover:bg-[#fff8e7]/20">
              Published sets
            </a>
          </nav>
        )}
      </header>

      <main className="mx-auto grid max-w-[900px] gap-5 px-4 py-6 md:px-8 md:py-8">
        {saveState === "error" && (
          <Notice tone="error">
            <b>Your last change isn't saved.</b> {saveError}
            <div className="mt-3">
              <Button onClick={save}>Try saving again</Button>
            </div>
          </Notice>
        )}
        {saveState === "conflict" && (
          <Notice tone="error">
            <b>Your last change isn't saved.</b> {saveError}
            <div className="mt-3">
              <Button onClick={load}>Load the latest version</Button>
            </div>
          </Notice>
        )}
        {body}
      </main>
    </div>
  );
}
