export const name = "wrangler-observability";

// Fails when wrangler.toml, wrangler.json, or wrangler.jsonc exists and Workers Logs are off: neither `observability.enabled`
// nor `observability.logs.enabled` (which the first is short for) is true.
// Offline, reads the config only. Skip repos with no wrangler file.

const WRANGLER_FILE = /(?:^|\/)wrangler\.(?:toml|jsonc?)$/;

/**
 * JSONC as JSON of the same length: comments and trailing commas become spaces, text inside a string ("https://...") stays.
 * One pass over the characters: a regular expression for this can take exponential time on a file full of comment marks.
 */
export function plainJson(text) {
  const out = text.split("");
  const wipe = (from, to) => { for (let k = from; k < to; k++) if (out[k] !== "\n") out[k] = " "; };
  let comma = -1; // a comma with nothing after it yet
  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    if (/\s/.test(ch)) continue;
    if (ch === "/" && (text[i + 1] === "/" || text[i + 1] === "*")) {
      const line = text[i + 1] === "/";
      const at = text.indexOf(line ? "\n" : "*/", i + 2);
      const end = at < 0 ? text.length : at + (line ? 0 : 2);
      wipe(i, end);
      i = end - 1;
      continue;
    }
    if ((ch === "}" || ch === "]") && comma >= 0) out[comma] = " ";
    comma = ch === "," ? i : -1;
    if (ch === '"') for (i++; i < text.length && text[i] !== '"'; i++) if (text[i] === "\\") i++;
  }
  return out.join("");
}
export const parseJsonc = (text) => JSON.parse(plainJson(text));

function checkWranglerConfig(content, filename) {
  if (filename.endsWith(".toml")) {
    let table = "";
    for (const l of content.split("\n")) {
      const line = l.replace(/#.*$/, "").trim();
      if (line.startsWith("[") && line.endsWith("]")) { table = line.replace(/[[\]]/g, "").trim(); continue; }
      const on = /^([\w.]+)\s*=\s*true$/.exec(line);
      if (on && ["observability.enabled", "observability.logs.enabled"].includes(table ? `${table}.${on[1]}` : on[1])) return true;
      if (!table && /^observability\s*=/.test(line) && line.split(/[{,}]/).some((part) => /^enabled\s*=\s*true$/.test(part.trim()))) return true;
    }
    return false;
  }
  try {
    const o = parseJsonc(content)?.observability;
    return o?.enabled === true || o?.logs?.enabled === true;
  } catch {
    return false;
  }
}

export function run({ files = [], read }) {
  const configs = files.filter((f) => WRANGLER_FILE.test(f));
  if (configs.length === 0) return { pass: true, findings: [] };

  const findings = [];
  for (const f of configs) {
    const text = read?.(f);
    if (text == null) continue;
    const ok = checkWranglerConfig(text, f);
    if (!ok) {
      findings.push({
        file: f,
        line: 0,
        message: `${f} has no observability.enabled = true: production Worker logs are not kept`,
      });
    }
  }

  return { pass: findings.length === 0, findings };
}
