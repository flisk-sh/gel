// No node imports here: this file also runs in a browser. `read(file)` returns the file text or null.
//
// Mirrors SonarCloud javascript:S5332 and githubactions:S5332 (clear-text protocols). A URL that starts with http://
// sends its traffic unencrypted, so a person on the path can read or change it. Fails when a JS/TS file has a quoted
// string that is an http://, ftp://, telnet://, amqp:// or smtp:// URL, or a workflow file has an http:// URL on a line that is not a comment.
// Not counted, as in SonarCloud: loopback (localhost, *.localhost, 127.x, [::1]), 0.0.0.0, a host that is a template
// or variable filled in at run time (`${host}`, `$HOST`; a literal `{name}` placeholder still counts), the example.* domains, and XML namespace and schema addresses (w3.org, xml.org,
// xmlsoft.org, sitemaps.org, schemas.*). Test files, built output, comment lines and NOSONAR lines are skipped.
export const name = "cleartext-url";

const SKIP_DIR = /(^|\/)(node_modules|vendor|dist|build|tests?|Tests|__tests__|__mocks__|fixtures|e2e)\//;
const TEST_FILE = /(\.(test|spec)\.[cm]?[jt]sx?|\.d\.ts)$/;
const isCode = (f) => /\.[cm]?[jt]sx?$/.test(f) && !TEST_FILE.test(f) && !SKIP_DIR.test(f) && !/\.min\.[cm]?js$/.test(f);
const isWorkflow = (f) => /(^|\/)\.github\/(workflows|actions)\/.*\.ya?ml$/.test(f) && !/(^|\/)node_modules\//.test(f);

// In code, the other clear-text schemes SonarCloud names (ftp, telnet, amqp, smtp) count too; `user:pass@` is skipped.
const URL_IN_STRING = /['"`](http|ftp|telnet|amqp|smtp):\/\/(?:[^'"`\s/?#@]*@)?([^'"`\s/?#:]*)/gi;
const URL_ANY = /\b(http):\/\/([^\s"'`/?#:)\]]*)/gi;
const LOCAL = /^(localhost|127\.[\d.]+|0\.0\.0\.0|\[::1\]|::1|(?:[^.]+\.)+localhost|host\.docker\.internal)$/i;
const HARMLESS = /^(?:(?:www\.)?(?:w3|xml|xmlsoft|sitemaps)\.org|(?:[^.]+\.)?example\.(?:com|org|net)|schemas\.[^.]+\.[^.]+|[^.]*\.?schemas\.[^.]+\.[^.]+)$/i;

// A host filled in at run time (`${host}`, `$HOST`, `<%= h %>`) is not known, so it passes. A literal placeholder such as
// `{name}` is not run-time code: SonarCloud flags `"http://{name}:6333"`, so it is flagged here too.
const fine = (host) => host === "" || host.startsWith("[") || /[$`<%]/.test(host) || LOCAL.test(host) || HARMLESS.test(host);

export function hitsFor(file, text) {
  const code = isCode(file);
  if (!code && !isWorkflow(file)) return [];
  const out = [];
  text.split("\n").forEach((line, i) => {
    if (/^\s*(\/\/|\/\*|\*|#)/.test(line) || /NOSONAR/.test(line)) return;
    const re = code ? new RegExp(URL_IN_STRING.source, "gi") : new RegExp(URL_ANY.source, "gi");
    // a trailing shell comment in a workflow is not a command
    const cut = code ? -1 : line.indexOf(" # ");
    const body = cut < 0 ? line : line.slice(0, cut);
    for (const m of body.matchAll(re)) {
      const [scheme, host] = [m[1].toLowerCase(), m[2]];
      if (fine(host)) continue;
      const safe = { http: "https", ftp: "sftp or ftps", telnet: "ssh", amqp: "amqps", smtp: "smtps" }[scheme];
      out.push({ file, line: i + 1, message: `clear-text URL ${scheme}://${host}, use ${safe}:// (S5332)` });
      break;
    }
  });
  return out;
}

export function run({ files, read }) {
  const findings = [];
  for (const f of files) {
    if (!isCode(f) && !isWorkflow(f)) continue;
    const text = read(f);
    if (text != null) findings.push(...hitsFor(f, text));
  }
  return { pass: findings.length === 0, findings };
}
