// One-time housekeeping for an overlay installation. Keeps every original.
import { createHash } from "node:crypto";
import {
  existsSync,
  readFileSync,
  mkdirSync,
  renameSync,
  lstatSync,
} from "node:fs";
import { fileURLToPath } from "node:url";
import { join } from "node:path";
const root = fileURLToPath(new URL("../", import.meta.url));
const original = {
  "PHASE10.md":
    "525cf6c5eb8d3199bff51213654c609b97a963de637f218fe36fd384c501288b",
  "PHASE11.md":
    "10c68a1e329f2aac50ad917da51efb0143161e76ffcbb22d0756ee75bfe12c67",
  "PHASE12.md":
    "51fae60f19981a002c0b633b02ec77a43272cce21d28c5ff7901bc394879599a",
  "PHASE13.md":
    "22082625ffd18156a37027f660157cfcfe9eb592844415086a2f036705779bf6",
  "PHASE14.md":
    "e8c903de4a81a17706eea7c22382eceae51363c48d437a712e9bf6785249152c",
  "PHASE15.md":
    "4fddff50f996c6f3d68f2e769c1d0c0d4e042d7eab3358963b0f03f387a70075",
  "PHASE16.md":
    "e5c524419b1a799695ed10f031afba3a7f635702f6dec19c4b4ec5211f4c72fe",
  "PHASE6.md":
    "5812f8d413f44d0af285170660dd56852fe316399ba81006ed7079a851005347",
  "PHASE7.md":
    "b44b8ea168b168ec620a661a92807c8d6b64ad1f4c597d58f0e84349479fa450",
  "PHASE8.md":
    "fe8ff2077c49335eda20f3456d5d13cc5f1ffeac0290342cadb0022a5a735c06",
  "PHASE9.md":
    "97aa00eb62e00c4e16c2f94097b62a452ecebf0eae55d78af6e06b8242aa8ee1",
  "apply-phase7.mjs":
    "e105f796366b7ac9fd26334f193d81696ffb454d371ee362cd543e4a6bd1a77e",
};
const dest = join(root, "backups", "pre-audit-notes");
for (const [file, hash] of Object.entries(original)) {
  const from = join(root, file);
  if (!existsSync(from)) continue;
  const to = join(dest, file);
  if (
    !lstatSync(from).isFile() ||
    existsSync(to) ||
    (file.endsWith(".md") && !existsSync(join(root, "docs", "phases", file))) ||
    createHash("sha256")
      .update(readFileSync(from, "utf8").replaceAll("\r\n", "\n"))
      .digest("hex") !== hash
  ) {
    console.log("Kept for manual review", file);
    continue;
  }
  mkdirSync(dest, { recursive: true });
  renameSync(from, to);
  console.log("Moved original to backups/pre-audit-notes", file);
}
