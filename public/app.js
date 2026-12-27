import { getWsBase } from "./config.js";
import { authSetup, authMode, flash } from "./matchday.js";
import { connectionMessage, announceDelivery, initPolish } from "./polish.js";
import { fanZone } from "./fans.js";
import {
  initExperience,
  updateExperience,
  animateDelivery,
  matchesFilter,
} from "./match-experience.js";
import { compact, fixtureId, celebration } from "./analytics.js";
import { showAnalytics } from "./analytics-view.js";
const $ = (id) => document.getElementById(id),
  esc = (s) =>
    String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;")
      .replaceAll('"', "&quot;")
      .replaceAll("'", "&#39;");
const feeds = ["demo", "odi-live", "test-live"];
let selected = new URLSearchParams(location.search).get("match");
if (!feeds.includes(selected)) selected = "demo";
let base = "/api/matches/" + selected,
  epoch = 0,
  retry;
const cards = new Map();
function alignSelectedCard() {
  const list = $("cards"),
    card = $(selected);
  if (!card) return;
  list.scrollLeft +=
    card.getBoundingClientRect().left - list.getBoundingClientRect().left - 3;
}
window.addEventListener("resize", () =>
  requestAnimationFrame(alignSelectedCard),
);
function markFavourite(team) {
  for (const [id, s] of cards) {
    const el = $(id).querySelector(".mark");
    if (!el) continue;
    el.classList.toggle("starred", !!team && s.sides?.includes(team));
    el.title = el.classList.contains("starred")
      ? "Favourite team · " + team
      : "";
  }
}
function updateCard(id, s, x) {
  if (!feeds.includes(id) || !s?.seq || s.seq < (cards.get(id)?.seq || 0))
    return;
  cards.set(id, s);
  window.dispatchEvent(new CustomEvent("kb:score", { detail: { id, s, x } }));
  const side = s.sides || ["India", "Australia"],
    other = side.find((n) => n !== s.team);
  const test = s.format === "Test",
    left = test ? 2700 - s.elapsed - s.legal : (s.maxOvers || 5) * 6 - s.legal;
  const line =
    s.result ||
    (s.done
      ? "Innings break"
      : s.target
        ? clubs[s.team][0] + " need " + (s.target - s.runs) + " from " + left
        : test
          ? "Day " + s.day + " · Session " + s.session
          : s.team + " batting");
  const teamLine = (name, v) =>
    '<span class="scoreline"><img alt="" src="/' +
    clubs[name][1] +
    '.svg">' +
    esc(name) +
    (v
      ? "<b>" +
        v.runs +
        "/" +
        v.wickets +
        "</b><small>(" +
        v.overs +
        ")</small>"
      : '<small style="margin-left:auto">Yet to bat</small>') +
    "</span>";
  const el = $(id);
  el.dataset.seq = s.seq;
  el.innerHTML =
    '<span class="mark"><b>' +
    esc(s.format || "T5") +
    "</b> SIMULATED <i>LIVE</i></span>" +
    teamLine(s.team, s) +
    teamLine(other, s.previous) +
    '<span class="line">' +
    esc(line) +
    ([4, 6, "W"].includes(x)
      ? '<b class="event ' +
        (x === "W" ? "out" : "") +
        '">' +
        (x === "W" ? "OUT" : x) +
        "</b>"
      : "<b>CRR " + s.rate + "</b>") +
    "</span>";
  markFavourite(data?.user?.favourite);
}
function choose(id) {
  if (selected === id) return;
  if (socket) {
    socket.onclose = null;
    socket.onmessage = null;
    socket.onopen = null;
    socket.close();
  }
  clearTimeout(retry);
  clearInterval(watchdog);
  save(true);
  saveAt = 0;
  selected = id;
  base = "/api/matches/" + id;
  history.replaceState(null, "", "?match=" + id);
  data = null;
  balls = [];
  resetAnalytics();
  connected = false;
  $("prediction").dataset.text = "";
  $("summary").hidden = true;
  $("ask").reset();
  $("chat").reset();
  $("answer").textContent = "";
  $("content").hidden = true;
  $("loader").hidden = false;
  $("status").textContent = "Connecting";
  $("connection-note").hidden = true;
  $("loader").querySelector("p").textContent = "Opening match…";
  start();
}
for (const id of feeds) {
  const btn = document.createElement("button");
  btn.className = "matchCard";
  btn.id = id;
  btn.textContent = "Loading scores…";
  btn.onclick = () => choose(id);
  $("cards").append(btn);
}

