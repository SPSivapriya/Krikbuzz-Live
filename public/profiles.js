import { rosters } from "./rosters.js";
import { opponent, result, performance, totals } from "./profile-stats.js";
const $ = (id) => document.getElementById(id);
const query = new URLSearchParams(location.search);
const team = query.get("team"),
  name = query.get("player");
const teams = Object.keys(rosters);
const link = (t, p) =>
  "/profiles.html?" +
  new URLSearchParams(p ? { team: t, player: p } : { team: t });
function add(parent, tag, text, cls) {
  const el = document.createElement(tag);
  if (text != null) el.textContent = text;
  if (cls) el.className = cls;
  parent.append(el);
  return el;
}
function tile(parent, t, p) {
  const a = add(parent, "a", null, "tile");
  a.href = link(t, p?.name);
  a.classList.add(p ? "player-tile" : "team-tile");
  if (!p) {
    const flag = add(a, "img");
    flag.src = clubs[t][1] + ".svg";
    flag.alt = "";
  } else
    add(
      a,
      "span",
      p.name
        .split(" ")
        .map((s) => s[0])
        .join(""),
      "avatar",
    );
  const info = add(a, "div");
  add(info, "b", p ? p.name : t);
  add(
    info,
    "small",
    p
      ? t + " · " + p.role + (p.captain ? " · C" : p.viceCaptain ? " · VC" : "")
      : clubs[t][0] + " · " + rosters[t].length + " players",
  );
  add(a, "span", "›");
}
function directory() {
  const input = add($("directory"), "input");
  input.type = "search";
  input.placeholder = "Search a team or player";
  input.setAttribute("aria-label", input.placeholder);
  const grid = add($("directory"), "div", null, "tiles");
  input.oninput = () => {
    grid.replaceChildren();
    const q = input.value.trim().toLowerCase().replaceAll(".", "");
    for (const t of teams) {
      if ((t + " " + clubs[t][0]).toLowerCase().includes(q)) tile(grid, t);
      if (q)
        for (const p of rosters[t])
          if (p.name.toLowerCase().replaceAll(".", "").includes(q))
            tile(grid, t, p);
    }
    if (!grid.childElementCount)
      add(grid, "p", "No matches. Try a surname or team code.");
  };
  input.oninput();
}
const games = new Map(),
  cards = new Map();
let page = 1,
  hasMore = true,
  generation = 0,
  active;
