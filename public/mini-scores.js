import { getWsBase } from "./config.js";
// Share the dashboard's existing feed. Other screens use one connection for all formats.
const formats = new Map([
  ["demo", "T20"],
  ["odi-live", "ODI"],
  ["test-live", "Test"],
]);
const dashboard = document.getElementById("cards");
const mobile = matchMedia("(max-width: 780px)");
const key = "kb:mini:";
function read(k) {
  try {
    return JSON.parse(localStorage.getItem(key + k));
  } catch {
    return null;
  }
}
function save(k, value) {
  try {
    localStorage.setItem(key + k, JSON.stringify(value));
  } catch {}
}

const panel = document.createElement("section");
panel.id = "kb-mini";
panel.setAttribute("aria-label", "Simulated live scores");
panel.innerHTML = `
  <div class="mini-bar">
    <div class="mini-grip" title="Drag to move · Double-click to reset">
      <span aria-hidden="true" class="mini-handle">⠿</span>
      <span class="mini-state">Syncing</span>
      <span class="mini-title">Match scores</span>
    </div>
    <button type="button" aria-controls="mini-list" class="mini-toggle"></button>
  </div>
  <div id="mini-list"></div>`;
document.body.append(panel);
const list = panel.querySelector("#mini-list");
const grip = panel.querySelector(".mini-grip");
const toggle = panel.querySelector(".mini-toggle");
const label = panel.querySelector(".mini-state");
const links = new Map();
for (const [id, format] of formats) {
  const link = document.createElement("a");
  link.href = "/?match=" + id;
  link.innerHTML = `<span class="mini-format"></span><span class="mini-sides"></span>`;
  link.firstChild.textContent = format;
  link.lastChild.textContent = "Waiting for score";
  list.append(link);
  links.set(id, link);
}
function state(status) {
  label.textContent = status;
  panel.classList.toggle("is-live", status === "Live");
}
function side(name, score) {
  const row = document.createElement("span");
  row.innerHTML = '<img alt=""><b></b><span></span><small></small>';
  const [flag, team, value, overs] = row.children;
  const entry = clubs[name];
  if (entry) flag.src = "/" + entry[1] + ".svg";
  else flag.hidden = true;
  team.textContent = entry?.[0] || name;
  value.textContent = score ? score.runs + "/" + score.wickets : "Yet to bat";
  overs.textContent = score ? "(" + score.overs + ")" : "";
  return row;
}
function paint(id, s, x, cached = false) {
  const link = links.get(id);
  if (!link || !s?.seq || !s.team || !Array.isArray(s.sides)) return;
  const prior = Number(link.dataset.seq || 0);
  if (s.seq <= prior) return;
  const other = s.sides.find((n) => n !== s.team);
  link.dataset.seq = s.seq;
  link.lastChild.replaceChildren(side(s.team, s), side(other, s.previous));
  link.title = s.result || s.team + " vs " + other + " · Open match";
  if (!cached) {
    const { seq, team, sides, runs, wickets, overs, previous, result } = s;
    save(id, { seq, team, sides, runs, wickets, overs, previous, result });
  }
  if (
    !panel.hidden &&
    prior &&
    [4, 6, "W"].includes(x) &&
    !matchMedia("(prefers-reduced-motion: reduce)").matches &&
    document.getElementById("pitch-motion")?.getAttribute("aria-pressed") !==
      "false"
  ) {
    link.animate(
      [
        { backgroundColor: x === "W" ? "#ed305957" : "#238bff66" },
        { backgroundColor: "transparent" },
      ],
      { duration: 1200 },
    );
  }
}
for (const id of formats.keys()) paint(id, read(id), null, true);

let compact =
  read(mobile.matches ? "closedMobile" : "closed") ?? mobile.matches;
