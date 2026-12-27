// The commands in a workflow file, line by line. No node imports: guards use it, and guards also run in a browser (ADR 0004).
//
// A guard that looks for `npm install` in the raw text of a workflow also finds it in a step's name and in a printed message,
// and does not see a flag that stands on the next line after a `\`.

const NOT_A_COMMAND = /^\s*(?:#|(?:-\s+)?(?:name|description)\s*:)/;
// `echo "run npm install"` prints the words. Not when the text goes into a shell, and not when it holds a `$(...)` or a backtick.
const PRINTED = /\b(echo|printf)\s+(?:-\w+\s+)?(?:"[^"$`]*"|'[^']*')(?!\s*\|)/g;

// a line without the comment at its end
function withoutHash(raw) {
  const at = raw.search(/(?:^|\s)#/);
  return at < 0 ? raw : raw.slice(0, at);
}
const command = (raw) => (NOT_A_COMMAND.test(raw) ? "" : withoutHash(raw).replace(PRINTED, "$1"));
const continues = (raw) => raw.trimEnd().endsWith("\\");

/**
 * Pure: one entry per line of `text`: `{ line, text, whole }`. `text` is the command on that line, empty for a comment, a step's
 * name or a description. `whole` is the same command with the lines a `\` adds to it, so a flag further down counts.
 */
export function commandLines(text) {
  const lines = text.split("\n");
  return lines.map((raw, i) => {
    const own = command(raw);
    if (!own || !continues(own)) return { line: i + 1, text: own, whole: own };
    const own1 = own.trimEnd().slice(0, -1);
    let whole = own1;
    for (let k = i + 1; k < lines.length; k++) {
      const next = withoutHash(lines[k]).trimEnd(); // the shell reads no flag, and no `\`, in a comment
      whole += ` ${continues(next) ? next.slice(0, -1) : next}`;
      if (!continues(next)) break;
    }
    return { line: i + 1, text: own1, whole };
  });
}

const PARTS = /\|\||&&|;/;
/** Pure: the commands (split at `||`, `&&` and `;`) that start on this line, each with the lines a `\` adds to it. */
export const partsOf = (l) => l.whole.split(PARTS).slice(0, l.text.split(PARTS).length);