function ground() {
  let c = $("stadium"),
    g = c.getContext("2d");
  c.width = 2400;
  c.height = 600;
  g.scale(2, 2);
  let sky = g.createLinearGradient(0, 0, 0, 300);
  ["#041953", "#0958c9", "#4cbafa", "#124a95"].forEach((v, i) =>
    sky.addColorStop(i / 3, v),
  );
  g.fillStyle = sky;
  g.fillRect(0, 0, 1200, 300);
  function rect(x, y, w, h, color) {
    g.fillStyle = color;
    g.fillRect(x, y, w, h);
  }
  function oval(x, y, w, h, color) {
    g.beginPath();
    g.ellipse(x, y, w, h, 0, 0, Math.PI * 2);
    g.fillStyle = color;
    g.fill();
  }
  for (let i = 0; i < 360; i++)
    rect(Math.random() * 1200, Math.random() * 150, 1, 1, "#ffffff77");
  for (let i = 0; i < 125; i++) {
    let x = i * 10;
    rect(x, 123 + Math.random() * 40, 14, 65, "#1b59a9");
  }
  for (let [x, y, a] of [
    [595, 92, 0.19],
    [752, 49, 0.18],
    [1048, 44, -0.19],
    [1178, 90, -0.18],
  ]) {
    g.save();
    g.translate(x, y);
    g.rotate(a);
    let l = g.createRadialGradient(0, 0, 1, 0, 0, 105);
    l.addColorStop(0, "#ffffff");
    l.addColorStop(0.32, "#6ecfff94");
    l.addColorStop(1, "#45acff00");
    oval(0, 0, 106, 106, l);
    rect(-4, 10, 8, 150, "#164686");
    rect(-3, 10, 2, 150, "#93dfff");
    g.shadowBlur = 12;
    g.shadowColor = "white";
    for (let i = -5; i <= 5; i++)
      for (let j = -2; j <= 2; j++) rect(i * 6, j * 6, 4.6, 4.6, "#ffffff");
    g.restore();
  }
  for (let x = 0; x < 1200; x++) {
    let y = 148 - (x - 890) ** 2 * 0.00031;
    rect(x, y, 1, 155, "#082765");
    rect(x, y, 1, 3, "#9adfff");
    for (let j = 0; j < 62; j++)
      rect(
        x,
        y + 6 + Math.random() * 94,
        1.6,
        1.6,
        ["#a1deff", "#287bed", "#305aca", "#fff", "#051943"][
          Math.floor(Math.random() * 5)
        ],
      );
    for (let t of [27, 60, 87]) {
      rect(x, y + t, 1, 8, "#0853de");
      rect(x, y + t, 1, 1.5, "#9fffff");
    }
  }
  oval(883, 304, 427, 76, "#95f5ff");
  oval(883, 304, 425, 73, "#098799");
  oval(883, 304, 395, 68, "#38bdb3");
  oval(883, 304, 390, 66, "#0a8495");
  for (let j = 0; j < 9; j++)
    rect(750 + j * 39, 252 + Math.random() * 30, 2, 5, "#d1fbff");
  rect(850, 270, 105, 12, "#8bcac6");
  for (let x of [851, 950])
    for (let j = 0; j < 3; j++) rect(x + j * 2, 263, 1, 14, "#fff");
}
ground();
authSetup();
globalThis.lucide?.createIcons();
let watchdog,
  saveAt = 0;
let data,
  balls = [],
  mode = "feed",
  signup = false,
  socket,
  timer,
  connected = false;
