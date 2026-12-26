import { overs, rate, groupInnings, winEstimate } from "./analytics.js";
const esc = (v) =>
  String(v ?? "")
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const table = (caption, heads, rows) =>
  '<div class="stat-scroll" tabindex="0" aria-label="' +
  esc(caption) +
  '"><table class="stat-table"><caption>' +
  esc(caption) +
  "</caption><thead><tr>" +
  heads.map((x) => '<th scope="col">' + esc(x) + "</th>").join("") +
  "</tr></thead><tbody>" +
  rows
    .map(
      (r) =>
        "<tr>" +
        r
          .map((x, i) =>
            i === 0
              ? '<th scope="row">' + esc(x) + "</th>"
              : "<td>" + esc(x) + "</td>",
          )
          .join("") +
        "</tr>",
    )
    .join("") +
  "</tbody></table></div>";
const section = (title, body) =>
  '<section class="stat-section"><h3>' + title + "</h3>" + body + "</section>";
const muted = (text) => '<p class="stat-note">' + esc(text) + "</p>";
const metric = (name, value) =>
  "<div><span>" +
  esc(name) +
  "</span><strong>" +
  esc(value) +
  "</strong></div>";
const statsCards = (entries) =>
  '<div class="stat-metrics">' +
  entries.map((e) => metric(...e)).join("") +
  "</div>";
