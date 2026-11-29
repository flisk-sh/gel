import { readdirSync, readFileSync, writeFileSync } from "node:fs";
const issues = readdirSync("issues").filter((f) => f.endsWith(".md")).sort().map((f) => {
  const [, fm, body] = readFileSync(`issues/${f}`, "utf8").match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  const o = Object.fromEntries(fm.split("\n").map((l) => [l.slice(0, l.indexOf(":")), l.slice(l.indexOf(":") + 1).trim()]));
  return { ...o, body: body.trim() };
});
writeFileSync("src/issues.json", JSON.stringify(issues));
console.log(`gen: ${issues.length} issues`);