async function fetchJson(path, signal) {
  const r = await fetch("/api/history/" + path, { signal });
  if (!r.ok)
    throw Object.assign(Error("History unavailable"), { status: r.status });
  return r.json();
}
function filtered() {
  return [...games.values()].filter(
    (m) =>
      (!$("format").value || m.format === $("format").value) &&
      (!$("against").value || opponent(m, team) === $("against").value),
  );
}
function render() {
  const matched = filtered();
  const list = name ? matched.filter((m) => cards.has(m.id)) : matched;
  const summary = $("summary"),
    recent = $("recent");
  summary.replaceChildren();
  recent.replaceChildren();
  const missing = name && matched.length > list.length;
  $("more").hidden = !(missing || hasMore);
  $("more").textContent = missing
    ? "Include next 5 scorecards"
    : "Load older matches";
  $("status").textContent =
    list.length +
    " completed match" +
    (list.length === 1 ? "" : "es") +
    " included" +
    (missing || hasMore
      ? " · Partial record"
      : " · Full saved history for these filters");
  if (!list.length) {
    add(
      summary,
      "p",
      missing
        ? "Load scorecards to see these performances."
        : "No matching fixtures in the loaded history.",
    );
    return;
  }
  const values = name
    ? totals(list.map((m) => cards.get(m.id)))
    : { Wins: 0, Losses: 0, Ties: 0, Draws: 0 };
  if (!name)
    for (const m of list)
      values[
        { Win: "Wins", Loss: "Losses", Tie: "Ties", Draw: "Draws" }[
          result(m, team)
        ]
      ]++;
  const metrics = add(summary, "div", null, "metrics13");
  for (const [key, n] of Object.entries(values)) {
    const d = add(metrics, "div");
    add(d, "small", key);
    add(d, "strong", n);
  }
  add(recent, "h2", name ? "Recent performances" : "Recent results");
  for (const m of list.slice(0, 5)) {
    const a = add(recent, "a", null, "game");
    a.href = "/history.html?id=" + encodeURIComponent(m.id);
    const left = add(a, "div");
    add(left, "b", "vs " + (opponent(m, team) || "Unknown"));
    add(left, "small", m.format + " · Match " + m.id);
    if (name) {
      const g = cards.get(m.id);
      const bat = g.batting
        .map((p) => p.r + (p.out ? "" : "*") + " (" + p.b + ")")
        .join(" & ");
      const bowl = g.bowling.map((p) => p.w + "/" + p.r).join(" & ");
      add(
        a,
        "span",
        [bat && "Bat " + bat, bowl && "Bowl " + bowl]
          .filter(Boolean)
          .join(" · ") || "Did not bat or bowl",
      );
    } else add(a, "span", m.result);
    add(a, "b", result(m, team), result(m, team));
  }
  if (name)
    add(
      recent,
      "small",
      "* Not out · Bowling figures show wickets/runs. Average uses dismissals. A dash means insufficient data.",
    );
}
async function load(reset = false) {
  const version = ++generation;
  active?.abort();
  active = new AbortController();
  const signal = AbortSignal.any([active.signal, AbortSignal.timeout(25000)]);
  if (reset) {
    page = 1;
    hasMore = true;
    games.clear();
    cards.clear();
    $("recent").replaceChildren();
    $("summary").replaceChildren();
  }
  $("more").disabled = true;
  $("status").textContent = "Loading completed matches…";
  const query = new URLSearchParams({ page, limit: name ? 5 : 50 });
  if ($("format").value) query.set("format", $("format").value);
  if ($("against").value) query.set("opponent", $("against").value);
  try {
    let data;
    if (name) {
      try {
        data = await fetchJson(
          "players/" +
            encodeURIComponent(team) +
            "/" +
            encodeURIComponent(name) +
            "/stats?" +
            query,
          signal,
        );
      } catch (error) {
        if (![404, 401].includes(error.status)) throw error;
      }
    }
    if (!data) {
      query.set("team", team);
      data = await fetchJson("matches?" + query, signal);
      if (name)
        data.cards = await Promise.all(
          data.matches
            .slice(0, 5)
            .map(async (m) =>
              performance(
                await fetchJson("matches/" + m.id, signal),
                team,
                name,
              ),
            ),
        );
    }
    if (version !== generation) return;
    for (const m of data.matches) games.set(m.id, m);
    for (const card of data.cards || []) cards.set(card.id, card);
    hasMore = data.hasMore;
    page++;
    render();
  } catch (error) {
    if (version !== generation) return;
    render();
    $("status").textContent =
      "Could not finish loading history. Results may be incomplete.";
    $("more").hidden = false;
    $("more").textContent = "Retry";
  } finally {
    if (version === generation) $("more").disabled = false;
  }
}
function profile() {
  const player = rosters[team].find((p) => p.name === name);
  $("back").href = name ? link(team) : "/profiles.html";
  $("back").textContent = "← " + (name ? team : "All teams");
  document.querySelector("h1").textContent = name || team;
  document.title = (name || team) + " · Krikbuzz Live";
  $("subtitle").textContent = name
    ? team + " · " + (player?.role || "Historical player")
    : "Team record · Playing XI";
  $("panel").hidden = false;
  for (const t of teams) if (t !== team) $("against").add(new Option(t, t));
  for (const el of [$("format"), $("against")]) el.onchange = () => load(true);
  $("more").onclick = () => load();
  if (!name) {
    add($("squad"), "h2", "Playing XI");
    const grid = add($("squad"), "div", null, "tiles");
    for (const p of rosters[team]) tile(grid, team, p);
  }
  load();
}
if (teams.includes(team)) profile();
else directory();
