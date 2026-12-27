// No node imports here: this file also runs in a browser. `read(file)` returns file text or null.
// env-example-parity: code reads an environment variable that the repo's example env file does not list, so a new
// checkout (or a new teammate, or a deploy) does not know it must be set. Applies only when an example env file
// exists (.env.example, .env.sample, .env.template, .env.dist, example.env). Whole tree.
import { withoutComments } from "../../lib/js-code.mjs";

export const name = "env-example-parity";

const EXAMPLE = /(^|\/)(\.env\.(example|sample|template|dist)|example\.env)$/;
const SRC = /\.(m?[jt]sx?|vue|svelte|astro|py|rb|php|go|rs)$/;
const SKIP = /(^|\/)(tests?|__tests__|fixtures?|__fixtures__|testdata|e2e|bench|evals?|scripts|\.github|node_modules|docs)(\/|$)|\.(test|spec)\.[a-z]+$|(^|\/)cases\.json$/;
// Set by the platform or the runtime, never by the developer.
const SYSTEM = new Set(["NODE_ENV", "CI", "HOME", "PATH", "PWD", "USER", "SHELL", "TERM", "TZ", "LANG", "PORT", "HOST", "HOSTNAME", "DEBUG", "VERCEL", "VERCEL_ENV", "VERCEL_URL", "NETLIFY", "GITHUB_ACTIONS", "GITHUB_TOKEN", "GITHUB_SHA", "GITHUB_REF", "GITHUB_REPOSITORY", "GITHUB_OUTPUT", "RUNNER_TEMP", "MODE", "DEV", "PROD", "SSR", "BASE_URL", "TMPDIR", "NO_COLOR", "FORCE_COLOR"]);

const USE = [ // [pattern, how a fallback is written: "op" is ?? or ||, "arg" is a second argument]
  [/process\.env\.([A-Z][A-Z0-9_]*)/g, "op"],
  [/process\.env\[\s*["']([A-Z][A-Z0-9_]*)["']\s*\]/g, "op"],
  [/import\.meta\.env\.([A-Z][A-Z0-9_]*)/g, "op"],
  [/os\.environ(?:\.get)?\s*[[(]\s*["']([A-Z][A-Z0-9_]*)["']/g, "arg"],
  [/os\.getenv\(\s*["']([A-Z][A-Z0-9_]*)["']/g, "arg"],
  [/\bENV\[\s*["']([A-Z][A-Z0-9_]*)["']\s*\]/g, "op"],
  [/\b(?:env|getenv)\(\s*["']([A-Z][A-Z0-9_]*)["']/g, "arg"],
];

// A read that carries a fallback is optional: `?? "x"`, `|| "x"`, or a second argument. `undefined`, `null` and `None` are not a fallback.
const NO_VALUE = /^(undefined|null|None|nil)\b/;
const fallback = (tail, kind) => {
  const m = kind === "arg" ? tail.match(/^\s*,\s*(\S.*)$/) : tail.match(/^\s*(?:\?\?|\|\|)\s*(\S.*)$/);
  return Boolean(m) && !NO_VALUE.test(m[1]);
};

const listed = (text) => {
  const out = new Set();
  for (const line of text.split("\n")) {
    const m = line.match(/^\s*(?:#\s*)?(?:export\s+)?([A-Z][A-Z0-9_]*)\s*=/);
    if (m) out.add(m[1]);
  }
  return out;
};

export function run({ files, read, cfg = {} }) {
  const examples = files.filter((f) => EXAMPLE.test(f));
  if (!examples.length) return { pass: true, findings: [] };
  const known = new Set();
  for (const e of examples) for (const v of listed(read(e) ?? "")) known.add(v);
  const extra = new Set((cfg["env-example-parity"]?.ignore ?? cfg.env_example_parity?.ignore ?? []).map(String));

  const findings = [];
  const seen = new Set();
  for (const f of files) {
    if (!SRC.test(f) || SKIP.test(f)) continue;
    const text = read(f);
    if (text === null) continue;
    text.split("\n").forEach((raw, i) => {
      if (/^\s*(\/\/|#|\*)/.test(raw)) return;
      const line = /\.m?[jt]sx?$/.test(f) ? withoutComments(raw) : raw;
      for (const [re, kind] of USE) {
        for (const m of line.matchAll(re)) {
          const v = m[1];
          if (known.has(v) || SYSTEM.has(v) || extra.has(v) || seen.has(v)) continue;
          if (fallback(line.slice(m.index + m[0].length), kind)) continue;
          seen.add(v);
          findings.push({ file: f, line: i + 1, message: `${v} is read here but is not in ${examples[0]} (add it with a placeholder value, or list it under env_example_parity.ignore)` });
        }
      }
    });
  }
  return { pass: findings.length === 0, findings };
}