const bars = (rows, label) => {
  const max = Math.max(1, ...rows.map((r) => r.value));
  return (
    '<div class="stat-bars" aria-label="' +
    esc(label) +
    '">' +
    rows
      .map(
        (r) =>
          '<div class="stat-bar-row"><span>' +
          esc(r.label) +
          '</span><div class="stat-track"><div style="width:' +
          (100 * r.value) / max +
          '%"></div></div><b>' +
          esc(r.value) +
          "</b></div>",
      )
      .join("") +
    "</div>"
  );
};
function scorecard(i) {
  return (
    statsCards([
      ["Score", i.runs + "/" + i.wickets],
      ["Overs", overs(i.legal)],
      ["CRR", rate(i.runs, i.legal)],
      ["Extras", Object.values(i.extra).reduce((a, b) => a + b, 0)],
    ]) +
    table(
      i.team +
        " batting — " +
        (i.declared ? "declared" : i.done ? "completed" : "in progress"),
      ["Batter", "R", "B", "4s", "6s", "SR"],
      i.batting.map((p) => [
        p.name +
          (i.active.includes(p.name) ? " *" : "") +
          (p.out ? " · " + p.dismissal : " · not out"),
        p.r,
        p.b,
        p.f,
        p.s,
        rate(p.r, p.b, 100),
      ]),
    ) +
    muted("* Active batter. Dismissal type is not recorded by the simulator.") +
    section(
      "Extras",
      muted(
        "Wides " +
          i.extra.Wd +
          " · No-balls " +
          i.extra.Nb +
          " · Other " +
          i.extra.other,
      ),
    ) +
    section(
      "Yet to bat",
      muted(i.yet.join(" · ") || "All batters have appeared."),
    ) +
    table(
      "Bowling",
      ["Bowler", "O", "M", "R", "W", "Econ"],
      i.bowling.map((p) => [
        p.name,
        overs(p.legal),
        p.m,
        p.r,
        p.w,
        rate(p.r, p.legal),
      ]),
    ) +
    section(
      "Fall of wickets",
      i.falls.length
        ? table(
            "Dismissals",
            ["Batter", "Score", "Overs"],
            i.falls.map((f) => [f.name, f.runs + "/" + f.wicket, f.overs]),
          )
        : muted("No wickets yet."),
    ) +
    section(
      "Partnership",
      i.done
        ? muted("Innings closed.")
        : statsCards([
            ["Runs", i.current.runs],
            ["Balls", i.current.balls],
            ["At crease", i.active.join(" & ") || "—"],
          ]),
    )
  );
}
function squadsView(squads) {
  return (
    muted("Simulated playing XI · lineup roles are assigned for the demo.") +
    Object.entries(squads)
      .map(([team, players]) =>
        table(
          team + " · Playing XI",
          ["Player", "Role"],
          players.map((p) => [
            p.name +
              (p.captain
                ? " (C)"
                : p.viceCaptain
                  ? " (VC)"
                  : p.keeper
                    ? " (WK)"
                    : ""),
            p.role,
          ]),
        ),
      )
      .join("")
  );
}
function stats(i) {
  const top = [...i.batting].sort((a, b) => b.r - a.r)[0],
    best = [...i.bowling].sort((a, b) => b.w - a.w || a.r - b.r)[0];
  return (
    statsCards([
      ["Top scorer", top ? top.name + " · " + top.r : "—"],
      ["Best bowling", best ? best.name + " · " + best.w + " wickets" : "—"],
      ["Fours", i.batting.reduce((n, p) => n + p.f, 0)],
      ["Sixes", i.batting.reduce((n, p) => n + p.s, 0)],
      [
        "Dot balls",
        i.overRows.flatMap((o) => o.balls).filter((x) => x === 0).length,
      ],
      ["Run rate", rate(i.runs, i.legal)],
    ]) +
    section(
      "Batting contribution",
      bars(
        i.batting.map((p) => ({ label: p.name, value: p.r })),
        "Batting runs",
      ),
    ) +
    section(
      "Partnerships",
      i.stands.length
        ? table(
            "Runs per stand",
            ["Stand", "Runs", "Legal balls"],
            i.stands.map((p, j) => [
              j + 1 + ". " + (p.names.join(" & ") || "Extras"),
              p.runs,
              p.balls,
            ]),
          )
        : muted("No partnerships recorded yet."),
    )
  );
}
const graphColors = ["#2563eb", "#0e9384", "#a855f7", "#c27803"];
function canvasChart(el, series, kind) {
  const width = Math.max(280, el.clientWidth || 480),
    height = 190,
    dpr = Math.min(2, devicePixelRatio || 1);
  el.width = width * dpr;
  el.height = height * dpr;
  const c = el.getContext("2d");
  c.scale(dpr, dpr);
  const left = 40,
    right = 12,
    top = 16,
    bottom = 30,
    w = width - left - right,
    h = height - top - bottom;
  const maxX = Math.max(
    1,
    ...series.flatMap((s) =>
      s.points.map((p) => (kind === "manhattan" ? Math.ceil(p.x) : p.x)),
    ),
  );
  const maxY = Math.max(1, ...series.flatMap((s) => s.points.map((p) => p.y)));
  const step = Math.max(1, Math.ceil(maxY / 4)),
    ceiling = step * 4;
  const X = (x) => left + (x / maxX) * w,
    Y = (y) => top + h - (y / ceiling) * h;
  c.font = "11px sans-serif";
  c.textAlign = "right";
  c.fillStyle = "#52637c";
  for (let i = 0; i <= 4; i++) {
    const y = Y(i * step);
    c.strokeStyle = "#e2e8f0";
    c.beginPath();
    c.moveTo(left, y);
    c.lineTo(left + w, y);
    c.stroke();
    c.fillText(i * step, left - 5, y + 4);
  }
  c.textAlign = "center";
  for (let i = 0; i <= 4; i++) {
    const x = (maxX * i) / 4;
    c.fillText(Number(x.toFixed(1)), X(x), height - 10);
  }
  series.forEach((s, j) => {
    c.strokeStyle = c.fillStyle = graphColors[j % graphColors.length];
    if (kind === "manhattan") {
      const bw = Math.max(1, (w / maxX) * 0.72);
      for (const p of s.points) {
        c.fillRect(X(p.x) - bw / 2, Y(p.y), bw, Math.max(1, Y(0) - Y(p.y)));
        if (p.wickets) {
          c.fillStyle = "#d92d4c";
          c.beginPath();
          c.arc(X(p.x), Math.max(top + 3, Y(p.y) - 5), 3, 0, Math.PI * 2);
          c.fill();
          c.fillStyle = graphColors[j % graphColors.length];
        }
      }
    } else {
      c.lineWidth = 2.5;
      c.beginPath();
      s.points.forEach((p, k) =>
        k ? c.lineTo(X(p.x), Y(p.y)) : c.moveTo(X(p.x), Y(p.y)),
      );
      c.stroke();
      if (s.points.length) {
        let p = s.points.at(-1);
        c.beginPath();
        c.arc(X(p.x), Y(p.y), 3, 0, Math.PI * 2);
        c.fill();
      }
    }
  });
}
function graphs(root, i, innings, s) {
  const estimate = winEstimate(s);
  const legend = innings
    .map(
      (v, j) =>
        '<span><i style="background:' +
        graphColors[j % graphColors.length] +
        '"></i>' +
        esc(v.team + " innings " + v.ordinal) +
        "</span>",
    )
    .join("");
  root.innerHTML =
    section(
      "Runs per over · Manhattan",
      '<canvas class="stat-chart" id="manhattan" role="img" aria-label="Runs per over, red dots mark wickets"></canvas>' +
        muted("Red dot = wicket in that over · horizontal axis: overs"),
    ) +
    section(
      "Cumulative runs · Worm",
      '<div class="chart-legend">' +
        legend +
        '</div><canvas class="stat-chart" id="worm" role="img" aria-label="Cumulative innings runs by over"></canvas>',
    ) +
    section(
      "Run rate trend",
      '<canvas class="stat-chart" id="runrate" role="img" aria-label="Current run rate after each over"></canvas>',
    ) +
    section(
      "Partnership runs",
      i.stands.length
        ? bars(
            i.stands.map((p, j) => ({
              label: "Stand " + (j + 1),
              value: p.runs,
            })),
            "Partnership runs",
          )
        : muted("No stands yet."),
    ) +
    section(
      "Live match win probability",
      estimate
        ? statsCards([
            [estimate.team, estimate.p + "%"],
            [
              (s.sides || []).find((t) => t !== estimate.team) || "Opponent",
              100 - estimate.p + "%",
            ],
          ]) + muted(estimate.label + " · not betting advice.")
        : muted(
            "Available during a limited-overs chase or after a decisive result. No reliable estimate for this innings.",
          ),
    ) +
    '<details class="stat-details"><summary>Graph data (selected innings)</summary>' +
    table(
      "Over statistics",
      ["Over", "Runs", "Wkts", "Total", "CRR"],
      i.overRows.map((o) => [
        o.over,
        o.runs,
        o.wickets,
        o.cumulative,
        o.rate.toFixed(2),
      ]),
    ) +
    "</details>";
  const series = (v, key) => ({
    points: [
      { x: 0, y: 0 },
      ...v.overRows.map((o) => ({ x: o.totalLegal / 6, y: o[key] })),
    ],
  });
  canvasChart(
    root.querySelector("#manhattan"),
    [
      {
        points: i.overRows.map((o) => ({
          x: o.over - 0.5,
          y: o.runs,
          wickets: o.wickets,
        })),
      },
    ],
    "manhattan",
  );
  canvasChart(
    root.querySelector("#worm"),
    innings.map((v) => series(v, "cumulative")),
    "line",
  );
  canvasChart(root.querySelector("#runrate"), [series(i, "rate")], "line");
}
export function showAnalytics(root, mode, data, chosen, s, onChoose, dot) {
  const innings = groupInnings(
    data.balls.filter((b) => b.seq <= s.seq),
    data.squads,
  );
  if (!innings.length) {
    root.innerHTML = muted("Waiting for the first delivery.");
    return;
  }
  const i = innings.find((v) => v.id === chosen) || innings.at(-1);
  const controls =
    '<div class="stat-controls"><label for="innings-choice">Innings</label><select id="innings-choice">' +
    innings
      .map(
        (v) =>
          '<option value="' +
          v.id +
          '" ' +
          (v === i ? "selected" : "") +
          "> " +
          esc(v.team) +
          " · innings " +
          v.ordinal +
          " (" +
          v.runs +
          "/" +
          v.wickets +
          ")</option>",
      )
      .join("") +
    "</select></div>";
  // Keep the controls mounted while the next ball arrives, so keyboard focus stays put.
  if (!root.querySelector(".stat-body")) {
    root.innerHTML =
      '<div class="stat-wrap">' +
      controls +
      '<div class="stat-body"></div></div>';
  }
  const sel = root.querySelector("#innings-choice"),
    prevFocus = document.activeElement === sel;
  const options = new DOMParser()
    .parseFromString(controls, "text/html")
    .querySelector("select").innerHTML;
  if (sel.innerHTML !== options) sel.innerHTML = options;
  sel.value = String(i.id);
  sel.onchange = () => onChoose(Number(sel.value));
  if (prevFocus) sel.focus({ preventScroll: true });
  sel.parentElement.hidden = mode === "squads";
  const body = root.querySelector(".stat-body");
  if (mode === "graphs") {
    const open = body.querySelector("details")?.open;
    graphs(body, i, innings, s);
    if (open) body.querySelector("details").open = true;
  } else if (mode === "card") body.innerHTML = scorecard(i);
  else if (mode === "squads") body.innerHTML = squadsView(data.squads);
  else if (mode === "stats") body.innerHTML = stats(i);
  else
    body.innerHTML = [...i.overRows]
      .reverse()
      .map((o) =>
        section(
          "Over " +
            o.over +
            " · " +
            o.runs +
            " runs · " +
            o.wickets +
            " wickets",
          '<div class="over-dots">' + o.balls.map(dot).join("") + "</div>",
        ),
      )
      .join("");

  if (mode === "card" || mode === "squads") {
    for (const cell of body.querySelectorAll(".stat-table tbody th")) {
      const label = cell.textContent;
      for (const [team, players] of Object.entries(data.squads || {})) {
        const player = players.find(
          (p) => label === p.name || label.startsWith(p.name + " "),
        );
        if (!player) continue;
        const link = document.createElement("a");
        link.href =
          "/profiles.html?" +
          new URLSearchParams({ team, player: player.name });
        link.textContent = player.name;
        link.style.color = "var(--accent)";
        cell.replaceChildren(link, label.slice(player.name.length));
        break;
      }
    }
  }
}
