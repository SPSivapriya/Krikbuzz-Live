import { copyFile } from "node:fs/promises";
const files = {
  "icons.js": "lucide/dist/umd/lucide.min.js",
  "inter.woff2":
    "@fontsource-variable/inter/files/inter-latin-wght-normal.woff2",
  "sport.woff2":
    "@fontsource/barlow-condensed/files/barlow-condensed-latin-700-normal.woff2",
};
for (const code of ["in", "au", "gb-eng", "za", "nz", "pk", "lk", "bd", "af"])
  files[code + ".svg"] = "flag-icons/flags/4x3/" + code + ".svg";
for (const [name, path] of Object.entries(files)) {
  await copyFile(
    new URL("../node_modules/" + path, import.meta.url),
    new URL("../public/" + name, import.meta.url),
  );
}
console.log("Copied", Object.keys(files).length, "static assets.");
