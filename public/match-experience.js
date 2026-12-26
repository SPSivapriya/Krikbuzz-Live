import { winEstimate, rate } from "./analytics.js";

export const ballLabel = (x) =>
  ({
    0: "Dot ball",
    1: "1 run",
    2: "2 runs",
    3: "3 runs",
    4: "FOUR",
    6: "SIX",
    W: "WICKET",
    Wd: "Wide",
    Nb: "No-ball",
  })[x] || String(x) + " runs";

export function matchesFilter(b, filter) {
  if (filter === "boundaries") return b.x === 4 || b.x === 6;
  if (filter === "wickets") return !!b.wicket;
  if (filter === "extras") return !b.legal;
  return true;
}

export function liveDetails(s, balls) {
  const current = balls.filter((b) => b.innings === s.innings);
  const last = current.at(-1);
  const recent = current.filter((b) => b.complete).slice(-5);
  const wicket = current.findLast((b) => b.wicket);
  const stand = s.done
    ? null
    : s.wickets === 0
      ? { runs: s.runs, legal: s.legal }
      : wicket
        ? {
            runs: s.runs - wicket.score.runs,
            legal: s.legal - wicket.score.legal,
          }
        : null;
  const batters = s.done
    ? []
    : (s.pair || [])
        .map((index, i) =>
          s.players?.[index]
            ? {
                ...s.players[index],
                striker: i === 0,
              }
            : null,
        )
        .filter(Boolean);
  const estimate = winEstimate(s);
  const left =
    s.format === "Test"
      ? Math.max(0, 2700 - s.elapsed - s.legal)
      : Math.max(0, (s.maxOvers || 5) * 6 - s.legal);
  const chase = s.format !== "Test" && s.target > 0;
  const needed = chase ? Math.max(0, s.target - s.runs) : null;
  return {
    last,
    recent,
    stand,
    batters,
    estimate,
    left,
    needed,
    required: chase && left && !s.done ? rate(needed, left) : null,
    progress: chase
      ? Math.min(100, (100 * s.runs) / s.target)
      : s.format === "Test"
        ? Math.min(100, (100 * (s.elapsed + s.legal)) / 2700)
        : Math.min(100, (100 * s.legal) / ((s.maxOvers || 5) * 6)),
  };
}

