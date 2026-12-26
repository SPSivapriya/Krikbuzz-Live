import { replay, compare } from "./replay.js";
const view = document.getElementById("view"),
  root = "/api/history/matches",
  fmt = (n) => Math.floor(n / 6) + "." + (n % 6);
const esc = (x) =>
  String(x)
    .replaceAll("&", "&amp;")
    .replaceAll("<", "&lt;")
    .replaceAll(">", "&gt;")
    .replaceAll('"', "&quot;");
const stamp = (t) =>
  t ? new Date(t).toLocaleString("en-IN") : "Date unavailable";
const query = new URLSearchParams(location.search);
function url(changes) {
  let q = new URLSearchParams(query);
  for (let [k, v] of Object.entries(changes)) v ? q.set(k, v) : q.delete(k);
  return "?" + esc(q.toString());
}
async function fetchData(path, signal) {
  let response = await fetch(path, {
    signal,
    headers: { Authorization: "Bearer " + (sessionStorage.token || "") },
  });
  if (!response.ok) throw Error("Unavailable");
  return response.json();
}
function card(m) {
  return (
    '<div class="tools"><b>Match ' +
    m.id +
    " · " +
    esc(m.format) +
    "</b><small>" +
    stamp(m.completed) +
    "</small></div>" +
    m.innings
      .map(
        (i) =>
          '<div class="club"><img alt="" src="' +
          clubs[i.team][1] +
          '.svg">' +
          esc(i.team) +
          "<b>" +
          i.runs +
          "/" +
          i.wickets +
          (i.declared ? " dec" : "") +
          "</b><small>" +
          fmt(i.legal) +
          " ov</small></div>",
      )
      .join("") +
    '<p class="result">' +
    esc(m.result) +
    "</p>"
  );
}
function links(m, active) {
  return (
    '<div class="actions">' +
    ["Scorecard", "Commentary", "Highlights", "Replay", "Compare"]
      .map(
        (t) =>
          '<a class="' +
          (t === active ? "on" : "") +
          '" href="' +
          url({ id: m.id, tab: t }) +
          '">' +
          t +
          "</a>",
      )
      .join("") +
    "</div>"
  );
}
async function list() {
  let d = await fetchData(root + "?" + query);
  view.innerHTML =
    '<section class="banner"><h1>Match history</h1><p>' +
    d.total +
    ' completed matches · Simulated series</p><a href="/profiles.html">Teams &amp; players →</a></section><div id="filters"><select id="format" aria-label="Match format"><option value="">All formats</option><option>T20</option><option>ODI</option><option>Test</option><option>T5</option></select><select id="team" aria-label="Team"><option value="">All teams</option>' +
    Object.keys(clubs)
      .map((t) => "<option>" + esc(t) + "</option>")
      .join("") +
    '</select><select aria-label="Filter by result" id="winner"><option value="">All results</option>' +
    Object.keys(clubs)
      .map((t) => '<option value="' + t + '">' + t + " wins</option>")
      .join("") +
    '<option>Tie</option><option>Draw</option></select><label>UTC date <input id="date" type="date"></label><a href="/history.html">Clear</a></div><div id="grid">' +
    (d.matches
      .map((m) => "<article>" + card(m) + links(m) + "</article>")
      .join("") ||
      "<article>No completed matches here yet. Check back after a match finishes or clear your filters.</article>") +
    '</div><div class="tools">' +
    (d.page > 1
      ? '<a href="' + url({ page: d.page - 1 }) + '">← Previous</a>'
      : "") +
    (d.pages ? "Page " + d.page + " of " + d.pages : "") +
    (d.hasMore
      ? '<a href="' + url({ page: d.page + 1 }) + '">Next →</a>'
      : "") +
    "</div>";
  for (let [id, key] of [
    ["winner", "result"],
    ["format", "format"],
    ["team", "team"],
    ["date", "date"],
  ]) {
    let el = document.getElementById(id);
    el.value = query.get(key) || "";
    el.onchange = () => {
      query.set(key, el.value);
      query.delete("page");
      location.search = query.toString();
    };
  }
}
function table(cols, rows) {
  return (
    "<table><thead><tr>" +
    cols.map((c) => "<th>" + c + "</th>").join("") +
    "</tr></thead><tbody>" +
    rows
      .map(
        (row) =>
          "<tr>" + row.map((x) => "<td>" + esc(x) + "</td>").join("") + "</tr>",
      )
      .join("") +
    "</tbody></table>"
  );
}
function stats(i) {
  return (
    "<h2>" +
    esc(i.team) +
    " · " +
    i.runs +
    "/" +
    i.wickets +
    "</h2>" +
    table(
      ["Batter", "R", "B", "4s", "6s", "SR"],
      i.players.map((p) => [
        p.name + (p.out ? " · out" : p.b ? " *" : ""),
        p.r,
        p.b,
        p.f,
        p.s,
        p.b ? ((100 * p.r) / p.b).toFixed(1) : "–",
      ]),
    ) +
    "<p>Extras " +
    i.extras +
    " · " +
    i.overs +
    " overs · Run rate " +
    i.rate +
    "</p>" +
    table(
      ["Bowler", "O", "R", "W", "Econ"],
      i.bowling.map((p) => [
        p.name,
        fmt(p.legal),
        p.r,
        p.w,
        p.legal ? ((6 * p.r) / p.legal).toFixed(2) : "–",
      ]),
    ) +
    "<p>Fall of wickets · " +
    (i.fall.map(esc).join(", ") || "None") +
    "</p>"
  );
}
async function detail(id) {
  let m = await fetchData(root + "/" + encodeURIComponent(id)),
    tab = query.get("tab") || "Scorecard";
  view.innerHTML =
    '<a class="btn" href="' +
    url({ id: null, tab: null }) +
    '">← All matches</a><article style="margin-top:22px">' +
    card(m) +
    links(m, tab) +
    '</article><article><div id="selectors" class="actions"></div><div id="body"></div></article>';
  let body = document.getElementById("body"),
    selectors = document.getElementById("selectors");
  if (tab === "Compare") return compare(body, m.innings);
  let stop = () => {};
  if (tab === "Highlights") {
    body.innerHTML = m.innings
      .map(
        (i) =>
          "<h2>Innings " +
          i.ordinal +
          " · " +
          esc(i.team) +
          "</h2>" +
          (i.highlights.length
            ? i.highlights.map((t) => "<p>✦ " + esc(t) + "</p>").join("")
            : "<p>No saved highlights for this innings.</p>"),
      )
      .join("");
    return;
  }
  function select(i) {
    selectors.innerHTML = "";
    for (let item of m.innings) {
      let button = document.createElement("button");
      button.className = "btn";
      button.textContent = item.ordinal + " · " + item.team;
      button.disabled = i === item;
      button.onclick = () => select(item);
      selectors.append(button);
    }
    if (tab === "Replay") {
      stop();
      stop = replay(body, i, (cursor, signal) =>
        fetchData(
          root + "/" + m.id + "/balls?limit=100&innings=" + i.id + cursor,
          signal,
        ),
      );
      return;
    }
    if (tab !== "Commentary") {
      body.innerHTML = stats(i);
      const teams = [i.team, m.innings.find((v) => v.team !== i.team)?.team];
      body.querySelectorAll("table").forEach((table, j) => {
        if (!teams[j]) return;
        table.querySelectorAll("tbody tr").forEach((tr, k) => {
          const name = (j ? i.bowling : i.players)[k].name,
            cell = tr.cells[0];
          const a = document.createElement("a");
          a.href =
            "/profiles.html?" +
            new URLSearchParams({ team: teams[j], player: name });
          a.style.color = "var(--accent)";
          a.textContent = name;
          cell.replaceChildren(a, cell.textContent.slice(name.length));
        });
      });
      return;
    }
    body.innerHTML = '<div></div><button class="btn">Load older balls</button>';
    let more = body.lastChild,
      rows = body.firstChild,
      cursor = "";
    more.onclick = async () => {
      more.disabled = true;
      more.textContent = "Loading…";
      try {
        let d = await fetchData(
          root + "/" + m.id + "/balls?innings=" + i.id + cursor,
        );
        rows.insertAdjacentHTML(
          "beforeend",
          d.balls
            .map(
              (b) =>
                '<div class="row"><time>' +
                (b.over - 1) +
                "." +
                b.ball +
                '</time><span class="ball">' +
                esc(b.x) +
                "</span><div>" +
                esc(b.commentary) +
                "<p>" +
                b.score.runs +
                "/" +
                b.score.wickets +
                "</p></div></div>",
            )
            .join(""),
        );
        cursor = "&before=" + d.next;
        more.hidden = !d.next;
        more.textContent = "Load older balls";
      } catch {
        more.textContent = "Retry";
      }
      more.disabled = false;
    };
    more.click();
  }
  select(m.innings[0]);
}
view.innerHTML =
  '<div id="loader"><img src="ball.svg" width="45" alt="">Loading matches…</div>';
(query.has("id") ? detail(query.get("id")) : list()).catch(
  () =>
    (view.innerHTML =
      '<article>History unavailable. Check your connection or <a href="/history.html">reset filters</a>.</article>'),
);
