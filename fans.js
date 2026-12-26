import { all, get, run, tx } from "./db.js";
import { teams } from "./engine.js";
const reactions = ["🔥", "👏", "😮", "💔"];
export function fanRoutes(app, { base, state, emit, err, streams }) {
  async function counts(stream, s, uid) {
    const votes = await all(
      "select team,count(*) n,bool_or(uid=?) mine from fan_votes where match_id=? group by team",
      uid,
      s.matchId,
    );
    const reacts = await all(
      "select emoji,count(*) n,bool_or(uid=?) mine from fan_reactions where stream=? and seq=? group by emoji",
      uid,
      stream,
      s.seq,
    );
    return { match: s.matchId, ball: s.seq, votes, reacts };
  }
  app.get(base + "/crowd", async (r, res) => {
    const stream = r.params.stream,
      s = await state(stream);
    res
      .set("Cache-Control", "no-store")
      .json(await counts(stream, s, r.user?.id ?? 0));
  });
  const requireFan = (r, res, next) =>
    r.user ? next() : err(res, 401, "Sign in to continue");
  app.post(base + "/crowd", requireFan, async (r, res) => {
    const stream = r.params.stream,
      uid = r.user.id,
      { match, ball, choice, kind } = r.body || {};
    if (!["vote", "react"].includes(kind))
      return err(res, 400, "Invalid activity");
    const s = await tx(async () => {
      await run(
        "select pg_advisory_xact_lock_shared(874622,?::int)",
        streams.indexOf(stream),
      );
      const s = await state(stream);
      if (match !== s.matchId || !s.seq) return;
      if (kind === "vote") {
        if (s.matchDone || !s.sides.includes(choice)) return;
        if (
          !(
            await run(
              "insert into fan_votes values(?,?,?) on conflict do nothing",
              match,
              uid,
              choice,
            )
          ).rowCount
        )
          return;
      } else {
        if (ball !== s.seq || !reactions.includes(choice)) return;
        if (
          !(
            await run(
              "insert into fan_reactions values(?,?,?,?) on conflict(stream,uid) do update set seq=excluded.seq,emoji=excluded.emoji where fan_reactions.seq<excluded.seq",
              stream,
              uid,
              ball,
              choice,
            )
          ).rowCount
        )
          return;
      }
      return s;
    });
    if (!s)
      return err(
        res,
        409,
        kind === "vote"
          ? "Vote already recorded or poll closed."
          : "Already reacted or delivery changed.",
      );
    const totals = await counts(stream, s, uid);
    const publicRows = (rows) => rows.map(({ mine, ...rest }) => rest);
    emit(
      {
        ...totals,
        votes: publicRows(totals.votes),
        reacts: publicRows(totals.reacts),
        type: "crowd",
      },
      stream,
    );
    res.json(totals);
  });
  app.post("/api/fan/favourite", requireFan, async (r, res) => {
    const team = r.body?.team;
    if (team === "")
      await run("delete from fan_favourites where uid=?", r.user.id);
    else if (teams.includes(team))
      await run(
        "insert into fan_favourites values(?,?) on conflict(uid) do update set team=excluded.team",
        r.user.id,
        team,
      );
    else return err(res, 400, "Unknown team");
    res.json({ team });
  });
  app.get(base + "/fan", requireFan, async (r, res) => {
    const page = Number(r.query.page || 1);
    if (!Number.isSafeInteger(page) || page < 1 || page > 1000000)
      return err(res, 400, "Invalid page");
    const args = [r.user.id, r.params.stream];
    const source =
      " from picks p join innings i on i.id=p.innings join matches m on m.id=i.match_id where p.uid=? and m.stream=?";
    const profile = await tx(async () => {
      const stats = await get(
        `with picks_ordered as (select points,count(*) filter(where points<>10) over(order by p.innings desc,p."over" desc) grp ${source} and points>=0),
 streaks as (select grp,count(*) filter(where points=10) n from picks_ordered group by grp)
 select count(*) played,count(*) filter(where points=10) wins,coalesce(sum(points),0) points,coalesce((select n from streaks where grp=0),0) streak,coalesce((select max(n) from streaks),0) best from picks_ordered`,
        ...args,
      );
      const history = await all(
        'select i.match_id,i.team,i.ordinal,p."over",bucket,points' +
          source +
          ' order by p.innings desc,p."over" desc limit 11 offset ?',
        ...args,
        (page - 1) * 10,
      );
      return {
        ...stats,
        history: history.slice(0, 10),
        more: history.length > 10,
        favourite:
          (await get("select team from fan_favourites where uid=?", r.user.id))
            ?.team || "",
      };
    }, true);
    res.set("Cache-Control", "no-store").json(profile);
  });
}
