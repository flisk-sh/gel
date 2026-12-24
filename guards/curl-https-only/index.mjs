// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// Mirrors SonarCloud S6506 (a download that can fall back to a plain protocol). `curl` follows a redirect to
// http:// unless told not to, so a download for a build or an installer needs `--proto '=https'` (with
// `--tlsv1.2` if you want a floor). Fails when a `curl` command in a workflow, a shell script or a Dockerfile has
// no `--proto` flag. Only a curl that runs counts: the first word of a command, or a later word followed by curl
// arguments (`xargs curl -s`, `bash -c "curl ..."`), not a package name, `which curl` or an echo message.
// Skipped: comment lines, heredoc bodies, `curl --version`/`--help`, and a curl whose every target is local:
// localhost, *.localhost, 127.0.0.1, [::1] or 0.0.0.0, with or without http://. A target that is a variable counts as
// local only when `--resolve` pins it to loopback or a `Host:` header names a local host.
// Existing hits are frozen in docs/gel.json as "curl_https_only": {"baseline": {"<file>": <count>}}: a file may only
// get cleaner, a file not listed must be clean.
export const name = "curl-https-only";

const LOCAL_HOST = /^(?:(?:[^\s/]*\.)?localhost|127\.\d+\.\d+\.\d+|\[::1\]|0\.0\.0\.0)$/i;
const LOOPBACK_PIN = /^[+-]?(.+):(?:127\.\d+\.\d+\.\d+|\[?::1\]?)$/;
// In this and in hostOf each character has one way to match, so a crafted line cannot make the match backtrack.
const ONLY_VARS = /^(?:\$\w+|\$\{[^}]*\}+|\$\(\)|\$[@*])+$/;
// Commands that take the word curl as data: package managers, lookups, searches and prints.
const DATA = /^(?:apt|apt-get|aptitude|apk|yum|dnf|microdnf|zypper|pacman|brew|pip3?|conda|choco|winget|scoop|which|type|whereis|grep|egrep|rg|sed|echo|printf)$/;
// Script helpers that print their text. Their quoted text is a message; `log curl -fsSL ...` still runs curl.
const MESSAGE = /^(?:die|fail|log|warn|warning|info|error|err|note|say|ok|pass|skip|abort|notice|debug)$/;
const KEYWORD = /^(?:if|then|elif|else|while|until|do|time|!|\{)$/;
// What follows curl when it is a call and not a word in a sentence: a flag, a variable, a URL or a host.
const CURL_ARG = /^(?:--?\w|\$|\{\}$|[a-z]+:\/\/|\[|localhost\b|[\w-]+(?:\.[\w-]+)+(?:[:/]|$))/i;
const VALUE_SHORT = "AbcCdDeEFhHKmoPQrtTuUwxXyYz";
const VALUE_LONG = /^--(?:cacert|capath|cert|cert-type|ciphers|config|connect-timeout|connect-to|continue-at|cookie|cookie-jar|data|data-ascii|data-binary|data-raw|data-urlencode|dump-header|form|form-string|header|interface|json|key|limit-rate|max-filesize|max-redirs|max-time|netrc-file|noproxy|oauth2-bearer|output|output-dir|pass|proxy|proxy-header|proxy-user|range|referer|request|resolve|retry|retry-delay|retry-max-time|speed-limit|speed-time|stderr|trace|trace-ascii|unix-socket|upload-file|url|url-query|user|user-agent|write-out)$/;
const SKIP_DIR = /(^|\/)(node_modules|vendor|dist|build)\//;

const isWorkflow = (f) => /^\.github\/(workflows\/[^/]+|actions\/.+\/action)\.ya?ml$/.test(f);
const isDockerfile = (f) => /(^|\/)(Dockerfile[^/]*|[^/]*\.dockerfile)$/i.test(f);
const isShell = (f) => /\.(sh|bash)$/.test(f) || !/\.[^/]*$/.test(f.slice(f.lastIndexOf("/") + 1));

// Join `\` continuations so a flag on the next line counts. Docker drops a comment line inside one. Returns [{ line, text }] with the first line number.
function logicalLines(text, docker) {
  const out = [];
  let cur = null;
  text.split("\n").forEach((raw, i) => {
    if (docker && cur && /^\s*#/.test(raw)) return;
    const cont = /\\\s*$/.test(raw);
    const piece = raw.replace(/\\\s*$/, " ");
    if (cur) cur.text += piece; else cur = { line: i + 1, text: piece };
    if (!cont) { out.push(cur); cur = null; }
  });
  if (cur) out.push(cur);
  return out;
}

// End of a double-quoted string or a `$(`: the index of the closing character, or the text length when it is missing.
function closeDouble(s, i) {
  for (; i < s.length; i++) {
    if (s[i] === "\\") i++;
    else if (s[i] === "$" && s[i + 1] === "(") i = closeParen(s, i + 2);
    else if (s[i] === '"') return i;
  }
  return s.length;
}
function closeParen(s, i) {
  for (let depth = 1; i < s.length; i++) {
    if (s[i] === "\\") i++;
    else if (s[i] === "'") { const e = s.indexOf("'", i + 1); if (e < 0) return s.length; i = e; }
    else if (s[i] === '"') i = closeDouble(s, i + 1);
    else if (s[i] === "(") depth++;
    else if (s[i] === ")" && --depth === 0) return i;
  }
  return s.length;
}
function closeBrace(s, i) {
  for (let depth = 1; i < s.length; i++) {
    if (s[i] === "{") depth++;
    else if (s[i] === "}" && --depth === 0) return i;
  }
  return s.length;
}

// A small shell reader, enough to tell a command from its arguments. Returns the simple commands of one logical line
// as { words: [{ text, quoted, open }], end, list } and `subs`, the text of every `$(...)`, backtick and `${...}`.
// `text` has its quotes removed and each substitution replaced by `$()`, or by the local URL it looks up
// (`$(grep -o 'http://localhost:[0-9]+' out)`); `quoted` holds the quoted parts.
const standIn = (sub) => {
  const urls = sub.match(/https?:\/\/[^\s'"]+/gi) ?? [];
  return urls.length > 0 && urls.every((u) => LOCAL_HOST.test(hostOf(u))) ? "http://localhost" : "$()";
};
export function parse(s) {
  const cmds = [], subs = [];
  let cmd = { words: [], end: "", list: false }, word = null, skip = false;
  const put = (t) => { word ??= { text: "", quoted: [], open: false }; word.text += t; };
  const endWord = () => { if (word && !skip) cmd.words.push(word); if (word) skip = false; word = null; };
  const endCmd = (end, list = false) => { endWord(); skip = false; cmd.end = end; cmds.push(cmd); cmd = { words: [], end: "", list }; };
  // the text of a double-quoted part, with its substitutions taken out
  const expand = (t) => {
    let out = "";
    for (let i = 0; i < t.length; i++) {
      if (t[i] === "\\" && i + 1 < t.length) { out += /["$`\\]/.test(t[i + 1]) ? t[i + 1] : t[i] + t[i + 1]; i++; }
      else if (t[i] === "$" && t[i + 1] === "(") { const e = closeParen(t, i + 2), sub = t.slice(i + 2, e); subs.push(sub); out += standIn(sub); i = e; }
      else if (t[i] === "$" && t[i + 1] === "{") { const e = closeBrace(t, i + 2); subs.push(t.slice(i + 2, e)); out += t.slice(i, e + 1); i = e; }
      else if (t[i] === "`") { const e = t.indexOf("`", i + 1); const z = e < 0 ? t.length : e; subs.push(t.slice(i + 1, z)); out += "$()"; i = z; }
      else out += t[i];
    }
    return out;
  };
  for (let i = 0; i < s.length; i++) {
    const c = s[i];
    if (/\s/.test(c)) endWord();
    else if (c === "\\") { put(s[i + 1] ?? ""); i++; }
    else if (c === "'" || c === '"') {
      const e = c === '"' ? closeDouble(s, i + 1) : s.indexOf("'", i + 1);
      const z = e < 0 ? s.length : e;
      const t = c === '"' ? expand(s.slice(i + 1, z)) : s.slice(i + 1, z);
      put(t); word.quoted.push(t); if (z === s.length) word.open = true;
      i = z;
    } else if (c === "$" && (s[i + 1] === "(" || s[i + 1] === "{")) {
      const e = s[i + 1] === "(" ? closeParen(s, i + 2) : closeBrace(s, i + 2);
      put(expand(s.slice(i, e + 1))); i = e;
    } else if (c === "`") { const e = s.indexOf("`", i + 1); const z = e < 0 ? s.length : e; put(expand(s.slice(i, z + 1))); i = z; }
    else if ((c === "<" || c === ">") && s[i + 1] === "(") { endWord(); endCmd("("); i++; }
    else if (c === "<" || c === ">" || (c === "&" && s[i + 1] === ">")) {
      if (word && /^\d+$/.test(word.text)) word = null;
      endWord();
      while (/[<>&|]/.test(s[i + 1] ?? "")) i++;
      skip = true; // the next word is the file
    } else if (/[;|&()]/.test(c)) {
      const list = c === "(" && word !== null && word.text.endsWith("="); // NAME=( ... ) holds words, not a command
      endCmd(c === "|" && s[i + 1] !== "|" ? "|" : ";", list);
      if (s[i + 1] === c && c !== "(" && c !== ")") i++;
    } else put(c);
  }
  endCmd("");
  return { cmds, subs };
}

// The host a target names, without scheme, user, port and path. `${VAR:-default}` is read as its default.
function hostOf(target) {
  const t = target.replace(/^\$\{\w+:?-([^}]*)\}/, "$1").replace(/^[a-z][a-z0-9+.-]*:\/\//i, "");
  const authority = /^(?:\$\{[^}]*\}|\$(?!\{)|[^/?#$])*/.exec(t)[0].replace(/^.*[^$]@/, "");
  return /^(?:\$\{[^}]*\}|\$(?!\{)|\[[^\]]*\]|[^:$[])*/.exec(authority)[0];
}

// The arguments of one curl call: is every target on this machine?
function onlyLocal(args) {
  const targets = [], pins = [];
  let localHeader = false;
  const take = (flag, value = "") => {
    if (flag === "--url") targets.push(value);
    if (flag === "--resolve") pins.push(LOOPBACK_PIN.exec(value)?.[1] ?? null);
    const host = flag === "-H" || flag === "--header" ? /^host:\s*(\S+)/i.exec(value)?.[1] : null;
    if (host && LOCAL_HOST.test(hostOf(host))) localHeader = true;
  };
  for (let i = 0; i < args.length; i++) {
    const a = args[i];
    if (/^--\w/.test(a)) {
      const eq = a.indexOf("=");
      if (eq > 0) take(a.slice(0, eq), a.slice(eq + 1));
      else if (VALUE_LONG.test(a)) take(a, args[++i]);
    } else if (/^-\w/.test(a)) {
      const at = [...a].findIndex((ch, k) => k > 0 && VALUE_SHORT.includes(ch));
      if (at > 0) take("-" + a[at], a.slice(at + 1) || args[++i]);
    } else if (!/^[{}]$/.test(a)) targets.push(a);
  }
  const pinned = pins.length > 0 && pins.every((p) => p !== null);
  const pinnedHosts = pinned ? pins.map(hostOf) : [];
  const isLocal = (t) => {
    const host = hostOf(t);
    return LOCAL_HOST.test(host) || pinnedHosts.includes(host) || (ONLY_VARS.test(host) && (pinned || localHeader));
  };
  return targets.length > 0 && targets.every(isLocal);
}

const isSafe = (args) => args.some((a) => /^--proto(?:-default)?\b/.test(a)) || /^(?:-V|--version|--help)$/.test(args[0]) || onlyLocal(args);

// Does this shell text run a curl that may fall back to http? `loose` is for text that may not be a script (a quoted
// string, a YAML value): there the word after curl must look like a curl argument.
function runsOpenCurl(text, loose = false) {
  const { cmds, subs } = parse(text);
  if (subs.some((s) => runsOpenCurl(s, loose))) return true;
  return cmds.some(({ words, end, list }, n) => {
    let first = 0;
    while (first < words.length && (KEYWORD.test(words[first].text) || /^\w+\+?=/.test(words[first].text))) first++;
    const at = words.findIndex((w, i) => w.text === "curl" && i + 1 < words.length
      && ((i === first && !loose && !list) || CURL_ARG.test(words[i + 1].text)));
    const before = at < 0 ? words : words.slice(0, at);
    const isData = before.some((w) => DATA.test(w.text));
    if (at >= 0 && !isData && !isSafe(words.slice(at + 1).map((w) => w.text))) return true;
    // Quoted text can be a script (`bash -c "curl ..."`). Printed text is one only when it is piped to a shell; a
    // quote that does not close on this line is read anyway, because its other half is on another line.
    const toShell = end === "|" && cmds[n + 1]?.words.some((w) => /^(?:ba|z|da)?sh$/.test(w.text));
    const isText = (isData || MESSAGE.test(words[first]?.text ?? "")) && !toShell;
    return before.some((w) => (!isText || w.open) && w.quoted.some((q) => /\bcurl\s/.test(q) && runsOpenCurl(q, true)));
  });
}

const DOCKER_DATA = /^\s*(?:FROM|LABEL|MAINTAINER|COPY|ADD|EXPOSE|USER|WORKDIR|VOLUME|STOPSIGNAL)\s/i;
const DOCKER_RUN = /^\s*(?:ONBUILD\s+)?(?:(?:RUN|ENTRYPOINT)\s+|(?:HEALTHCHECK\s.*?)?\bCMD\s+)(?:--\w+=\S+\s+)*/i;

function isOpenCurl(kind, cmd) {
  if (!/\bcurl\s/.test(cmd)) return false;
  if (kind === "docker") return !DOCKER_DATA.test(cmd) && runsOpenCurl(cmd.replace(DOCKER_RUN, ""));
  if (kind === "shell") return runsOpenCurl(cmd);
  const [lead, key] = /^\s*(?:-\s+)*(?:([\w-]+):\s+)?/.exec(cmd);
  if (/^(?:name|description|title)$/.test(key ?? "")) return false;
  return runsOpenCurl(cmd.slice(lead.length), key === undefined ? /^\s*-\s/.test(lead) : key !== "run");
}

export function hitsFor(file, text) {
  const kinds = isWorkflow(file) ? "yaml" : isDockerfile(file) ? "docker" : isShell(file) && !SKIP_DIR.test(file) ? "shell" : null;
  if (!kinds) return [];
  if (kinds === "shell" && !/^#!/.test(text) && !/\.(sh|bash)$/.test(file)) return [];
  const out = [];
  let heredoc = null;
  for (const { line, text: t } of logicalLines(text, kinds === "docker")) {
    const first = t.split("\n")[0];
    if (heredoc) { if (first.trim() === heredoc) heredoc = null; continue; }
    const doc = /<<-?\s*['"]?(\w+)['"]?/.exec(t);
    if (doc && kinds !== "yaml") heredoc = doc[1];
    if (/^\s*#/.test(t)) continue;
    const cmd = t.replace(/\s+#.*$/, "");
    if (!isOpenCurl(kinds, cmd)) continue;
    out.push({ file, line, message: "curl without --proto '=https', a redirect can drop to http (S6506)" });
  }
  return out;
}

export function run({ files, cfg, read }) {
  const baseline = cfg?.curl_https_only?.baseline ?? {};
  const findings = [];
  for (const f of files) {
    const text = read(f);
    if (text == null) continue;
    const hits = hitsFor(f, text);
    if (hits.length > Number(baseline[f] ?? 0)) findings.push(...hits);
  }
  return { pass: findings.length === 0, findings };
}
