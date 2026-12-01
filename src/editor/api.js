// Calls to the editor's server code (netlify/functions/api/routes.mjs).

export class ApiError extends Error {
  constructor(message, status) {
    super(message);
    this.status = status;
  }
}

async function call(method, path, body) {
  let res;
  try {
    res = await fetch(path, {
      method,
      credentials: "same-origin",
      headers: body ? { "Content-Type": "application/json" } : {},
      body: body ? JSON.stringify(body) : undefined,
    });
  } catch {
    throw new ApiError("Couldn't reach the editor's server. Check your internet connection.", 0);
  }
  const data = await res.json().catch(() => ({}));
  if (!res.ok) throw new ApiError(data.error || `Something went wrong (${res.status}).`, res.status);
  return data;
}

export const api = {
  session: () => call("GET", "/api/session"),
  login: (name, password) => call("POST", "/api/login", { name, password }),
  logout: () => call("POST", "/api/logout", {}),
  draft: () => call("GET", "/api/draft"),
  saveDraft: (sites, version, summary) => call("PUT", "/api/draft", { sites, version, summary }),
  uploadPhoto: (name, data) => call("POST", "/api/photos", { name, data }),
  checkpoint: (id) => call("GET", `/api/checkpoint?id=${encodeURIComponent(id)}`),
  publish: (name, note) => call("POST", "/api/publish", { name, note }),
};