let refreshConnection = () => {};
mobile.addEventListener("change", () => {
  compact = read(mobile.matches ? "closedMobile" : "closed") ?? mobile.matches;
  layout();
  refreshConnection();
});
let point = read("position");
let drag;
const dock = document.querySelector(".mobile-dock");
function layout() {
  const offset = dock?.offsetHeight || 0;
  panel.style.setProperty(
    "--mini-base",
    offset ? offset + "px" : "env(safe-area-inset-bottom,0px)",
  );
  panel.classList.toggle("mini-small", compact);
  list.hidden = compact;
  const hint = compact ? "Show live scores" : "Minimize scores";
  toggle.setAttribute("aria-label", hint);
  toggle.title = hint;
  toggle.setAttribute("aria-expanded", String(!compact));
  toggle.textContent = compact ? "" : "−";
  panel.style.removeProperty("inset");
  for (const k of ["left", "right", "top", "bottom"])
    panel.style.removeProperty(k);
  if (
    !mobile.matches &&
    Number.isFinite(point?.x) &&
    Number.isFinite(point?.y)
  ) {
    panel.style.right = panel.style.bottom = "auto";
    panel.style.left =
      Math.max(6, Math.min(point.x, innerWidth - panel.offsetWidth - 8)) + "px";
    panel.style.top =
      Math.max(6, Math.min(point.y, innerHeight - panel.offsetHeight - 8)) +
      "px";
  }
}
toggle.onclick = () => {
  compact = !compact;
  save(mobile.matches ? "closedMobile" : "closed", compact);
  refreshConnection();
  layout();
};
grip.onpointerdown = (e) => {
  if (mobile.matches || e.button !== 0) return;
  const rect = panel.getBoundingClientRect();
  drag = { id: e.pointerId, x: e.clientX - rect.left, y: e.clientY - rect.top };
  e.preventDefault();
};
window.addEventListener("pointermove", (e) => {
  if (drag?.id !== e.pointerId) return;
  point = { x: e.clientX - drag.x, y: e.clientY - drag.y };
  layout();
});
function finishDrag() {
  if (drag) save("position", point);
  drag = null;
}
for (const name of ["pointerup", "pointercancel", "blur"])
  window.addEventListener(name, finishDrag);
grip.ondblclick = () => {
  point = null;
  save("position", null);
  layout();
};
window.addEventListener("resize", layout);
new ResizeObserver(layout).observe(list);
if (dock) new ResizeObserver(layout).observe(dock);
layout();
if (dashboard) {
  panel.hidden = true;
  const hero = document.querySelector("#content .hero");
  const observe = new IntersectionObserver(() => {
    panel.hidden =
      hero.getBoundingClientRect().bottom > 0 ||
      dashboard.getBoundingClientRect().bottom > 0;
    if (!panel.hidden) layout();
  });
  observe.observe(hero);
  observe.observe(dashboard);
  window.addEventListener("kb:score", ({ detail }) =>
    paint(detail.id, detail.s, detail.x),
  );
  const sync = () =>
    state(dashboard.classList.contains("waiting") ? "Saved" : "Live");
  new MutationObserver(sync).observe(dashboard, {
    attributes: true,
    attributeFilter: ["class"],
  });
  sync();
} else {
  // Snapshot first so opening a profile never replays the entire demo.
  let socket,
    retry,
    controller,
    failures = 0,
    last = 0;
  function stop() {
    clearTimeout(retry);
    controller?.abort();
    controller = null;
    if (socket) {
      socket.onclose = socket.onmessage = socket.onopen = null;
      socket.close();
      socket = null;
    }
  }
  function failed() {
    stop();
    state(navigator.onLine ? "Retrying" : "Offline");
    if (navigator.onLine)
      retry = setTimeout(connect, Math.min(15000, 1000 * 2 ** failures++));
  }
  async function connect() {
    stop();
    if (compact) return;
    if (!navigator.onLine) return failed();
    state("Syncing");
    const job = (controller = new AbortController());
    const timeout = setTimeout(() => job.abort(), 12000);
    try {
      const res = await fetch("/api/matches", {
        cache: "no-store",
        signal: job.signal,
      });
      if (!res.ok) throw Error("Scores unavailable");
      const { matches } = await res.json();
      if (controller !== job) return;
      const since = matches.find((m) => m.id === "demo")?.seq;
      if (!Number.isSafeInteger(since)) throw Error("No score yet");
      for (const m of matches) paint(m.id, m);
      const host = getWsBase();
      last = Date.now();
      socket = new WebSocket(host + "/ws?cards=1&matchId=demo&since=" + since);
      socket.onopen = () => {
        state("Live");
        last = Date.now();
      };
      socket.onmessage = (e) => {
        let m;
        try {
          m = JSON.parse(e.data);
        } catch {
          return;
        }
        if (m.type !== "ball" && m.type !== "card") return;
        last = Date.now();
        failures = 0;
        paint(m.stream || "demo", m.score, m.x);
      };
      socket.onclose = failed;
    } catch {
      if (controller === job) failed();
    } finally {
      clearTimeout(timeout);
    }
  }
  setInterval(() => {
    if (socket && Date.now() - last > 15000) failed();
  }, 3000);
  window.addEventListener("offline", failed);
  window.addEventListener("online", connect);
  window.addEventListener("pagehide", stop);
  window.addEventListener("pageshow", (e) => {
    if (e.persisted) connect();
  });
  refreshConnection = connect;
  connect();
}
