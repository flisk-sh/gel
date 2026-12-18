// Every fixer GEL has, in one place: `gel fix`, scripts/fix-pr.mjs and scripts/autofix.mjs read this list instead of keeping
// their own copies. A fixer may change only the files `allowed` accepts; `gel fix` refuses a result that touches anything else.
//   autoMerge: the nightly loop turns on auto-merge for its PRs (false: a person merges, because the change is policy)
//   inPr:      scripts/fix-pr.mjs runs it on a failing pull request (false: it needs the network or a model, so it runs only
//              in the nightly loop, where a clone and the loop's own secrets are available)
const base = (f) => f.slice(f.lastIndexOf("/") + 1);

export const FIXERS = {
  "pinned-actions": {
    allowed: (f) => /^\.github\/(workflows|actions)\/.+\.ya?ml$/.test(f) || /(^|\/)action\.ya?ml$/.test(f),
    autoMerge: true,
    inPr: true,
  },
  "sonar-patterns": {
    // a script without an extension (a bash file named `install`) is fine too
    allowed: (f) => f === "docs/gel.json" || /\.(sh|bash|[cm]?js|ts)$/.test(f) || !/\.[^/]*$/.test(base(f)),
    autoMerge: true,
    inPr: true,
  },
  "crawl-trap": {
    // it decides what crawlers may read: a person merges it
    allowed: (f) => /(^|\/)robots\.txt$/.test(f) || /\.(m?[jt]s|[jt]sx)$/.test(f),
    autoMerge: false,
    inPr: true,
  },
  "mcp-server": {
    // the probe result, and the server's own source: the shared MCP core and the tool definitions
    allowed: (f) => f === "bench/mcp-probe.json" || (/\.(m?[jt]s)$/.test(f) && !/(^|\/)(tests?|__tests__)\//.test(f)),
    autoMerge: true,
    inPr: false,
  },
};

export const FIXER_NAMES = Object.keys(FIXERS);
export const PR_FIXERS = FIXER_NAMES.filter((n) => FIXERS[n].inPr);
export const isFixer = (n) => Object.hasOwn(FIXERS, n);
/** The files of a fixer's result it was not allowed to change. */
export const outsideOf = (n, files) => files.filter((f) => !FIXERS[n].allowed(f));
