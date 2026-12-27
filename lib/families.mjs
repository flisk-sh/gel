// The guards of ADR 0082 and what each is about. The checks inside come from the cards, guards/<name>/check.json.
// Order: as people read it, Core first. `icon` is a name in site/guards-data.mjs.
export const FAMILIES = {
  secrets: ["Secrets", "key", "A key that leaked, or is about to."],
  "honest-pr": ["Honest pull requests", "check", "What a pull request says against what the checks say."],
  "workflow-safety": ["Workflow safety", "lock", "The files that run with your token."],
  installs: ["Installs", "pkg", "What you pull in, and what it may run."],
  leftovers: ["Leftovers", "bug", "What should have been taken out before the commit."],
  tests: ["Tests", "flask", "Whether a change was tried, and how risky it is."],
  migrations: ["Migrations", "db", "Changes to a database that already ran."],
  api: ["API", "plug", "How an API looks, and changes that break a client."],
  decisions: ["Decisions", "file", "A sensitive path changed with no record of why."],
  "repo-basics": ["Repo basics", "heart", "The things every repository should have."],
  docker: ["Docker", "pkg", "Images that run too much, or hold a secret."],
  "code-safety": ["Code safety", "shield", "Lines that are easy to attack."],
  "code-traps": ["Code traps", "bug", "Lines that work here and break elsewhere."],
  release: ["Release", "rocket", "A release or deploy that says more than it did."],
  "merge-queue": ["Merge queue", "merge", "Queues that cost too much or never merge."],
  site: ["Site", "globe", "What a page needs to be found, read and trusted."],
  "landing-page": ["Landing page", "cursor", "Can a stranger start in five seconds on a phone."],
  worker: ["Cloudflare Workers", "cloud", "Free plan limits and silent logs."],
  agents: ["Agents", "bot", "What an agent reads before it uses your product."],
  ai: ["AI", "bot", "Where models touch the code."],
  "flisk-delivery": ["Flisk: delivery", "rocket", "Files and workflows every Flisk repository shares."],
  "flisk-site": ["Flisk: site", "globe", "The header, the legal pages and the buttons of a Flisk site."],
  "flisk-product": ["Flisk: product", "target", "How Flisk measures a product."],
};

/** [{ guard, set, title, icon, what, checks: [card] }] in reading order. Throws on a card of a guard that is not here, and on one with no check. */
export function families(cards) {
  const unknown = cards.filter((c) => !Object.hasOwn(FAMILIES, c.guard)).map((c) => `${c.name} (${c.guard})`);
  if (unknown.length) throw new Error(`lib/families.mjs does not know the guard of ${unknown.join(", ")}`);
  return Object.entries(FAMILIES).map(([guard, [title, icon, what]]) => {
    const checks = cards.filter((c) => c.guard === guard);
    if (!checks.length) throw new Error(`lib/families.mjs names ${guard}, and no check is in it`);
    return { guard, set: checks[0].set, title, icon, what, checks };
  });
}
