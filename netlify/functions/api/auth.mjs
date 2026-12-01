// Editor sign-in: passwords checked against EDITOR_ACCOUNTS, and a signed
// cookie that keeps the volunteer signed in for 30 days.
import { createHmac, randomBytes, scryptSync, timingSafeEqual } from "node:crypto";

const COOKIE = "hhh_editor";
const SESSION_DAYS = 30;
const SCRYPT = { N: 16384, r: 8, p: 1 };

/** "scrypt$<salt>$<hash>", the form stored in EDITOR_ACCOUNTS. */
export function hashPassword(password) {
  const salt = randomBytes(16);
  const hash = scryptSync(password, salt, 32, SCRYPT);
  return `scrypt$${salt.toString("base64")}$${hash.toString("base64")}`;
}

export function verifyPassword(password, stored) {
  const [kind, salt, hash] = String(stored || "").split("$");
  if (kind !== "scrypt" || !salt || !hash) return false;
  const expected = Buffer.from(hash, "base64");
  const actual = scryptSync(String(password), Buffer.from(salt, "base64"), expected.length, SCRYPT);
  return timingSafeEqual(expected, actual);
}

/**
 * EDITOR_ACCOUNTS is JSON: {"Gary": "scrypt$...", "Art": "scrypt$..."}.
 * Returns a Map from lower-case name to { name, hash }.
 */
export function parseAccounts(json) {
  const accounts = new Map();
  if (!json) return accounts;
  const data = JSON.parse(json);
  for (const [name, hash] of Object.entries(data)) {
    accounts.set(name.trim().toLowerCase(), { name: name.trim(), hash });
  }
  return accounts;
}

const b64url = (buf) => Buffer.from(buf).toString("base64url");

function signature(body, secret) {
  return b64url(createHmac("sha256", secret).update(body).digest());
}

export function makeSessionCookie(name, secret, { secure }) {
  const body = b64url(JSON.stringify({ name, exp: Date.now() + SESSION_DAYS * 864e5 }));
  const token = `${body}.${signature(body, secret)}`;
  return [
    `${COOKIE}=${token}`,
    "Path=/api",
    "HttpOnly",
    "SameSite=Strict",
    `Max-Age=${SESSION_DAYS * 86400}`,
    secure ? "Secure" : "",
  ]
    .filter(Boolean)
    .join("; ");
}

export function clearSessionCookie({ secure }) {
  return [`${COOKIE}=`, "Path=/api", "HttpOnly", "SameSite=Strict", "Max-Age=0", secure ? "Secure" : ""]
    .filter(Boolean)
    .join("; ");
}

/** The signed-in volunteer's name from the request's cookie, or null. */
export function sessionName(request, secret) {
  const cookie = request.headers.get("cookie") || "";
  const match = cookie.match(new RegExp(`(?:^|;\\s*)${COOKIE}=([^;]+)`));
  if (!match) return null;
  const [body, sig] = match[1].split(".");
  if (!body || !sig) return null;
  const expected = Buffer.from(signature(body, secret));
  const given = Buffer.from(sig);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return null;
  try {
    const { name, exp } = JSON.parse(Buffer.from(body, "base64url").toString());
    return typeof name === "string" && exp > Date.now() ? name : null;
  } catch {
    return null;
  }
}
