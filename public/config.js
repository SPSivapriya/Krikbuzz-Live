export const PROD_WS_BASE = "wss://krikbuzz-live-backend-z5uj.onrender.com";
export function getWsBase(url = location) {
  if (["localhost", "127.0.0.1", "[::1]"].includes(url.hostname))
    return (url.protocol === "https:" ? "wss://" : "ws://") + url.host;
  return PROD_WS_BASE;
}
