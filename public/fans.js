import { cheer } from "./matchday.js";
const $ = (id) => document.getElementById(id);
const sum = (rows) => rows.reduce((n, r) => n + r.n, 0);
function add(parent, tag, text) {
  const el = document.createElement(tag);
  el.textContent = text;
  parent.append(el);
  return el;
}
export function fanZone({ api, signed, toast, user, markFavourite }) {
  let path,
    score,
    votes = [],
    reacts = [],
    vote,
    reaction,
    page = 1,
    request = 0,
    loaded = false;
  function receive(m, live = true) {
    if (!score || m.match !== score.matchId) return;
    loaded = true;
    if (sum(m.votes) >= sum(votes)) votes = m.votes;
    vote = m.votes.find((r) => r.mine)?.team || vote;
    if (m.ball === score.seq) {
      if (live && sum(m.reacts) > sum(reacts)) {
        for (const row of m.reacts) {
          const change =
            row.n - (reacts.find((v) => v.emoji === row.emoji)?.n || 0);
          if (change > 0) cheer(row.emoji, change);
        }
      }
      if (sum(m.reacts) >= sum(reacts)) reacts = m.reacts;
      reaction = m.reacts.find((r) => r.mine)?.emoji || reaction;
    }
    draw();
  }
  async function submit(kind, choice) {
    if (!signed()) return;
    try {
      receive(
        await api(path + "/crowd", {
          kind,
          choice,
          match: score.matchId,
          ball: score.seq,
        }),
      );
    } catch (e) {
      toast(e.message);
      sync();
    }
  }
  async function sync() {
    const url = path;
    try {
      const m = await api(url + "/crowd");
      if (url === path) receive(m, false);
    } catch {
      if (path === url && !loaded)
        $("votecount").textContent = "Poll unavailable. Reconnect to retry.";
    }
  }
  function draw() {
    const total = sum(votes);
    $("votecount").textContent = !loaded
      ? "Connecting…"
      : total +
        " vote" +
        (total === 1 ? "" : "s") +
        (score.matchDone ? " · Closed" : vote ? " · Voted" : "");
    for (const b of $("fanvote").children) {
      const n = votes.find((v) => v.team === b.value)?.n || 0;
      const percent = total ? Math.round((n * 100) / total) : 0;
      b.textContent = b.value + " · " + percent + "%";
      b.style.setProperty("--fill", percent + "%");
      b.disabled = !!vote || score.matchDone;
      b.setAttribute("aria-pressed", vote === b.value);
    }
    for (const b of $("fanreact").children) {
      const n = reacts.find((v) => v.emoji === b.value)?.n || 0;
      b.textContent = b.value + " " + n;
      b.disabled = !!reaction;
      b.setAttribute("aria-pressed", reaction === b.value);
    }
  }
  for (const emoji of ["🔥", "👏", "😮", "💔"]) {
    const b = add($("fanreact"), "button", emoji);
    b.value = emoji;
    b.onclick = () => submit("react", emoji);
  }
  function update(base, s, b) {
    const change = base !== path || score?.matchId !== s.matchId;
    if (change || score.seq !== s.seq) {
      reacts = [];
      reaction = null;
    }
    score = s;
    path = base;
    if (change) {
      votes = [];
      vote = null;
      loaded = false;
      $("fanvote").replaceChildren();
      for (const t of s.sides || []) {
        const el = add($("fanvote"), "button", t);
        el.value = t;
        el.onclick = () => submit("vote", t);
      }
      sync();
    }
    $("reactlabel").textContent =
      "React to " + (b.over - 1) + "." + b.ball + " · " + b.x;
    draw();
  }
  const modal = $("fanmodal"),
    body = $("fanbody"),
    fav = $("favteam");
  fav.add(new Option("No favourite", ""));
  for (const team of Object.keys(clubs)) fav.add(new Option(team, team));
  fav.onchange = async () => {
    const previous = fav.dataset.saved;
    fav.disabled = true;
    try {
      const d = await api("/api/fan/favourite", { team: fav.value });
      fav.dataset.saved = d.team;
      if (user()) {
        user().favourite = d.team;
        markFavourite(d.team);
      }
      fav.setAttribute("title", "Saved");
    } catch (e) {
      fav.value = previous;
      toast(e.message);
    } finally {
      fav.disabled = false;
    }
  };
  async function show(n) {
    if (!signed() || !score) return;
    const ticket = ++request;
    if (!modal.open) modal.showModal();
    $("fanname").textContent = user().name;
    $("fancontext").textContent =
      score.format + " · Prediction record for this stream";
    body.textContent = "Loading predictions…";
    $("fanpages").hidden = true;
    fav.disabled = true;
    try {
      const d = await api(path + "/fan?page=" + n);
      if (ticket !== request) return;
      page = n;
      fav.value = fav.dataset.saved = d.favourite;
      fav.disabled = false;
      body.replaceChildren();
      const metrics = add(body, "div", "");
      metrics.className = "fanmetrics";
      for (const [label, value] of [
        ["Points", d.points],
        [
          "Accuracy",
          d.played ? Math.round((d.wins * 100) / d.played) + "%" : "—",
        ],
        ["Streak", d.streak],
        ["Best", d.best],
      ]) {
        const cell = add(metrics, "div", "");
        add(cell, "b", value);
        add(cell, "small", label);
      }
      add(
        body,
        "p",
        d.wins +
          " exact picks from " +
          d.played +
          " scored overs. Only exact picks build a streak.",
      );
      const badges = add(body, "div", "");
      badges.className = "badges";
      for (const [label, earned] of [
        ["First exact pick", d.wins > 0],
        ["Hat-trick", d.best >= 3],
        ["100 points", d.points >= 100],
      ]) {
        const badge = add(badges, "span", (earned ? "★ " : "☆ ") + label);
        if (earned) badge.className = "earned";
      }
      add(body, "h3", "Prediction history");
      if (!d.history.length)
        add(body, "p", "Predict an over to start your record.");
      for (const p of d.history) {
        const row = add(body, "div", "");
        row.className = "fanpick";
        const left = add(row, "div", p.team + " · Over " + p.over);
        add(left, "small", "Match " + p.match_id + " · Innings " + p.ordinal);
        add(row, "b", p.bucket);
        add(
          row,
          "b",
          p.points === null
            ? "Pending"
            : p.points < 0
              ? "Voided"
              : "+" + p.points + " pts",
        );
      }
      $("fanpages").hidden = !d.more && n === 1;
      $("fanprev").disabled = n === 1;
      $("fannext").disabled = !d.more;
    } catch (e) {
      body.textContent = e.message;
      add(body, "button", "Retry").onclick = () => show(n);
    }
  }
  $("fanprev").onclick = () => show(page - 1);
  $("fannext").onclick = () => show(page + 1);
  $("myfan").onclick = () => show(1);
  $("accountfan").onclick = () => {
    $("modal").close();
    show(1);
  };
  $("fanclose").onclick = () => modal.close();
  return {
    update,
    receive,
    reset() {
      score = null;
    },
  };
}