const latest = () => balls.at(-1)?.score;
let reconnects = 0;
let commentaryFilter = "all";
initExperience();
$("commentary-filter").addEventListener("click", (e) => {
  const btn = e.target.closest("[data-filter]");
  if (!btn) return;
  commentaryFilter = btn.dataset.filter;
  for (const b of $("commentary-filter").querySelectorAll("button"))
    b.setAttribute("aria-pressed", String(b === btn));
  showFeed();
});
async function api(path, body) {
  const sentToken = sessionStorage.token;

  let r = await fetch(path, {
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + (sessionStorage.token || ""),
    },
    method: body ? "POST" : "GET",
    body: JSON.stringify(body),
  });
  if (
    r.status === 401 &&
    sentToken &&
    sessionStorage.token === sentToken &&
    !path.startsWith("/api/auth/")
  ) {
    sessionStorage.removeItem("token");
    if (data) {
      data.user = null;
      data.picks = [];
      render();
      authView();
    }
    throw Error("Session expired. Please sign in again.");
  }
  let j = await r.json().catch(() => null);
  if (!j) throw Error("Server unavailable. Please try again shortly.");
  if (!r.ok) throw Error(j.error || "Request failed. Please retry.");
  return j;
}
function toast(m) {
  $("toast").hidden = false;
  $("toast").textContent = m;
  clearTimeout(timer);
  timer = setTimeout(() => ($("toast").hidden = true), 3500);
}
function dot(x) {
  return (
    '<span class="ball ' +
    ({ 4: "four", 6: "six", W: "out", "-": "blank" }[x] || "") +
    '">' +
    (x === "-" ? "" : x) +
    "</span>"
  );
}
function render() {
  let s = latest();
  if (!s) return;
  $("content").hidden = false;
  $("loader").hidden = true;
  let team = (name, v, dim) =>
    '<div class="team ' +
    (dim ? "dim" : "") +
    '"><img alt="" src="' +
    clubs[name][1] +
    '.svg"><b>' +
    clubs[name][0] +
    "</b><strong>" +
    (v ? v.runs + "/" + v.wickets : "Yet to bat") +
    "</strong><small>" +
    (v ? "(" + v.overs + " ov)" : "") +
    "</small></div>";
  const sides = s.sides || ["India", "Australia"],
    format = s.format || "T5",
    ordinal = s.ordinal || (s.innings % 2 ? 1 : 2);
  const test = format === "Test",
    left = test ? 2700 - s.elapsed - s.legal : (s.maxOvers || 5) * 6 - s.legal;
  $("fixtureTitle").textContent = sides.join(" vs ");
  $("pair").textContent = sides.map((t) => clubs[t][0]).join(" vs ");
  $("format").textContent =
    format +
    (test
      ? " · Day " + s.day + " · Session " + s.session
      : " · " + (s.maxOvers || 5) + " overs");
  $("score").dataset.seq = s.seq;
  $("score").innerHTML =
    team(s.team, s, false) +
    team(
      sides.find((n) => n !== s.team),
      s.previous,
      true,
    );
  const lead =
    s.lead === 0
      ? "Scores level"
      : s.team + (s.lead > 0 ? " lead by " : " trail by ") + Math.abs(s.lead);
  $("situation").textContent =
    s.result ||
    (s.done
      ? s.declared
        ? "Declared"
        : "Innings break"
      : s.target
        ? s.team + " need " + (s.target - s.runs) + " from " + left + " balls"
        : test && ordinal > 1
          ? lead
          : s.team + " batting • Innings " + ordinal);
  $("fixture").textContent =
    "Match " +
    (s.matchId || Math.ceil(s.innings / 2)) +
    " · Innings " +
    ordinal +
    (s.freeHit && !s.done ? " · Free hit" : "");
  $("upnext").textContent =
    "CRR " +
    s.rate +
    " · " +
    (s.done ? "Innings closed" : left + " balls left");
  $("past").textContent = (s.history || [])
    .map(
      (i, n) =>
        n +
        1 +
        ". " +
        i.team +
        " " +
        i.runs +
        "/" +
        i.wickets +
        (i.declared ? " dec" : ""),
    )
    .join("   ·   ");
  let last = balls.at(-1),
    recent = balls.filter(
      (b) => b.innings === s.innings && b.over === last.over,
    );
  $("recent").innerHTML =
    recent.map((b) => dot(b.x)).join("") +
    dot("-").repeat(6 - recent.filter((b) => b.legal).length);
  $("total").textContent = last.total + (last.total === 1 ? " run" : " runs");
  $("rates").textContent =
    "CRR   " +
    s.rate +
    "    |    " +
    left +
    (test ? " balls in match" : " balls left");
  $("account").textContent = data.user?.name || "Sign in";
  $("foot").textContent =
    "Krikbuzz Live • Simulated cricket • " +
    (data.ai
      ? "Gemini configured · local fallback ready"
      : "Local commentary, chat filter and stats");
  updateExperience(s, balls, selected);
  fans.update(base, s, balls.at(-1));
  showFeed();
  predict();
}
let analytics = null,
  pending = null,
  analyticsError = "",
  chosenInnings = null,
  trackedFixture = null;
