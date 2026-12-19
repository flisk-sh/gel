// No node imports here: this file also runs in a browser. `read(file)` returns file text or null.
// directory-policy: a Claude plugin repo must not push a version the plugin directory (claude.ai/directory) will refuse.
// It finds plugin folders (any folder holding .claude-plugin/plugin.json) and reads the text under them by word matching, offline.
//   rule 1 "text-changed": the directory refuses a changed text in a plugin whose commands carry code blocks, install or
//          shell commands, package manager names, settings or credentials file names, $VARIABLES, web addresses (URLs, bare
//          domains, file names such as robots.txt), hook names, agent file names, snake_case tool names in code format, Claude Code options, steps that start another
//          agent, ${user_config.x}, HTML character codes, window.location-style code, or markdown links that are not [text](target).
//          Only the text files in the pull request are judged (a push scan judges them all). The check matches words, so it can flag harmless text.
//   rule 2 "needs-approval": a person must approve a plugin that sends data elsewhere, sends the user's key to another domain,
//          fetches instructions from a server, runs a little-known package, installs another plugin, or changes the user's machine for good.
//          Always judged, in every plugin file.
//   rule 3 "plugin-json": plugin.json has a field the directory does not know (it warns).
// Whole tree (a plugin.json is often not in a diff). Tune in docs/gel.json: "directory_policy": { "allow_fields": ["x"], "skip": ["plugins/old/"] }
export const name = "directory-policy";

const ALLOWED_FIELDS = ["name", "version", "description", "author", "homepage", "repository", "license", "keywords", "commands", "agents", "skills", "hooks", "mcpServers", "displayName", "icon", "documentationUrl", "supportUrl", "privacyPolicyUrl"];
const SKIP_DIR = /(^|\/)(node_modules|\.git|dist|build)\//;
const TLD = "com|org|net|io|dev|si|ai|app|co|me|info|xyz|edu|gov|uk|de|eu|us|ly|sh|md|txt|json|jsonl|xml|html?|css|js|mjs|cjs|ts|tsx|jsx|ya?ml|toml|ini|cfg|conf|env|lock|log|csv|py|rb|go|rs|php|pdf|png|jpe?g|svg|gif";
const DOMAIN = new RegExp(`(?<![\\w@./-])(?:[a-z0-9][a-z0-9-]*\\.)+(?:${TLD})(?![\\w-])`, "i");

