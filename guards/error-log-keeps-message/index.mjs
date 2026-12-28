// No node imports here: this file also runs in a browser. `read(file)` returns file text or null.
// error-log-keeps-message: in a Cloudflare Worker, `console.error('label', error)` can be kept as the label and a line of the stack,
// without the error's message (seen in Flisk Traces, docs/adr/0118). Nobody can fix a bug from that, so the name and message go into
// the first argument: console.error(`label ${String(error)}`, error?.stack ?? error). A line with `gel-ignore` is skipped.
import { withoutComments } from "../../lib/js-code.mjs";

export const name = "error-log-keeps-message";

const WORKER = ["wrangler.toml", "wrangler.json", "wrangler.jsonc"];
const SOURCE = /\.([cm]?[jt]s|jsx|tsx)$/;
const NOT_SERVER = /(?:(^|\/)(tests?|__tests__|fixtures?|e2e|bench|evals?|scripts?|bin|public|site|node_modules|vendor|dist|build)\/)|(?:\.(test|spec)\.[a-z]+$)/;
// A label in quotes (no ${} in it, so it holds nothing of the error), then only the caught error.
const BARE = /\bconsole\.error\(\s*(?:'[^']*'|"[^"]*"|`[^`$]*`)\s*,\s*(?:e|err|error|ex|cause)\s*\)/;

export function run({ files, read }) {
  const findings = [];
  if (!WORKER.some((f) => read(f) !== null)) return { pass: true, findings };
  for (const f of files) {
    if (!SOURCE.test(f) || NOT_SERVER.test(f)) continue;
    const text = read(f);
    if (text === null) continue;
    text.split("\n").forEach((line, i) => {
      if (line.includes("gel-ignore") || /^\s*(\/\/|\*|\/\*)/.test(line)) return;
      if (BARE.test(withoutComments(line))) findings.push({ file: f, line: i + 1, message: "the log can lose the error's message: write its name and message into the first string, as console.error(`label ${String(error)}`, error?.stack ?? error)" });
    });
  }
  return { pass: findings.length === 0, findings };
}