function resetAnalytics() {
  analytics = null;
  pending = null;
  analyticsError = "";
  chosenInnings = null;
  trackedFixture = null;
  $("feed").replaceChildren();
}
function ensureAnalytics() {
  const id = fixtureId(latest());
  if (!id || analytics?.matchId === id || pending?.id === id || analyticsError)
    return;
  trackedFixture = id;
  const task = { id, version: epoch, events: new Map() };
  pending = task;
  api(base + "/analytics?matchId=" + id)
    .then((d) => {
      if (
        pending !== task ||
        epoch !== task.version ||
        fixtureId(latest()) !== id
      )
        return;
      const map = new Map(d.balls.map((b) => [b.seq, b]));
      for (const b of task.events.values()) map.set(b.seq, b);
      analytics = {
        ...d,
        balls: [...map.values()].sort((a, b) => a.seq - b.seq),
      };
      pending = null;
      save(true);
      if (mode !== "feed") showFeed();
    })
    .catch(() => {
      if (pending !== task || epoch !== task.version) return;
      pending = null;
      analyticsError = "Full scorecard unavailable. Reconnect or retry.";
      if (mode !== "feed") showFeed();
    });
}
function noteAnalytics(b) {
  const id = fixtureId(b.score);
  if (trackedFixture !== null && trackedFixture !== id) resetAnalytics();
  if (pending?.id === id) pending.events.set(b.seq, compact(b));
  if (analytics?.matchId === id && b.seq > analytics.balls.at(-1)?.seq)
    analytics.balls.push(compact(b));
}
function showFeed() {
  let s = latest();
  if (!s) return;
  const root = $("feed");
  $("commentary-filter").hidden = mode !== "feed";
  if (mode === "feed") {
    root.classList.remove("advanced-feed");
    root.innerHTML =
      balls
        .filter(
          (b) => b.innings === s.innings && matchesFilter(b, commentaryFilter),
        )
        .slice(-30)
        .reverse()
        .map(
          (b) =>
            '<div class="row"><time>' +
            (b.over - 1) +
            "." +
            b.ball +
            "</time>" +
            dot(b.x) +
            "<div><b>" +
            esc(b.bowler) +
            " to " +
            esc(b.batter) +
            "</b><p>" +
            (b.ai ? "✦ " : "") +
            esc(b.commentary) +
            "</p></div></div>",
        )
        .join("") ||
      '<p class="pad">No matching deliveries in the recent feed.</p>';
    return;
  }
  root.classList.add("advanced-feed");
  if (analytics?.matchId !== fixtureId(s)) {
    ensureAnalytics();
    root.innerHTML = analyticsError
      ? '<div class="stat-empty"><p>' +
        analyticsError +
        '</p><button id="retry-stats">Retry</button></div>'
      : '<div class="stat-empty" role="status"><img src="ball.svg" alt="" width="36"><p>Loading full match scorecard…</p></div>';
    if ($("retry-stats"))
      $("retry-stats").onclick = () => {
        analyticsError = "";
        showFeed();
      };
    return;
  }
  showAnalytics(
    root,
    mode,
    analytics,
    chosenInnings,
    s,
    (id) => {
      chosenInnings = id;
      showFeed();
    },
    dot,
  );
}
document.querySelectorAll(".tabs button").forEach((btn) => {
  btn.setAttribute("aria-pressed", String(btn.classList.contains("active")));
  btn.onclick = () => {
    document.querySelectorAll(".tabs button").forEach((b) => {
      b.classList.toggle("active", b === btn);
      b.setAttribute("aria-pressed", String(b === btn));
    });
    mode = btn.dataset.mode;
    flash($("feed"));
    $("feed").replaceChildren();
    showFeed();
  };
});
function predict() {
  let s = latest(),
    over = Math.floor(s.legal / 6) + 1 + Number(s.started),
    innings = s.innings,
    p = data.picks.find((v) => v.innings === innings && v.over === over);
  let text =
    s.done ||
    (s.format === "Test"
      ? s.elapsed + (over - 1) * 6 >= 2700
      : over > (s.maxOvers || 5))
      ? "Predictions reopen next innings."
      : "How many runs in <b>over " +
        over +
        '?</b><div class="options">' +
        ["0-5", "6-10", "11+"]
          .map(
            (b) =>
              "<button " +
              (p ? "disabled" : "") +
              ' class="' +
              (p?.bucket === b ? "selected" : "") +
              '">' +
              b +
              "</button>",
          )
          .join("") +
        "</div><small>" +
        (p
          ? "Submitted • " + p.bucket + " runs"
          : "Correct +10 pts · Adjacent +3 pts") +
        "</small>";
  let prev = data.picks.find((v) => v.points != null);
  if (prev)
    text +=
      "<p>Last pick · " +
      (prev.points < 0 ? "Void" : "+" + prev.points + " pts") +
      "</p>";
  if ($("prediction").dataset.text === text) return;
  $("prediction").dataset.text = text;
  $("prediction").innerHTML = '<div class="pad">' + text + "</div>";
  $("prediction")
    .querySelectorAll("button")
    .forEach(
      (btn) =>
        (btn.onclick = async () => {
          if (!signed()) return;
          try {
            const version = epoch;
            data.picks.unshift(
              await api(base + "/predictions", {
                over,
                innings,
                bucket: btn.textContent,
              }),
            );
            if (version !== epoch) return;
            predict();
            flash($("prediction"));
            toast("Prediction submitted");
          } catch (e) {
            toast(e.message);
          }
        }),
    );
}
let ranks = new Map(),
  lastMessage;
