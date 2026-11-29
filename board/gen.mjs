import { readdirSync, readFileSync, writeFileSync } from "node:fs";
const issues = readdirSync("issues").filter((f) => f.endsWith(".md")).sort().map((f) => {
  const [, fm, body] = readFileSync(`issues/${f}`, "utf8").match(/^---\n([\s\S]*?)\n---\n([\s\S]*)$/);
  const o = Object.fromEntries(fm.split("\n").map((l) => l.split(/:\s*/, 2)));
  return { ...o, body: body.trim() };
});
writeFileSync("src/issues.json", JSON.stringify(issues));
console.log(`gen: ${issues.length} issues`);
