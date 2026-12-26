// Restrict these answers to supported, current-fixture questions.
export async function matchStats(question, s, stream, all) {
  const q = question
    .toLowerCase()
    .replace(/[?.!,]+$/, "")
    .trim()
    .replace(/\s+/g, " ");
  if (
    /^(?:how many |total |number of )?boundaries(?: were (?:hit|scored)| have been hit| so far)?(?: in this innings)?$/.test(
      q,
    )
  ) {
    const f = s.players.reduce((n, p) => n + p.f, 0),
      six = s.players.reduce((n, p) => n + p.s, 0);
    return (
      s.team +
      " this innings — " +
      (f + six) +
      " boundaries (" +
      f +
      " fours, " +
      six +
      " sixes)."
    );
  }
  if (
    /^(compare (?:both |the |the two )?teams(?:['’]? performances?)?|team comparison|compare scores)$/.test(
      q,
    )
  ) {
    const scores = [...s.history, s];
    return (
      s.sides
        .map(
          (t) =>
            t +
            " — " +
            (scores
              .filter((i) => i.team === t)
              .map(
                (i) =>
                  i.runs +
                  "/" +
                  i.wickets +
                  " (" +
                  Math.floor(i.legal / 6) +
                  "." +
                  (i.legal % 6) +
                  " ov)",
              )
              .join(" & ") || "yet to bat"),
        )
        .join(". ") + "."
    );
  }
  const economy =
    /^(?:(?:which bowler|who) (?:has|had) (?:the )?)?(?:best|lowest) economy(?: rate)?(?: this innings)?$/.test(
      q,
    );
  const recent =
    /^(?:what happened (?:in |during )?(?:the )?|runs in (?:the )?)?(?:last|previous) (?:five|5) (?:completed )?overs$/.test(
      q,
    );
  if (!economy && !recent) return null;
  const end = Math.floor(s.legal / 6);
  if (recent && !end) return "No completed overs yet.";
  const rows = await all(
    `select data->>'bowler' as name,(data->>'over')::int as num,sum((data->>'runs')::int) as runs,count(*) filter(where (data->>'legal')::boolean) as legal,count(*) filter(where (data->>'wicket')::boolean) as wickets from balls where innings_id=? and stream=? and seq<=? group by 1,2 order by 2`,
    s.innings,
    stream,
    s.seq,
  );
  if (
    rows.reduce((n, r) => n + r.legal, 0) !== s.legal ||
    rows.reduce((n, r) => n + r.runs, 0) !== s.runs
  )
    return "The complete innings is unavailable.";
  if (recent) {
    const overs = rows.filter((r) => r.num <= end && r.num > end - 5);
    const wickets = overs.reduce((n, r) => n + r.wickets, 0);
    return (
      "Completed overs this innings — " +
      overs
        .map((r) => "over " + r.num + ": " + r.runs + "/" + r.wickets)
        .join(", ") +
      ". Total " +
      overs.reduce((n, r) => n + r.runs, 0) +
      " runs and " +
      wickets +
      (wickets === 1 ? " wicket." : " wickets.")
    );
  }
  const bowlers = new Map();
  for (const row of rows) {
    const b = bowlers.get(row.name) || { name: row.name, runs: 0, legal: 0 };
    b.runs += row.runs;
    b.legal += row.legal;
    bowlers.set(row.name, b);
  }
  const eligible = [...bowlers.values()].filter((b) => b.legal >= 6);
  if (!eligible.length) return "No bowler has delivered six legal balls yet.";
  const low = Math.min(...eligible.map((b) => b.runs / b.legal));
  return (
    "Best economy this innings (minimum six legal balls) — " +
    eligible
      .filter((b) => b.runs / b.legal === low)
      .map((b) => b.name)
      .join(" and ") +
    ", " +
    (low * 6).toFixed(2) +
    " runs per over."
  );
}
