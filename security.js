import { PROD_WS_BASE } from "./public/config.js";
import { isIP } from "node:net";
const hops = Number(process.env.TRUST_PROXY_HOPS || 0);
if (!Number.isInteger(hops) || hops < 0 || hops > 8)
  throw Error("Invalid TRUST_PROXY_HOPS");
const origins = new Set(
  (process.env.ALLOWED_ORIGINS || "")
    .split(",")
    .map((s) => s.trim())
    .filter(Boolean)
    .map((s) => {
      const u = new URL(s);
      if (
        !/^https?:$/.test(u.protocol) ||
        u.origin !== s.replace(/\/$/, "") ||
        s.includes("*")
      )
        throw Error("Use exact ALLOWED_ORIGINS without paths");
      return u.origin;
    }),
);
function allowed(req) {
  const origin = req.headers.origin;
  if (origin === undefined || origins.has(origin)) return true;
  const host = req.headers.host;
  return (
    origin === "https://" + host ||
    (origin === "http://" + host &&
      (/^(localhost|127\.0\.0\.1|\[::1\])(:\d+)?$/.test(host) ||
        process.env.NODE_ENV !== "production"))
  );
}
function address(req) {
  const forwarded =
    hops && req.headers["x-forwarded-for"]?.split(",").at(-hops)?.trim();
  return forwarded && isIP(forwarded) ? forwarded : req.socket.remoteAddress;
}
// Per-process fixed windows. Bound memory even when a client rotates identifiers.
const windows = new Map(),
  open = new Map();
setInterval(() => {
  for (const [key, value] of windows)
    if (value.until <= Date.now()) windows.delete(key);
}, 60000).unref();
function throttle(key, max, seconds = 60) {
  let v = windows.get(key);
  if (!v || v.until <= Date.now()) {
    if (!v && windows.size >= 40000) return 60;
    v = { count: 0, until: Date.now() + seconds * 1000 };
    windows.set(key, v);
  }
  return ++v.count > max
    ? Math.max(1, Math.ceil((v.until - Date.now()) / 1000))
    : 0;
}
function tooMany(res, seconds) {
  res
    .set("Retry-After", String(seconds))
    .status(429)
    .json({
      error: "Too many requests. Try again in " + seconds + " seconds.",
    });
}
export function authLimit(req, res, next) {
  const ip = address(req),
    email = req.body?.email;
  const wait =
    throttle("auth:" + ip, 40, 900) ||
    (typeof email === "string" &&
      throttle(
        "login:" + ip + ":" + email.trim().toLowerCase().slice(0, 254),
        10,
        900,
      ));
  return wait ? tooMany(res, wait) : next();
}
const origin = process.env.WS_CONNECT_ORIGIN || PROD_WS_BASE;
const parsedWS = new URL(origin);
if (
  !["ws:", "wss:"].includes(parsedWS.protocol) ||
  parsedWS.origin !== origin ||
  origin.includes("*")
)
  throw Error("WS_CONNECT_ORIGIN must be an exact WebSocket origin");
export const headers = {
  "Content-Security-Policy":
    "default-src 'self'; script-src 'self'; style-src 'self' 'unsafe-inline'; connect-src 'self' " +
    origin +
    " ws://localhost:* ws://127.0.0.1:*; img-src 'self' data:; frame-ancestors 'none'; object-src 'none'; base-uri 'none'; form-action 'self'",
  "X-Content-Type-Options": "nosniff",
  "X-Frame-Options": "DENY",
  "Referrer-Policy": "no-referrer",
  "Permissions-Policy": "camera=(), geolocation=(), microphone=(self)",
};
export function protect(app) {
  app.disable("x-powered-by");
  app.use((req, res, next) => {
    res.set(headers);
    next();
  });
  app.use("/api", (req, res, next) => {
    res.set("Cache-Control", "no-store").vary("Origin");
    if (!allowed(req))
      return res.status(403).json({ error: "Origin not allowed" });
    if (req.headers.origin)
      res.set({
        "Access-Control-Allow-Origin": req.headers.origin,
        "Access-Control-Allow-Methods": "GET,POST,OPTIONS",
        "Access-Control-Allow-Headers": "Content-Type,Authorization",
      });
    if (req.method === "OPTIONS") return res.sendStatus(204);
    const ip = address(req);
    const wait =
      throttle("api:" + ip, 3000) ||
      (/\/balls\/?$/i.test(req.path) && throttle("replay:" + ip, 120));
    if (wait) return tooMany(res, wait);
    next();
  });
}
export function validCursor(value) {
  return (
    value === undefined ||
    (typeof value === "string" &&
      /^\d{1,16}$/.test(value) &&
      Number.isSafeInteger(Number(value)))
  );
}
export function verifySocket({ req }, done) {
  if (!allowed(req)) return done(false, 403, "Origin not allowed");
  const ip = address(req);
  if ((open.get(ip) || 0) >= 600 || throttle("ws:" + ip, 900))
    return done(false, 429, "Connection limit");
  const q = new URL("http://localhost" + req.url).searchParams;
  if (
    [...q.keys()].some((k) => q.getAll(k).length !== 1) ||
    !validCursor(q.get("since") ?? undefined)
  )
    return done(false, 400, "Invalid cursor");
  open.set(ip, (open.get(ip) || 0) + 1);
  req.socket.once("close", () => {
    const n = open.get(ip) - 1;
    if (n) open.set(ip, n);
    else open.delete(ip);
  });
  done(true);
}
export function validPush(p) {
  if (typeof p?.endpoint !== "string" || p.endpoint.length > 2048) return false;
  let u;
  try {
    u = new URL(p.endpoint);
  } catch {
    return false;
  }
  const valid = (key, bytes) =>
    typeof key === "string" &&
    /^[\w-]{20,90}={0,2}$/.test(key) &&
    Buffer.from(key, "base64url").length === bytes;
  return (
    u.protocol === "https:" &&
    !u.username &&
    !u.password &&
    !u.port &&
    !u.hash &&
    u.pathname.length > 1 &&
    /^(fcm\.googleapis\.com|[a-z0-9.-]+\.notify\.windows\.com|updates\.push\.services\.mozilla\.com|([a-z0-9.-]+\.)?push\.apple\.com)$/.test(
      u.hostname,
    ) &&
    valid(p.keys?.p256dh, 65) &&
    valid(p.keys?.auth, 16)
  );
}