const $ = (id) => document.getElementById(id);
const put = (id, v) => {
  const e = $(id);
  if (e) e.textContent = v;
};
const el = (tag, value, cls) => {
  const e = document.createElement(tag);
  if (value !== undefined) e.textContent = value;
  if (cls) e.className = cls;
  return e;
};
let motion = true;
let running = [];
let lastEventKey = "";
function stopAnimation() {
  for (const a of running) a.cancel();
  running = [];
  $("pitch-stage")?.classList.remove("playing");
}
export function initExperience() {
  try {
    motion = localStorage.getItem("kb-pitch-motion") !== "off";
  } catch {}
  const button = $("pitch-motion");
  function sync() {
    button.setAttribute("aria-pressed", String(motion));
    button.textContent = motion ? "Motion on" : "Motion off";
  }
  sync();
  button.addEventListener("click", () => {
    motion = !motion;
    sync();
    if (!motion) stopAnimation();
    try {
      localStorage.setItem("kb-pitch-motion", motion ? "on" : "off");
    } catch {}
  });
}
export function updateExperience(s, balls, stream) {
  const d = liveDetails(s, balls);
  if (!d.last) return;
  const eventKey = stream + ":" + d.last.seq;
  if (lastEventKey !== eventKey) stopAnimation();
  lastEventKey = eventKey;
  put("pitch-outcome", ballLabel(d.last.x));
  $("pitch-outcome").dataset.result = String(d.last.x);
  put(
    "pitch-delivery",
    d.last.bowler +
      " to " +
      d.last.batter +
      " · " +
      (d.last.over - 1) +
      "." +
      d.last.ball,
  );
  put("live-bowler", d.last.bowler);
  put(
    "live-partnership",
    s.done
      ? "Innings ended"
      : d.stand
        ? d.stand.runs +
          (d.stand.runs === 1 ? " run · " : " runs · ") +
          d.stand.legal +
          (d.stand.legal === 1 ? " ball" : " balls")
        : "Outside recent feed",
  );
  const rows = d.batters.map((p) => {
    const row = el("tr");
    for (const v of [
      p.name + (p.striker ? " *" : ""),
      p.r ?? 0,
      p.b ?? 0,
      p.b ? ((p.r * 100) / p.b).toFixed(1) : "—",
    ])
      row.append(el("td", v));
    return row;
  });
  if (!rows.length) {
    const row = el("tr"),
      td = el("td", "Innings complete");
    td.colSpan = 4;
    row.append(td);
    rows.push(row);
  }
  $("crease-rows").replaceChildren(...rows);
  put("pace-primary", s.rate);
  put("pace-secondary", d.required ?? "—");
  put(
    "pace-label",
    d.needed === null
      ? s.format === "Test"
        ? "Match balls used"
        : "Innings balls used"
      : "Chase progress",
  );
  put(
    "pace-detail",
    d.needed === null
      ? d.left + " legal balls remaining"
      : d.needed + " runs needed · " + d.left + " balls left",
  );
  $("pace-progress").value = d.progress;
  if (d.estimate) {
    const opponent = s.sides.find((t) => t !== d.estimate.team);
    put("win-a", d.estimate.team + " " + d.estimate.p + "%");
    put("win-b", opponent + " " + (100 - d.estimate.p) + "%");
    $("win-meter").value = d.estimate.p;
    put("win-note", d.estimate.label);
    $("win-display").hidden = false;
    $("win-empty").hidden = true;
  } else {
    $("win-display").hidden = true;
    $("win-empty").hidden = false;
    put(
      "win-empty",
      s.format === "Test"
        ? "No reliable estimate for Tests. Follow the lead and session."
        : "Available once a limited-overs chase begins.",
    );
  }
  const chart = $("pulse-overs");
  const bars = d.recent.map((b) => {
    const item = el("div", undefined, "pulse-bar");
    item.append(el("b", b.total + ""));
    const bar = el("span", undefined, "bar-shape");
    bar.style.height = Math.max(4, Math.min(60, b.total * 3)) + "px";
    item.append(bar, el("small", "Ov " + b.over));
    item.title = "Over " + b.over + ": " + b.total + " runs";
    return item;
  });
  chart.replaceChildren(
    ...(bars.length
      ? bars
      : [el("p", "Over totals will appear after six legal deliveries.")]),
  );
}

export function animateDelivery(b, stream) {
  if (
    !motion ||
    matchMedia("(prefers-reduced-motion: reduce)").matches ||
    document.hidden ||
    Date.now() - b.time > 2500 ||
    lastEventKey !== stream + ":" + b.seq
  )
    return;
  stopAnimation();
  const ball = $("pitch-ball"),
    stage = $("pitch-stage");
  if (!ball?.animate) return;
  stage.classList.add("playing");
  const target =
    b.x === 6
      ? [100, -62]
      : b.x === 4
        ? [92, 43]
        : b.x === "Wd"
          ? [-38, -17]
          : b.x === "Nb"
            ? [30, -12]
            : b.x === "W"
              ? [0, 0]
              : b.x === 0
                ? [18, 7]
                : [52, 24];
  const frames = [
    { transform: "translate(0, 64px) scale(.9)", opacity: 0.5 },
    { transform: "translate(0, 0) scale(1)", offset: 0.38, opacity: 1 },
    {
      transform:
        "translate(" +
        target[0] +
        "px," +
        target[1] +
        "px) scale(" +
        (b.x === 6 ? 1.5 : 0.72) +
        ")",
      opacity: 1,
    },
  ];
  running.push(
    ball.animate(frames, {
      duration: 950,
      easing: "cubic-bezier(.22,.66,.38,1)",
      fill: "none",
    }),
  );
  if ([1, 2, 3].includes(b.x)) {
    for (const [id, dir] of [
      ["pitch-striker", 1],
      ["pitch-runner", -1],
    ]) {
      const runner = $(id);
      running.push(
        runner.animate(
          [
            { transform: "translateY(0)" },
            { transform: "translateY(" + dir * 62 + "px)" },
          ],
          {
            duration: 550,
            iterations: b.x === 2 ? 2 : 1,
            direction: "alternate",
          },
        ),
      );
    }
  }
  if (b.wicket)
    running.push(
      $("pitch-stumps").animate(
        [
          { transform: "rotate(0)" },
          { transform: "rotate(55deg) translateX(7px)" },
        ],
        { duration: 420, delay: 340 },
      ),
    );
  const a = running[0];
  a.onfinish = () => stage.classList.remove("playing");
}
