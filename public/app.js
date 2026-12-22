const $ = (id) => document.getElementById(id),
  base = "/api/matches/demo",
  esc = (s) =>
    String(s)
      .replaceAll("&", "&amp;")
      .replaceAll("<", "&lt;")
      .replaceAll(">", "&gt;");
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
lucide.createIcons();
let data,
  balls = [],
  mode = "feed",
  signup = false,
  socket,
  timer,
  connected = false;
const latest = () => balls.at(-1)?.score;
async function api(path, body) {
  let r = await fetch(path, {
    headers: {
      "Content-Type": "application/json",
      Authorization: "Bearer " + (sessionStorage.token || ""),
    },
    method: body ? "POST" : "GET",
    body: JSON.stringify(body),
  });
  let j = await r.json();
  if (!r.ok) throw Error(j.error);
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
  let team = (india, v, dim) =>
    '<div class="team ' +
    (dim ? "dim" : "") +
    '"><img alt="" src="' +
    (india ? "in" : "au") +
    '.svg"><b>' +
    (india ? "IND" : "AUS") +
    "</b><strong>" +
    (v ? v.runs + "/" + v.wickets : "Yet to bat") +
    "</strong><small>" +
    (v ? "(" + v.overs + " ov)" : "") +
    "</small></div>";
  $("score").innerHTML =
    team(s.innings % 2, s, false) + team(!(s.innings % 2), s.previous, true);
  $("situation").textContent = s.done
    ? s.target
      ? s.runs >= s.target
        ? "Australia win"
        : s.runs === s.target - 1
          ? "Match tied"
          : "India win"
      : "Innings break"
    : s.target
      ? "Australia need " +
        (s.target - s.runs) +
        " from " +
        (30 - s.legal) +
        " balls"
      : "India batting • First innings";
  let last = balls.at(-1),
    recent = balls.filter(
      (b) => b.innings === s.innings && b.over === last.over,
    );
  $("recent").innerHTML =
    recent.map((b) => dot(b.x)).join("") +
    dot("-").repeat(6 - recent.filter((b) => b.legal).length);
  $("total").textContent = last.total + " runs";
  $("rates").textContent =
    "CRR   " + s.rate + "    |    " + (30 - s.legal) + " balls left";
  $("account").textContent = data.user?.name || "Sign in";
  $("foot").textContent =
    "Krikbuzz Live • Simulated cricket • " +
    (data.ai ? "Gemini enabled" : "Local commentary, chat filter and stats");
  showFeed();
  predict();
}
function showFeed() {
  let s = latest(),
    list = balls.filter((b) => b.innings === s.innings).reverse();
  $("feed").innerHTML =
    mode === "feed"
      ? balls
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
              b.bowler +
              " to " +
              b.batter +
              "</b><p>" +
              (b.ai ? "✦ " : "") +
              esc(b.commentary) +
              "</p></div></div>",
          )
          .join("")
      : mode === "card"
        ? '<div class="row"><div><b>' +
          s.team +
          "</b></div>R　 B　 4s　6s</div>" +
          s.players
            .map(
              (p, i) =>
                '<div class="row"><div>' +
                p.name +
                (p.out ? " · out" : s.pair.includes(i) && !s.done ? " *" : "") +
                "</div>" +
                [p.r, p.b, p.f, p.s].join("　　 ") +
                "</div>",
            )
            .join("")
        : '<div class="pad">' +
          [...new Set(list.map((b) => b.over))]
            .map(
              (i) =>
                "<p>Over " +
                i +
                " · " +
                list.find((b) => b.over === i).total +
                " runs</p><br>" +
                list
                  .filter((b) => b.over === i)
                  .reverse()
                  .map((b) => dot(b.x))
                  .join(" "),
            )
            .join("<br><br>") +
          "</div>";
}
document.querySelectorAll(".tabs button").forEach(
  (btn) =>
    (btn.onclick = () => {
      document.querySelector(".active").classList.remove("active");
      btn.classList.add("active");
      mode = btn.dataset.mode;
      showFeed();
    }),
);
function predict() {
  let s = latest(),
    over = Math.floor(s.legal / 6) + 1 + Number(s.started),
    innings = s.innings,
    p = data.picks.find((v) => v.innings === innings && v.over === over);
  let text =
    s.done || over > 5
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
            data.picks.unshift(
              await api(base + "/predictions", {
                over,
                innings,
                bucket: btn.textContent,
              }),
            );
            predict();
            toast("Prediction submitted");
          } catch (e) {
            toast(e.message);
          }
        }),
    );
}
function panels() {
  $("ranking").innerHTML =
    data.rows
      .map(
        (r, i) =>
          '<div class="row"><b>' +
          (i + 1) +
          "</b><div>" +
          esc(r.name) +
          "</div><b>" +
          r.points +
          " pts</b></div>",
      )
      .join("") ||
    '<div class="empty"><i data-lucide="medal"></i>Make a prediction to join the table.</div>';
  $("messages").innerHTML =
    data.messages
      .map((m) => "<p><b>" + esc(m.name) + "</b> " + esc(m.text) + "</p>")
      .join("") || '<div class="empty">Start the conversation.</div>';
  $("messages").scrollTop = $("messages").scrollHeight;
  if (data.summary) {
    $("summary").hidden = false;
    $("summary").innerHTML =
      "<h2>Innings " +
      data.summary.innings +
      ' highlights</h2><div class="pad">' +
      data.summary.highlights.map((t) => "<p>" + esc(t) + "</p>").join("") +
      "</div>";
  }
  lucide.createIcons();
}
function save() {
  localStorage.score = JSON.stringify(balls);
}
async function start() {
  try {
    let previous = latest()?.seq;
    data = await api(base);
    if (!previous || previous > data.balls.at(-1)?.seq) {
      balls = data.balls;
      previous = 0;
    } else {
      for (let b of data.balls) {
        let old = balls.find((v) => v.seq === b.seq);
        if (old) Object.assign(old, b);
      }
    }
    render();
    panels();
    socket = new WebSocket(
      (location.protocol === "https:" ? "wss://" : "ws://") +
        location.host +
        "/ws?matchId=demo&since=" +
        (previous || latest()?.seq || 0),
    );
    socket.onopen = () => {
      connected = true;
      $("status").textContent = "● Connected";
      $("live").textContent = "● LIVE";
    };
    socket.onclose = offline;
    socket.onmessage = (e) => {
      let m = JSON.parse(e.data);
      if (m.type === "ball") {
        if (m.seq <= latest()?.seq) return;
        if (m.seq !== latest().seq + 1) {
          socket.close();
          return;
        }
        balls.push(m);
        balls = balls.slice(-80);
        render();
        save();
        let d = $("recent").querySelectorAll(".ball:not(.blank)");
        d[d.length - 1]?.classList.add("pop");
        if ([4, 6, "W"].includes(m.x) && Date.now() - m.time < 2000) {
          let el = $("impact");
          el.textContent = m.wicket ? "OUT!" : m.x + "!";
          el.className = "";
          void el.offsetWidth;
          el.className = "show";
        }
      } else if (m.type === "commentary") {
        let b = balls.find((b) => b.seq === m.seq);
        if (b) {
          Object.assign(b, { commentary: m.commentary, ai: true });
          showFeed();
        }
      } else if (m.type === "chat") {
        data.messages.push(m);
        panels();
      } else if (m.type === "leaderboard") {
        data.rows = m.rows;
        panels();
        api(base)
          .then((d) => {
            data.picks = d.picks;
            predict();
          })
          .catch(() => {});
      } else if (m.type === "innings_summary") {
        data.summary = m;
        panels();
      }
    };
    save();
  } catch {
    if (!data && localStorage.score) {
      balls = JSON.parse(localStorage.score);
      data = { picks: [], rows: [], messages: [] };
      render();
      panels();
    }
    offline();
  }
}
function offline() {
  connected = false;
  $("status").textContent = "Offline · retrying";
  $("live").textContent = "SAVED";
  $("loader").querySelector("p").textContent = "Reconnecting to the ground…";
  setTimeout(start, 1800);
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
function authView() {
  let u = data?.user;
  $("title").textContent = u ? u.name : signup ? "Create account" : "Sign in";
  $("error").textContent = "";
  $("auth").hidden = $("switcher").hidden = !!u;
  $("auth").elements.name.hidden = !signup;
  $("auth").elements.name.required = signup;
  $("submit").textContent = signup ? "Create account" : "Sign in";
  $("switcher").textContent = signup
    ? "Already registered? Sign in"
    : "New fan? Create account";
  $("logout").hidden = !u;
  $("simulate").hidden = u?.role !== "admin";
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
    let j = await api(
      "/api/auth/" + (signup ? "signup" : "login"),
      Object.fromEntries(new FormData(e.target)),
    );
    sessionStorage.token = j.token;
    location.reload();
  } catch (e) {
    $("error").textContent = e.message;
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
    let input = e.target.querySelector("input"),
      q = input.value;
    if (id === "ask") $("answer").textContent = "Checking the scorecard…";
    try {
      let j = await api(
        base + "/" + id,
        id === "chat" ? { text: q } : { question: q },
      );
      if (j.answer) $("answer").textContent = j.answer;
      input.value = "";
    } catch (e) {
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
  rec.start();
};
if ("serviceWorker" in navigator)
  navigator.serviceWorker.register("/sw.js").catch(() => {});
$("bell").onclick = async () => {
  if (!signed()) return;
  try {
    let reg = await navigator.serviceWorker.ready,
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
    await api(base + "/push", p);
    toast("Wicket alerts enabled");
  } catch {
    toast("Allow notifications on HTTPS in a supported browser");
  }
};
start();