function panels() {
  $("ranking").innerHTML =
    data.rows
      .map(
        (r, i) =>
          '<div class="row"><b>' +
          (["🥇", "🥈", "🥉"][i] || i + 1) +
          "</b><div>" +
          esc(r.name) +
          "</div><b>" +
          r.points +
          " pts</b></div>",
      )
      .join("") ||
    '<div class="empty"><i data-lucide="medal"></i>Make a prediction to join the table.</div>';
  const nextRanks = new Map();
  data.rows.forEach((r, i) => {
    if (ranks.has(r.id) && ranks.get(r.id) !== i)
      flash($("ranking").children[i]);
    nextRanks.set(r.id, i);
  });
  ranks = nextRanks;
  const keep =
    $("messages").scrollHeight -
      $("messages").scrollTop -
      $("messages").clientHeight <
    32;
  $("messages").innerHTML =
    data.messages
      .map((m) => "<p><b>" + esc(m.name) + "</b> " + esc(m.text) + "</p>")
      .join("") || '<div class="empty">Start the conversation.</div>';
  if (keep || lastMessage == null)
    $("messages").scrollTop = $("messages").scrollHeight;
  const id = data.messages.at(-1)?.id;
  if (lastMessage != null && id !== lastMessage)
    flash($("messages").lastElementChild);
  lastMessage = id;
  if (data.summary) {
    $("summary").hidden = false;
    $("summary").innerHTML =
      "<h2>Series innings " +
      data.summary.innings +
      ' highlights</h2><div class="pad">' +
      data.summary.highlights.map((t) => "<p>" + esc(t) + "</p>").join("") +
      "</div>";
  }
  globalThis.lucide?.createIcons();
}
function save(force = false) {
  if (!force && Date.now() - saveAt < 4000) return;
  try {
    if (!balls.length) return;
    localStorage["score:" + selected] = JSON.stringify(balls);
    if (
      analytics &&
      analytics.matchId === fixtureId(latest()) &&
      analytics.balls.at(-1)?.seq === latest()?.seq
    ) {
      localStorage["card:" + selected] = JSON.stringify(analytics);
    }
    saveAt = Date.now();
  } catch {}
}
window.addEventListener("pagehide", () => save(true));
async function start() {
  const version = ++epoch;
  if (!data || connected) resetAnalytics();
  for (const id of feeds) $(id).setAttribute("aria-pressed", id === selected);
  alignSelectedCard();
  const refresh = () =>
    api("/api/matches")
      .then((d) => {
        if (version === epoch)
          for (const m of d.matches) if (m.id !== selected) updateCard(m.id, m);
      })
      .catch(() => {});
  refresh();

  try {
    let previous = latest()?.seq;
    const snapshot = await api(base);
    if (version !== epoch) return;
    if (!snapshot.user && sessionStorage.token) {
      sessionStorage.removeItem("token");
      toast("Session expired. Sign in again to chat or predict.");
    }
    if (!connected && data) resetAnalytics();
    data = snapshot;
    fans.reset();

    if (!snapshot.balls.length) throw Error("Waiting for first ball");
    if (!previous || previous > data.balls.at(-1)?.seq) {
      balls = data.balls;
      previous = 0;
    } else {
      for (let b of data.balls) {
        let old = balls.find((v) => v.seq === b.seq);
        if (old) Object.assign(old, b);
      }
    }
    updateCard(selected, latest());
    render();
    panels();
    const wsBase = getWsBase();

    socket = new WebSocket(
      wsBase +
        "/ws?cards=1&matchId=" +
        selected +
        "&since=" +
        (previous || latest()?.seq || 0),
    );
    let lastEvent = Date.now();
    if (!connected) $("live").textContent = "SYNCING";
    const targetSeq = snapshot.balls.at(-1).seq;
    function synced() {
      if (version !== epoch) return;
      lastEvent = Date.now();
      connected = true;
      reconnects = 0;
      $("cards").classList.remove("waiting");
      $("status").textContent = "● Connected";
      $("live").textContent = "● LIVE";
      $("connection-note").hidden = true;
    }
    socket.onopen = () => {
      if (version !== epoch) return;
      lastEvent = Date.now();
      if (latest().seq >= targetSeq) synced();
      else {
        connected = false;
        $("status").textContent = "Syncing missed balls…";
        $("live").textContent = "SYNCING";
      }
    };
    const currentSocket = socket;
    clearInterval(watchdog);
    watchdog = setInterval(() => {
      if (version !== epoch || socket !== currentSocket) return;
      if (Date.now() - lastEvent > (selected === "demo" ? 15000 : 40000))
        currentSocket.close();
    }, 3000);
    socket.onclose = () => {
      if (version === epoch) offline();
    };
    socket.onerror = () => {
      if (version === epoch && currentSocket.readyState === WebSocket.OPEN)
        currentSocket.close();
    };
    socket.onmessage = (e) => {
      if (version !== epoch) return;
      let m;
      try {
        m = JSON.parse(e.data);
      } catch {
        return;
      }
      if (m.type === "crowd") return fans.receive(m);
      if (m.type === "ball") lastEvent = Date.now();
      if (m.type === "card" && m.stream !== selected)
        updateCard(m.stream || selected, m.score, m.x);
      if (m.type === "ball") {
        if (m.seq <= latest()?.seq) return;
        if (m.seq !== latest().seq + 1) {
          socket.close();
          return;
        }
        const previousScore = latest();
        balls.push(m);
        if (!connected && m.seq >= targetSeq) synced();
        noteAnalytics(m);
        if (balls.length > 80) balls.shift();
        if (!connected && m.seq < targetSeq) return;
        updateCard(selected, m.score, m.x);
        render();
        if (connected && Date.now() - m.time < 2000)
          flash($("score").querySelector("strong"));
        save();
        if (connected && !document.hidden && Date.now() - m.time < 2000) {
          animateDelivery(m, selected);
          const event = celebration(m, previousScore);
          if (event) announceDelivery(event, m);
          let d = $("recent").querySelectorAll(".ball:not(.blank)");
          d[d.length - 1]?.classList.add("pop");
        }
      } else if (m.type === "commentary") {
        let b = balls.find((b) => b.seq === m.seq);
        if (b) {
          Object.assign(b, { commentary: m.commentary, ai: true });
          if (mode === "feed") showFeed();
        }
      } else if (m.type === "chat") {
        if (!data.messages.some((v) => v.id === m.id)) data.messages.push(m);
        data.messages = data.messages.slice(-50);
        panels();
      } else if (m.type === "leaderboard") {
        data.rows = m.rows;
        panels();
        if (data.user)
          api(base + "/picks")
            .then((d) => {
              if (version !== epoch) return;
              data.picks = d.picks;
              predict();
            })
            .catch(() => {});
      } else if (m.type === "innings_summary") {
        data.summary = m;
        panels();
      }
    };
    save(true);
  } catch {
    if (version !== epoch) return;
    if (!data) {
      try {
        const saved = JSON.parse(localStorage["score:" + selected] || "[]");
        if (!Array.isArray(saved) || !saved.at(-1)?.score) return offline();
        balls = saved;
        const card = JSON.parse(localStorage["card:" + selected] || "null");
        if (
          card?.matchId === fixtureId(latest()) &&
          card.balls?.at(-1)?.seq === latest().seq
        ) {
          analytics = card;
          trackedFixture = card.matchId;
        }
      } catch {
        balls = [];
        return offline();
      }
      data = { picks: [], rows: [], messages: [] };
      render();
      updateCard(selected, latest());
      panels();
    }
    offline();
  }
}
function offline() {
  clearInterval(watchdog);
  clearTimeout(retry);
  connected = false;
  $("live").textContent = "SAVED";
  $("loader").querySelector("p").textContent = "Reconnecting to the ground…";
  $("cards").classList.add("waiting");
  const delay =
    Math.min(12000, 1200 * 2 ** Math.min(4, reconnects++)) +
    Math.random() * 400;
  $("status").textContent =
    "Offline · retrying in " + Math.ceil(delay / 1000) + "s";
  const message = connectionMessage(balls.at(-1)?.time, !!latest());
  $("connection-title").textContent = message.title;
  $("connection-detail").textContent = message.detail;
  $("connection-note").hidden = false;
  retry = setTimeout(start, delay);
}
function signed() {
  if (!connected) {
    toast("Reconnect to continue");
    return false;
  }
  if (!data.user) {
    $("account").click();
    return false;
  }
  return true;
}
let metricsVersion = 0;
const mb = (n) => ((Number(n) || 0) / 1048576).toFixed(1) + " MiB";
async function refreshMetrics() {
  const version = ++metricsVersion;
  const status = $("metrics-status"),
    body = $("metrics-body");
  if (data?.user?.role !== "admin") return;
  status.textContent = "Reading server metrics…";
  try {
    const [a, d] = await Promise.all([
      api("/api/admin/ai/usage?stream=" + selected),
      api("/api/admin/database/stats"),
    ]);
    if (version !== metricsVersion || data?.user?.role !== "admin") return;
    const reason = !a.enabled
      ? "AI off / no key"
      : a.cooldownUntil > Date.now()
        ? "Provider cooldown"
        : a.total >= a.daily
          ? "Daily budget exhausted"
          : a.counts.commentary >= a.commentaryLimit
            ? "Commentary budget exhausted"
            : "Configured · quota available";
    const fields = [
      ["AI mode", a.mode],
      ["AI state", reason],
      ["Request budget", a.total + " / " + a.daily],
      ["Remaining", Math.max(0, a.daily - a.total)],
      ["Commentary calls", a.counts.commentary + " / " + a.commentaryLimit],
      ["Recent AI deliveries", a.recent.enhanced + " / " + a.recent.n],
      ["Connected sockets (this server)", a.connections],
      [
        "Redis",
        a.redis
          ? "Connected"
          : a.redisConfigured
            ? "Unavailable"
            : "Single-instance mode",
      ],
      ["Server uptime", Math.floor(a.uptime / 60) + " min"],
      [
        "Database connections / waiting",
        a.database.connected + " / " + a.database.waiting,
      ],
      ["Simulator", a.simulator],
      ...a.feeds.map((f) => [
        f.id + " · latest ball",
        f.ageMs === null
          ? "No ball yet"
          : (f.ageMs > 10000 ? "Delayed · " : "") +
            Math.floor(f.ageMs / 1000) +
            "s ago",
      ]),
      ["AI provider failures since start", a.provider.failures],
      ["Stored deliveries", d.balls.toLocaleString()],
      [
        "Hot / archived",
        d.hotBalls.toLocaleString() + " / " + d.archivedBalls.toLocaleString(),
      ],
      ["Compressed fixtures", d.archivedFixtures],
      ["Database size", mb(d.bytes)],
      ["Archive payload", mb(d.archiveBytes)],
    ];
    body.replaceChildren(
      ...fields.map(([k, v]) => {
        const row = document.createElement("div"),
          label = document.createElement("span"),
          value = document.createElement("b");
        label.textContent = k;
        value.textContent = v;
        row.append(label, value);
        return row;
      }),
    );
    $("metrics-progress").max = Math.max(1, a.daily);
    $("metrics-progress").value = Math.min(a.total, a.daily);
    status.textContent =
      "Updated " +
      new Date().toLocaleTimeString() +
      " · application budget, not provider quota";
  } catch (e) {
    if (version === metricsVersion)
      status.textContent = "Metrics unavailable. Try refresh after connecting.";
  }
}
$("metrics-refresh").onclick = refreshMetrics;
function authView() {
  let u = data?.user;
  $("title").textContent = u ? u.name : signup ? "Create account" : "Sign in";
  $("error").textContent = "";
  $("auth").hidden = $("switcher").hidden = !!u;
  authMode(signup, !!u);
  $("auth").elements.name.hidden = !signup;
  $("auth").elements.name.required = signup;
  $("submit").textContent = signup ? "Create account" : "Sign in";
  $("switcher").textContent = signup
    ? "Already registered? Sign in"
    : "New fan? Create account";
  $("logout").hidden = !u;
  $("accountfan").hidden = !u;
  $("simulate").hidden = u?.role !== "admin";
  $("metrics").hidden = u?.role !== "admin";
  if (u?.role === "admin") refreshMetrics();
}
$("account").onclick = () => {
  authView();
  $("modal").showModal();
};
$("close").onclick = () => $("modal").close();
$("switcher").onclick = () => {
  signup = !signup;
  authView();
};
$("auth").onsubmit = async (e) => {
  e.preventDefault();
  try {
    $("submit").disabled = $("switcher").disabled = true;
    $("submit").textContent = signup ? "Creating account…" : "Signing in…";
    let j = await api(
      "/api/auth/" + (signup ? "signup" : "login"),
      Object.fromEntries(new FormData(e.target)),
    );
    sessionStorage.token = j.token;
    location.reload();
  } catch (e) {
    $("error").textContent = e.message;
    $("submit").disabled = $("switcher").disabled = false;
    $("submit").textContent = signup ? "Create account" : "Sign in";
  }
};
$("logout").onclick = async () => {
  await api("/api/logout", {}).catch(() => {});
  sessionStorage.removeItem("token");
  location.reload();
};
$("simulate").onclick = () =>
  api(base + "/simulate", {})
    .then(() => $("modal").close())
    .catch((e) => toast(e.message));
