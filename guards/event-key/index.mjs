// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// From Flisk Traces, repaired in flisk-sh/chat#1272: a browser that fills in a saved value sends a `keydown` that has no `key`. Then
// `e.key.length` throws, and the page's own key handler is what broke. `e.key?.length` is false for it, like for any key it does not want.
// Only a variable that is a key event is read: `(e) => e.key.localeCompare(...)` on the entries of a list is something else, so the function
// has to say that it handles keys. Code in strings and comments is not code.
// Not seen: `const { key } = e`, and an event with a name that is not in EVENT.
import { closing, codeOnly, isWrittenCode, lineAt } from "../../lib/js-code.mjs";

export const name = "event-key";

const EVENT = "e|ev|evt|event";
const USE = new RegExp(String.raw`(?<![\w$.])(${EVENT})(\s*\.\s*key)\s*\.\s*(?:length|(?:to(?:Lower|Upper)Case|(?:starts|ends)With|charCodeAt|codePointAt|includes|indexOf|match|replace|trim)(?=\s*\())(?![\w$])`, "g");
// what stands in front of a function, or its type, when it is there for keys
const KEYS = /key(?:down|up|press)|keyboard/i;

/** Pure: { from, to } of the innermost function that has `event` as a parameter and holds `at`, or null. */
function functionOf(code, event, at) {
  const param = new RegExp(String.raw`(?:(?<![\w$.])${event}\s*=>|(?<!\b(?:if|for|while|switch|catch|with)\s*)\(\s*${event}\b[^()]*\)\s*(?::[^={]*)?(?:=>|\{))`, "g");
  let found = null;
  for (const m of code.slice(0, at).matchAll(param)) {
    let body = m.index + m[0].length;
    if (!m[0].endsWith("{")) body += code.slice(body).search(/\S/);
    else body--;
    let to = code[body] === "{" ? closing(code, body) : -1;
    if (code[body] !== "{") {
      // an arrow that returns: up to the comma, bracket or semicolon that ends it
      let depth = 0;
      for (to = body; to < code.length; to++) {
        if ("([{".includes(code[to])) depth++;
        else if (")]}".includes(code[to]) && --depth < 0) break;
        else if (!depth && /[,;]/.test(code[to])) break;
      }
    }
    if (to >= at) found = { from: m.index, body, to };
  }
  return found;
}

/** Pure: each use of a key event's `key` that throws when there is none, as [{ at, dot, line }]. `dot` is where `?.` goes. */
export function bareKeys(text) {
  if (!/\.\s*key\s*\./.test(text)) return [];
  const code = codeOnly(text), out = [];
  for (const m of code.matchAll(USE)) {
    const event = m[1], fn = functionOf(code, event, m.index);
    if (!fn) continue;
    const before = text.slice(text.lastIndexOf("\n", fn.from) + 1, fn.body), body = code.slice(fn.body, fn.to);
    const modifier = new RegExp(String.raw`(?<![\w$.])${event}\.(?:ctrlKey|metaKey|altKey|isComposing)\b`);
    if (!KEYS.test(before) && !modifier.test(body)) continue;
    // somebody asked before whether there is a key
    const asked = new RegExp(String.raw`typeof\s+${event}\.key\b|!\s*${event}\.key\b(?!\s*[.=])|(?<![\w$.])${event}\.key\s*(?:&&|\?(?![.?]))`);
    if (asked.test(code.slice(fn.body, m.index))) continue;
    out.push({ at: m.index, dot: m.index + event.length + m[2].length, line: lineAt(text, m.index) });
  }
  return out;
}

export function hitsFor(file, text) {
  if (!isWrittenCode(file)) return [];
  const lines = text.split("\n");
  // a line this long was written by a build tool, also in a file that is not called .min.js
  return bareKeys(text).filter((h) => lines[h.line - 1].length < 2000 && !/NOSONAR/.test(lines[h.line - 1])).map((h) => ({ file, line: h.line, message: "a key event can come without a `key` (a browser that fills in a saved value sends one), and this line then throws: write `.key?.`" }));
}

export function run({ files, read }) {
  const findings = [];
  for (const f of files) {
    if (!isWrittenCode(f)) continue;
    const text = read(f);
    if (text != null) findings.push(...hitsFor(f, text));
  }
  return { pass: findings.length === 0, findings };
}
