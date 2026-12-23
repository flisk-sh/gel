export const name = "wrangler-observability";

// Fails when wrangler.toml, wrangler.json, or wrangler.jsonc exists and Workers Logs are off: neither `observability.enabled`
// nor `observability.logs.enabled` (which the first is short for) is true.
// Offline, reads the config only. Skip repos with no wrangler file.

const WRANGLER_FILE = /(?:^|\/)wrangler\.(?:toml|jsonc?)$/;

/** JSONC as JSON: comments and trailing commas go, text inside a string ("https://...") stays. */
export function parseJsonc(text) {
  const keep = (m, str) => str ?? "";
  const plain = text.replace(/("(?:[^"\\]|\\.)*")|\/\/[^\n]*|\/\*[\s\S]*?\*\//g, keep);
  return JSON.parse(plain.replace(/("(?:[^"\\]|\\.)*")|,(?=\s*[}\]])/g, keep));
}

function checkWranglerConfig(content, filename) {
  if (filename.endsWith(".toml")) {
    let table = "";
    for (const l of content.split("\n")) {
      const line = l.replace(/#.*$/, "").trim();
      const head = /^\[+([^\]]+)\]+$/.exec(line);
      if (head) { table = head[1].trim(); continue; }
      const on = /^([\w.]+)\s*=\s*true$/.exec(line);
      if (on && ["observability.enabled", "observability.logs.enabled"].includes(table ? `${table}.${on[1]}` : on[1])) return true;
      if (!table && /^observability\s*=\s*\{(?:.*[\s,{])?enabled\s*=\s*true\b/.test(line)) return true;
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
