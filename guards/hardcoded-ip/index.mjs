// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// Mirrors SonarCloud S1313 (a hardcoded IP address). An address in the code outlives the machine or the range it
// named, and an allow or block list built from one goes wrong without anyone noticing. Fails when a quoted string in
// a source file is an IPv4 address (with or without /bits or :port), or a URL whose host is one.
// Not counted, as in SonarCloud: loopback (127.x), 0.0.0.0, 255.255.255.255 and the documentation ranges
// (192.0.2.x, 198.51.100.x, 203.0.113.x). Test files, built output, comment lines and NOSONAR lines are skipped.
export const name = "hardcoded-ip";

const SKIP_DIR = /(^|\/)(node_modules|vendor|dist|build|tests?|Tests|__tests__|__mocks__|fixtures|e2e)\//;
const TEST_FILE = /(\.(test|spec)\.[cm]?[jt]sx?|_test\.(go|py)|Tests?\.swift|(^|\/)test_[^/]*\.py|\.d\.ts)$/;
const isCode = (f) => /\.([cm]?[jt]sx?|py|go|swift|rb|java|cs|php)$/.test(f) && !TEST_FILE.test(f) && !SKIP_DIR.test(f);

const OCTET = "(?:25[0-5]|2[0-4]\\d|1\\d\\d|[1-9]?\\d)";
const IP = `(?:${OCTET}\\.){3}${OCTET}`;
// The whole string: an address, or scheme://[user@]address followed by a port, path or nothing.
const LITERAL = new RegExp(`(["'\`])(?:[a-z][a-z0-9+.-]*://(?:[^"'\`/@\\s]*@)?(${IP})(?=[:/?#"'\`])[^"'\`\\s]*|(${IP})(?:/\\d{1,2}|:\\d{1,5})?)\\1`, "gi");
const HARMLESS = /^(127\.|0\.0\.0\.0$|255\.255\.255\.255$|192\.0\.2\.|198\.51\.100\.|203\.0\.113\.)/;

export function hitsFor(file, text) {
  if (!isCode(file)) return [];
  const out = [];
  text.split("\n").forEach((line, i) => {
    if (/^\s*(\/\/|\/\*|\*|#)/.test(line) || /NOSONAR/.test(line)) return;
    for (const m of line.matchAll(LITERAL)) {
      const ip = m[2] ?? m[3];
      if (HARMLESS.test(ip)) continue;
      out.push({ file, line: i + 1, message: `hardcoded IP address ${ip}, read it from config or say why it is fixed (S1313)` });
      break;
    }
  });
  return out;
}

export function run({ files, read }) {
  const findings = [];
  for (const f of files) {
    if (!isCode(f)) continue;
    const text = read(f);
    if (text != null) findings.push(...hitsFor(f, text));
  }
  return { pass: findings.length === 0, findings };
}