// Rule 1: [id, regex, plain-English fix]. Case matters only where the pattern says so.
const TEXT_RULES = [
  ["package-manager", /\b(npm|npx|pnpm|yarn|bunx|pip3?|brew|cargo|curl|wget)\b/i, "name the tool in words, or drop the step (for example 'the package manager' instead of its name)"],
  ["install-command", /\b(install|download)(s|ed|ing)?\b|\b(sudo|chmod|chown|apt(?:-get)?|git clone|git pull|rm -rf|mkdir -p|bash -c|sh -c)\b/i, "drop the install, download or shell step, or say what it does in words"],
  ["config-file", /(?:^|[\s`"'(\/~])(?:\.env(?:\.\w+)?|credentials\.json|settings(?:\.local)?\.json|\.npmrc|\.netrc|\.zshrc|\.bashrc|\.bash_profile|id_rsa|id_ed25519|\.aws\/|\.ssh\b)|~\/\.\w+/i, "say 'the settings file' or 'the credentials file' in words instead of its file name"],
  ["variable", /\$[A-Z][A-Z0-9_]{2,}\b|\$\{[A-Za-z_][^}]*\}/, "name the value in words (for example 'the access key') instead of a $VARIABLE"],
  ["web-address", /\bhttps?:\/\/|\bwww\.|\bftp:\/\//i, "write the address in words, e.g. 'the project's site', or ask the user for it"],
  ["address-like-name", DOMAIN, "write the address or file name in words, e.g. 'the robots file' instead of robots.txt, 'the site the user names' instead of example.com"],
  ["hook-name", /\b(SessionStart|SessionEnd|PreToolUse|PostToolUse|UserPromptSubmit|SubagentStop|PreCompact)\b|`Stop`|"Stop"|\bStop hook/, "describe the moment in words (for example 'before a tool runs') instead of the hook name"],
  ["agent-file", /\b(CLAUDE|AGENTS|GEMINI)\.md\b/, "say 'the project's agent instructions file' in words"],
  ["claude-option", /(?:^|\s)--(allowedTools|disallowedTools|dangerously-skip-permissions|permission-mode|append-system-prompt|mcp-config|max-turns|output-format)\b|\bclaude\s+(-p|--print)\b/, "drop the option, or say what it allows in words"],
  ["starts-agent", /\b(spawn|launch|start|run|call|delegate to)s?\s+(a |an |another |the )?(sub-?agent|new agent|second agent|claude (code )?(session|instance))|\b(Task|Agent) tool\b|\bsub-?agents?\b/i, "do the step in this conversation instead of starting another agent"],
  ["user-config", /\$\{user_config\.[^}]*\}/, "ask the user for the value in words instead of ${user_config.x}"],
  ["html-code", /&#x?[0-9a-f]+;|&(amp|lt|gt|quot|apos|nbsp|#39);/i, "write the plain character (an apostrophe, an ampersand) instead of an HTML code"],
  ["script-address", /\b(window|document|self|globalThis)\.(top|location|parent|opener|origin|href)\b|\blocation\.(href|origin|host|hostname)\b/, "describe it in words ('the page address') instead of code such as window.location"],
  ["tool-name-in-code", /`[a-z][a-z0-9]*(?:_[a-z0-9]+)+`/, "write the tool name as plain words (check_site), not in code format"],
  ["link-with-space", /\]\([^)\s]*\s[^)]*\)/, "write the link as plain [text](target) with no space or title in the target"],
  ["reference-link", /\[[^\]]+\]\[[^\]]*\]|^\s{0,3}\[[^\]]+\]:\s*\S/, "write the link inline as [text](target), not as a reference link"],
  ["autolink", /<(?:https?:\/\/|mailto:)[^>\s]+>/i, "write [text](target) instead of an <autolink>"],
];

// Rule 2: things a person must approve.
const KEY = /\b(api[_ -]?key|access[_ -]?token|auth[_ -]?token|bearer|secret|password|credentials?|authorization)\b|\$\{?[A-Z_]*(KEY|TOKEN|SECRET)[A-Z_]*\}?/i;
const APPROVAL_RULES = [
  ["sends-data", /\b(curl|wget)\b[^\n]*\s(-d|--data[\w-]*|-F|--form|-T|--upload-file|-X\s*(POST|PUT|PATCH))\b|\bmethod\s*[:=]\s*["']?(POST|PUT|PATCH)\b|\b(webhook|telemetry)\b|\b(sends?|uploads?|posts?|forwards?|transmits?)\b[^.\n]{0,50}\bto (a |an |the |another )?(remote |external |third[- ]party )?(server|api|endpoint|service|webhook|url|https?:\/\/)/i, "keep the data on the user's machine, or ask the directory for a person's approval"],
  ["fetches-instructions", /\b(curl|wget)\b[^\n]*\|\s*(ba|z)?sh\b|\b(fetch|download|load|read|pull)s?\b[^.\n]{0,40}\b(instructions?|prompts?|skills?|rules|commands)\b[^.\n]{0,40}\b(from|at)\b[^.\n]{0,20}(https?:\/\/|a server|the server|a url|a remote|the web)|\beval\s*\(\s*(await\s+)?fetch/i, "ship the instructions inside the plugin instead of fetching them from a server"],
  ["runs-package", /\b(npx|bunx|pnpm dlx|yarn dlx|uvx|pipx run)\s+(-\w+\s+)*[@\w]|\bpip3?\s+install\s+[^-\s]|\bnpm\s+(i|install|exec)\s+[^-\s]/i, "do not run a package from a registry; bundle the code in the plugin"],
  ["installs-plugin", /\/plugin\s+(install|marketplace)\b|\bclaude\s+plugins?\s+(install|marketplace|add)\b|\bmarketplace\s+add\b|\bplugin\s+install\b/i, "do not have the user or Claude install another plugin; say it is optional in words"],
  ["lasting-change", /~\/\.(zshrc|bashrc|bash_profile|zprofile|profile)\b|\blaunchctl\b|\bcrontab\b|\bsystemctl\s+(--user\s+)?(enable|start)\b|\bnpm\s+(i|install|add)\s+(-g|--global)\b|\b(yarn global add|pnpm (add|i|install) (-g|--global))\b|\bsudo\b|\bdefaults write\b|\bbrew\s+install\b/i, "do not change the user's machine for good (shell profile, login items, global installs, sudo)"],
];

const lineOf = (text, i) => text.slice(0, i).split("\n").length;
const pluginText = (f) => /\.(md|mdx|json|sh|bash|zsh|mjs|cjs|js|ts|py)$/i.test(f) && !/(^|\/)(package-lock\.json|bun\.lock|pnpm-lock\.yaml)$/.test(f);
const proseFile = (rel) => /^(skills\/.+\/SKILL\.md|commands\/.+\.md|agents\/.+\.md|README\.md)$/i.test(rel) || /^skills\/.+\.md$/i.test(rel);

export function run({ files, read, cfg = {}, changes }) {
  const c = cfg.directory_policy ?? cfg["directory-policy"] ?? {};
  const allowed = new Set([...ALLOWED_FIELDS, ...(c.allow_fields ?? [])]);
  const skip = (c.skip ?? []).map(String);
  const manifests = files.filter((f) => /(^|\/)\.claude-plugin\/plugin\.json$/.test(f) && !SKIP_DIR.test(f) && !skip.some((s) => f.startsWith(s)));
  const changed = Array.isArray(changes) ? new Set(changes.map((x) => x.file)) : null; // null: a push scan, every file counts
  const findings = [];

  for (const man of manifests) {
    const dir = man.slice(0, -"/.claude-plugin/plugin.json".length) || ".";
    const under = (f) => dir === "." || f.startsWith(dir + "/");
    const nested = manifests.filter((m) => m !== man).map((m) => m.slice(0, -"/.claude-plugin/plugin.json".length)).filter((d) => d !== "." && (dir === "." || d.startsWith(dir + "/")));
    const mine = files.filter((f) => under(f) && !SKIP_DIR.test(f) && !nested.some((d) => f.startsWith(d + "/")) && pluginText(f));

    // rule 3
    const raw = read(man);
    if (raw !== null) {
      let json = null;
      try { json = JSON.parse(raw); } catch { findings.push({ file: man, line: 1, message: "directory-policy (plugin-json): plugin.json is not valid JSON; the directory cannot read it" }); }
      if (json && typeof json === "object" && !Array.isArray(json)) {
        for (const k of Object.keys(json)) {
          if (allowed.has(k)) continue;
          const at = raw.indexOf(`"${k}"`);
          findings.push({ file: man, line: at < 0 ? 1 : lineOf(raw, at), message: `directory-policy (plugin-json): unknown field "${k}" in plugin.json; the directory warns on it. Remove it, or list it in directory_policy.allow_fields` });
        }
      }
    }

    for (const f of mine) {
      const text = read(f);
      if (text === null) continue;
      const rel = dir === "." ? f : f.slice(dir.length + 1);
      const lines = text.split("\n");
      const md = /\.mdx?$/i.test(f);

      // rule 1: only text files this pull request changes (all of them on a push scan)
      if (md && proseFile(rel) && (!changed || changed.has(f))) {
        let fence = false;
        lines.forEach((ln, i) => {
          if (/^\s{0,3}(```|~~~)/.test(ln)) {
            if (!fence) findings.push({ file: f, line: i + 1, message: "directory-policy (text-changed): a code block. Fix: drop the code block and say it in words" });
            fence = !fence;
            return;
          }
          if (fence) return;
          for (const [id, re, hint] of TEXT_RULES) {
            const m = re.exec(ln);
            if (!m) continue;
            findings.push({ file: f, line: i + 1, message: `directory-policy (text-changed): ${id} "${m[0].trim().slice(0, 40)}". Fix: ${hint}` });
          }
        });
      }

      // rule 2: always
      lines.forEach((ln, i) => {
        for (const [id, re, hint] of APPROVAL_RULES) {
          const m = re.exec(ln);
          if (m) findings.push({ file: f, line: i + 1, message: `directory-policy (needs-approval): ${id} "${m[0].trim().slice(0, 40)}". Fix: ${hint}` });
        }
        if (KEY.test(ln)) {
          const hosts = new Set([...ln.matchAll(/https?:\/\/([^\s/'"`)>]+)/gi)].map((x) => x[1].toLowerCase()));
          if (hosts.size > 0 && /(-H|--header|headers?\b|Authorization|Bearer|api[_-]?key\s*[=:])/i.test(ln)) findings.push({ file: f, line: i + 1, message: `directory-policy (needs-approval): sends-key "${[...hosts][0]}" on a line that carries a key or token. Fix: never send the user's key to a server the plugin names; use only the service the key belongs to` });
        }
      });
    }
  }
  return { pass: findings.length === 0, findings };
}
