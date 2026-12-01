// Where the editor reads and saves files. GitHubStore commits to the
// repository; LocalStore writes to a folder on disk, for trying the editor on
// a laptop (npm run dev) without Netlify or a GitHub key.
//
// Both version a file by its git blob hash, so a save can say "only if
// nobody has changed this file since I loaded it".
import { createHash } from "node:crypto";
import { mkdir, readdir, readFile, writeFile } from "node:fs/promises";
import { dirname, join, normalize, sep } from "node:path";

export class ConflictError extends Error {}

/** The hash git (and GitHub) gives a file's contents. */
export function blobVersion(content) {
  const buf = Buffer.isBuffer(content) ? content : Buffer.from(content, "utf8");
  return createHash("sha1").update(`blob ${buf.length}\0`).update(buf).digest("hex");
}

export class GitHubStore {
  constructor({ token, repo, branch }) {
    this.token = token;
    this.repo = repo;
    this.branch = branch;
  }

  async api(path, { method = "GET", body } = {}) {
    const res = await fetch(`https://api.github.com/repos/${this.repo}${path}`, {
      method,
      headers: {
        Authorization: `Bearer ${this.token}`,
        Accept: "application/vnd.github+json",
        "X-GitHub-Api-Version": "2022-11-28",
        "User-Agent": "hershey-history-hunt-editor",
        ...(body ? { "Content-Type": "application/json" } : {}),
      },
      body: body ? JSON.stringify(body) : undefined,
    });
    if (res.status === 404) return null;
    const data = await res.json().catch(() => ({}));
    if (!res.ok) {
      const err = new Error(`GitHub said ${res.status}: ${data.message || res.statusText}`);
      err.status = res.status;
      throw err;
    }
    return data;
  }

  async head() {
    const ref = await this.api(`/git/ref/heads/${this.branch}`);
    if (!ref) throw new Error(`Branch ${this.branch} not found in ${this.repo}`);
    return ref.object.sha;
  }

  async read(path, ref = this.branch) {
    const data = await this.api(`/contents/${path}?ref=${encodeURIComponent(ref)}`);
    if (!data || Array.isArray(data)) return null;
    let base64 = data.content;
    if (!base64) base64 = (await this.api(`/git/blobs/${data.sha}`)).content; // over 1 MB
    return { text: Buffer.from(base64, "base64").toString("utf8"), version: data.sha };
  }

  async listDir(path, ref = this.branch) {
    const data = await this.api(`/contents/${path}?ref=${encodeURIComponent(ref)}`);
    return Array.isArray(data) ? data.filter((e) => e.type === "file").map((e) => e.name) : [];
  }

  photoBase(commit) {
    return `https://raw.githubusercontent.com/${this.repo}/${commit}/public/`;
  }

  /**
   * One commit holding every file. expect maps a path to the version the
   * caller last saw (null: the file must not exist yet).
   */
  async commit({ files, message, author, expect = {} }) {
    for (let attempt = 0; attempt < 3; attempt++) {
      const parent = await this.head();
      for (const [path, version] of Object.entries(expect)) {
        const current = await this.read(path, parent);
        if ((current ? current.version : null) !== version) throw new ConflictError(path);
      }
      const { tree } = await this.api(`/git/commits/${parent}`);
      const entries = [];
      for (const file of files) {
        if (file.base64 != null) {
          const blob = await this.api("/git/blobs", {
            method: "POST",
            body: { content: file.base64, encoding: "base64" },
          });
          entries.push({ path: file.path, mode: "100644", type: "blob", sha: blob.sha });
        } else {
          entries.push({ path: file.path, mode: "100644", type: "blob", content: file.text });
        }
      }
      const newTree = await this.api("/git/trees", {
        method: "POST",
        body: { base_tree: tree.sha, tree: entries },
      });
      const newCommit = await this.api("/git/commits", {
        method: "POST",
        body: { message, tree: newTree.sha, parents: [parent], author },
      });
      try {
        await this.api(`/git/refs/heads/${this.branch}`, {
          method: "PATCH",
          body: { sha: newCommit.sha, force: false },
        });
        return { commit: newCommit.sha };
      } catch (err) {
        // Someone else committed in between: start again from their commit.
        if (err.status !== 422) throw err;
      }
    }
    throw new ConflictError("branch");
  }
}

export class LocalStore {
  constructor(root) {
    this.root = root;
  }

  resolve(path) {
    const full = normalize(join(this.root, path));
    if (!full.startsWith(normalize(this.root) + sep)) throw new Error(`Bad path ${path}`);
    return full;
  }

  async head() {
    return "local";
  }

  async read(path) {
    try {
      const buf = await readFile(this.resolve(path));
      return { text: buf.toString("utf8"), version: blobVersion(buf) };
    } catch (err) {
      if (err.code === "ENOENT") return null;
      throw err;
    }
  }

  async listDir(path) {
    try {
      const entries = await readdir(this.resolve(path), { withFileTypes: true });
      return entries.filter((e) => e.isFile()).map((e) => e.name);
    } catch (err) {
      if (err.code === "ENOENT") return [];
      throw err;
    }
  }

  photoBase() {
    return "/";
  }

  async commit({ files, expect = {} }) {
    for (const [path, version] of Object.entries(expect)) {
      const current = await this.read(path);
      if ((current ? current.version : null) !== version) throw new ConflictError(path);
    }
    for (const file of files) {
      const full = this.resolve(file.path);
      await mkdir(dirname(full), { recursive: true });
      await writeFile(full, file.base64 != null ? Buffer.from(file.base64, "base64") : file.text);
    }
    return { commit: "local" };
  }
}
