import {
  readFileSync,
  writeFileSync,
  renameSync,
  unlinkSync,
  existsSync,
} from "node:fs";
import { execFileSync } from "node:child_process";
import { createMatchAI } from "./phase7/ai.mjs";
import { dirname } from "node:path";
import { fileURLToPath } from "node:url";
process.chdir(dirname(fileURLToPath(import.meta.url)));
const path = process.argv[2] || "server.js";
let src = readFileSync(path, "utf8").replaceAll("\r\n", "\n");
if (src.includes("// Phase 7 AI")) {
  console.log("Phase 7 already installed.");
  process.exit(0);
}
function replace(start, end, code) {
  const i = src.indexOf(start),
    j = src.indexOf(end, i + start.length);
  if (i < 0 || j < 0 || src.indexOf(start, i + 1) >= 0)
    throw Error("Unrecognized server version. No file changed. Check " + start);
  src = src.slice(0, i) + code + "\n" + src.slice(j);
}
replace(
  "const key = env.GEMINI_API_KEY;",
  "async function summarize(",
  `// Phase 7 AI
${createMatchAI.toString()}
const matchAI=createMatchAI({env,get,run,tx,all,emit,facts,digest:v=>createHash("sha256").update(v).digest("hex")});
const key=matchAI.enabled;`,
);
replace(
  "let choice = await ai(",
  "let highlights = ",
  `let choice = await matchAI.summary(
    "Pick three best innings highlights. Return exactly three distinct zero-based indices as three digits.",
    lines
  );
  `,
);
src = src.replace(
  'let m = { type: "innings_summary", innings: s.innings, highlights };',
  'if(s.result) highlights=[s.result,...highlights.slice(0,2)];\n  let m = { type: "innings_summary", innings: s.innings, highlights };',
);
replace(
  "if (key) enrich(b).catch(console.error);",
  "if (b.wicket)\n    for",
  "matchAI.enqueue(b);\n  ",
);
replace(
  "let verdict =",
  "if (verdict !==",
  "let verdict = await matchAI.moderate(text);\n  ",
);
replace(
  "let f = facts(await state(r.params.stream)),",
  'app.post(base + "/push"',
  `res.json({answer:await matchAI.answer(q,await state(r.params.stream))});
});
app.get("/api/admin/ai/usage",async(r,res)=>{
 if(r.user?.role!=="admin")return err(res,403,"Admin only");
 res.json(await matchAI.usage());
});`,
);
const tmp = path + ".phase7-check.mjs";
if (existsSync(tmp)) throw Error("Temporary file already exists.");
writeFileSync(tmp, src, { flag: "wx" });
try {
  execFileSync(process.execPath, ["--check", tmp], { stdio: "inherit" });
  renameSync(tmp, path);
} finally {
  if (existsSync(tmp)) unlinkSync(tmp);
}
console.log("Phase 7 installed in " + path + ". Restart the backend.");