for (let id of ["ask", "chat"])
  $(id).onsubmit = async (e) => {
    e.preventDefault();
    if (!signed()) return;
    if (!e.target.reportValidity()) return;
    let input = e.target.querySelector("input"),
      q = input.value;
    const version = epoch;
    if (id === "ask") $("answer").textContent = "Checking the scorecard…";
    try {
      let j = await api(
        base + "/" + id,
        id === "chat" ? { text: q } : { question: q },
      );
      if (version !== epoch) return;
      if (j.answer)
        $("answer").textContent =
          j.answer +
          (j.fallback
            ? " Using local stats. Try asking about the current score or top scorer."
            : "");
      input.value = "";
    } catch (e) {
      if (version !== epoch) return;
      if (id === "ask") $("answer").textContent = e.message;
      else toast(e.message);
    }
  };
$("chips").onclick = (e) => {
  if (e.target.tagName === "BUTTON") {
    $("ask").querySelector("input").value = e.target.textContent;
    $("ask").requestSubmit();
  }
};
$("voice").onclick = () => {
  let R = window.SpeechRecognition || window.webkitSpeechRecognition;
  if (!R) return toast("Voice input unavailable in this browser");
  let rec = new R();
  rec.lang = "en-IN";
  rec.onresult = (e) => {
    $("ask").querySelector("input").value = e.results[0][0].transcript;
    $("ask").requestSubmit();
  };
  rec.onerror = () => toast("Voice input unavailable");
  try {
    rec.start();
  } catch {
    toast("Microphone unavailable. Type your question instead.");
  }
};
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch(() => {});
$("bell").onclick = async () => {
  if (!signed()) return;
  try {
    if (!("serviceWorker" in navigator) || !("PushManager" in window))
      return toast("Wicket alerts unavailable in this browser");
    let reg = await Promise.race([
        navigator.serviceWorker.ready,
        new Promise((_, reject) => setTimeout(reject, 8000)),
      ]),
      p = await reg.pushManager.getSubscription();
    if (p) {
      await p.unsubscribe();
      toast("Wicket alerts disabled");
      return;
    }
    p = await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: data.key,
    });
    try {
      await api(base + "/push", p);
    } catch (e) {
      await p.unsubscribe();
      return toast(e.message);
    }
    toast("Wicket alerts enabled");
  } catch {
    toast("Allow notifications on HTTPS in a supported browser");
  }
};
const fans = fanZone({
  api,
  signed,
  toast,
  user: () => data?.user,
  markFavourite,
});
initPolish();
$("reconnect-now").onclick = () => {
  if (connected) return;
  clearTimeout(retry);
  if (socket) {
    socket.onclose = null;
    socket.onmessage = null;
    socket.close();
  }
  $("connection-title").textContent = "Reconnecting…";
  start();
};
window.addEventListener("online", () => {
  if (!connected && !$("connection-note").hidden) $("reconnect-now").click();
});
start();
