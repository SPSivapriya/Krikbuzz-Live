export async function timeline(load, signal) {
  const rows = [];
  let before = Infinity;
  while (true) {
    const { balls, next } = await load(
      before === Infinity ? "" : "&before=" + before,
      signal,
    );
    for (const b of balls) {
      if (!Number.isSafeInteger(b.seq) || b.seq >= before)
        throw Error("Invalid order");
      before = b.seq;
      rows.push({
        seq: b.seq,
        over: b.over,
        x: b.x,
        wicket: b.wicket,
        commentary: b.commentary,
        batter: b.batter,
        bowler: b.bowler,
        runs: b.score.runs,
        wickets: b.score.wickets,
        legal: b.score.legal,
      });
    }
    if (next == null) break;
    if (!balls.length || next !== before) throw Error("Invalid page");
  }
  return rows.reverse();
}
export function aggregate(rows) {
  const groups = [];
  for (const [index, b] of rows.entries()) {
    if (groups.at(-1)?.over !== b.over)
      groups.push({ over: b.over, start: index, wickets: 0, runs: 0 });
    const g = groups.at(-1);
    g.runs = b.runs - (groups.at(-2)?.total || 0);
    g.total = b.runs;
    g.wickets += Number(b.wicket);
    g.end = index;
  }
  return groups;
}
const overs = (n) => Math.floor(n / 6) + "." + (n % 6);
function plot(host, groups, bars, seek) {
  const max = Math.max(1, ...groups.map((g) => (bars ? g.runs : g.total)));
  const step = 298 / groups.length;
  const x = (i) => 34 + step * (i + 0.5);
  const y = (n) => 138 - (114 * n) / max;
  const points = groups.map((g, i) => x(i) + "," + y(g.total)).join(" ");
  const marks = groups
    .map((g, i) => {
      const h = y(bars ? g.runs : g.total);
      return (
        (bars
          ? '<rect x="' +
            (x(i) - step * 0.37) +
            '" y="' +
            h +
            '" width="' +
            step * 0.74 +
            '" height="' +
            (138 - h) +
            '" rx="1" fill="currentColor"/>'
          : "") +
        (g.wickets
          ? '<circle cx="' +
            x(i) +
            '" cy="' +
            (h - 5) +
            '" r="3" fill="#f64a69"/>'
          : "") +
        (i % Math.ceil(groups.length / 6) === 0
          ? '<text x="' +
            x(i) +
            '" y="155" text-anchor="middle">' +
            Number(g.over) +
            "</text>"
          : "")
      );
    })
    .join("");
  host.innerHTML =
    '<svg viewBox="0 0 342 162" aria-hidden="true"><path d="M34 24H332 M34 81H332 M34 138H332" stroke="currentColor" opacity=".23"/><text x="2" y="28">' +
    max +
    '</text><text x="2" y="141">0</text>' +
    (bars
      ? ""
      : '<polyline points="34,138 ' +
        points +
        '" stroke="currentColor" stroke-width="2.5" fill="none"/>') +
    marks +
    '<line y1="14" y2="138" stroke="currentColor" stroke-dasharray="3 3"/></svg>';
  host.onclick = (e) => {
    const r = host.getBoundingClientRect();
    const i = Math.floor((((e.clientX - r.left) * 342) / r.width - 34) / step);
    if (groups[i]) seek(groups[i].end);
  };
  const marker = host.querySelector("line");
  return (i) => {
    for (const attr of ["x1", "x2"]) marker.setAttribute(attr, x(i));
  };
}
export function replay(host, innings, load) {
  const controller = new AbortController();
  let timer;
  function stop() {
    clearInterval(timer);
    timer = null;
  }
  const dispose = () => {
    stop();
    controller.abort();
  };
  host.innerHTML = '<p role="status">Loading saved deliveries…</p>';
  timeline(load, controller.signal)
    .then((rows) => {
      if (controller.signal.aborted) return;
      if (!rows.length) {
        host.textContent = "No deliveries saved for this innings.";
        return;
      }
      const last = rows.at(-1);
      if (
        last.runs !== innings.runs ||
        last.wickets !== innings.wickets ||
        last.legal !== innings.legal
      )
        throw Error("Incomplete innings");
      const groups = aggregate(rows);
      host.innerHTML = `<div class="rp" aria-live="off">
 <div class="rp-score"><small></small><strong></strong><div></div><p></p></div>
 <input type="range" aria-label="Delivery" min="1" value="1" max="${rows.length}">
 <div class="rp-controls"><button class="btn" data-back>Previous</button><button class="btn" data-play>Play</button><button class="btn" data-next>Next</button><select aria-label="Playback speed"><option value="1200">1×</option><option value="600">2×</option><option value="300">4×</option></select><button class="btn" data-wicket>Next wicket</button><button class="btn" data-hit>Next boundary</button></div>
 <div class="rp-plots"><section><h3>Worm · cumulative runs</h3><div class="rp-chart"></div></section><section><h3>Manhattan · runs per over</h3><div class="rp-chart"></div></section></div>
 <p>Tap a chart to jump to the end of an over. Red dots mark overs with wickets.</p>
 <details><summary>Over breakdown</summary><table><thead><tr><th>Over</th><th>Runs</th><th>Wickets</th><th>Total</th></tr></thead><tbody></tbody></table></details></div>`;
      const $ = (s) => host.querySelector(s),
        play = $("[data-play]"),
        slider = $("input"),
        speed = $("select");
      let pos = 0;
      const markers = Array.from(host.querySelectorAll(".rp-chart"), (el, j) =>
        plot(el, groups, j, seek),
      );
      for (const g of groups) {
        const tr = $("tbody").insertRow();
        const button = document.createElement("button");
        button.className = "btn";
        button.textContent = g.over;
        button.onclick = () => seek(g.end);
        tr.insertCell().append(button);
        for (const v of [g.runs, g.wickets, g.total])
          tr.insertCell().textContent = v;
      }
      function show(n) {
        pos = n;
        const b = rows[n];
        if (pos === rows.length - 1) stop();
        play.textContent = timer
          ? "Pause"
          : pos === rows.length - 1
            ? "Restart"
            : "Play";
        slider.value = n + 1;
        $("small").textContent =
          innings.team + " · Delivery " + (n + 1) + " of " + rows.length;
        $("strong").textContent =
          b.runs + "/" + b.wickets + " · " + overs(b.legal) + " ov";
        $(".rp-score div").textContent =
          b.bowler + " to " + b.batter + " · " + b.x;
        $(".rp-score p").textContent = b.commentary;
        slider.setAttribute(
          "aria-valuetext",
          $("small").textContent + ", " + $("strong").textContent,
        );
        $("[data-back]").disabled = !pos;
        $("[data-next]").disabled = pos === rows.length - 1;
        for (const [key, test] of [
          ["wicket", (v) => v.wicket],
          ["hit", (v) => [4, 6].includes(Number(v.x))],
        ]) {
          const k = rows.findIndex((v, i) => i > pos && test(v));
          const btn = $("[data-" + key + "]");
          btn.disabled = k < 0;
          btn.onclick = () => seek(k);
        }
        const index = groups.findIndex((g) => n <= g.end);
        markers.forEach((mark) => mark(index));
      }
      function seek(n) {
        stop();
        show(n);
      }
      function start() {
        stop();
        timer = setInterval(() => show(pos + 1), Number(speed.value));
        show(pos === rows.length - 1 ? 0 : pos);
      }
      play.onclick = () => (timer ? seek(pos) : start());
      speed.onchange = () => {
        if (timer) start();
      };
      slider.oninput = () => seek(Number(slider.value) - 1);
      $("[data-back]").onclick = () => seek(pos - 1);
      $("[data-next]").onclick = () => seek(pos + 1);
      show(0);
    })
    .catch(() => {
      if (controller.signal.aborted) return;
      host.innerHTML =
        '<p>Could not load the full innings.</p><button class="btn">Retry</button>';
      host.querySelector("button").onclick = () => {
        dispose();
        cleanup = replay(host, innings, load);
      };
    });
  let cleanup = dispose;
  return () => cleanup();
}
export function compare(host, innings) {
  host.innerHTML =
    '<div class="rp"><h3>Player comparison</h3><div class="rp-controls"><button class="btn">Batting</button><button class="btn">Bowling</button></div><div class="rp-picks"><select aria-label="First player"></select><select aria-label="Second player"></select></div><div class="rp-stats"></div></div>';
  const picks = [...host.querySelectorAll("select")],
    buttons = [...host.querySelectorAll("button")],
    stats = host.querySelector(".rp-stats");
  function mode(bowl) {
    buttons.forEach((btn, i) => {
      btn.disabled = i === bowl;
      btn.onclick = () => mode(i);
    });
    const players = innings.flatMap((i) =>
      (bowl ? i.bowling : i.players.filter((p) => p.b || p.out || p.r)).map(
        (p) => ({
          ...p,
          ordinal: i.ordinal,
          label: p.name + " · Inn " + i.ordinal,
        }),
      ),
    );
    picks.forEach((sel, j) => {
      sel.replaceChildren(...players.map((p, k) => new Option(p.label, k)));
      sel.selectedIndex = j
        ? Math.max(
            1,
            players.findIndex((p) => p.ordinal !== players[0].ordinal),
          )
        : 0;
      sel.onchange = render;
    });
    function render() {
      const pair = picks.map((s) => players[s.value]);
      stats.replaceChildren();
      if (players.length < 2 || pair[0] === pair[1]) {
        stats.textContent = "Select two different performances to compare.";
        return;
      }
      const metrics = bowl
        ? [
            ["Wickets", (p) => p.w],
            ["Overs", (p) => overs(p.legal)],
            ["Runs conceded", (p) => p.r],
            [
              "Economy",
              (p) => (p.legal ? ((6 * p.r) / p.legal).toFixed(2) : "–"),
            ],
          ]
        : [
            ["Runs", (p) => p.r],
            ["Balls", (p) => p.b],
            ["Fours", (p) => p.f],
            ["Sixes", (p) => p.s],
            [
              "Strike rate",
              (p) => (p.b ? ((100 * p.r) / p.b).toFixed(1) : "–"),
            ],
          ];
      for (const [label, value] of metrics) {
        const row = document.createElement("div");
        for (const text of [value(pair[0]), label, value(pair[1])]) {
          const el = document.createElement("span");
          el.textContent = text;
          row.append(el);
        }
        stats.append(row);
      }
    }
    render();
  }
  mode(0);
}
