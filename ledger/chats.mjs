// What a pull request tells about the Claude chat behind it (docs/adr/0054, 0057). Read twice: when the ledger is told what is open, and by
// the hands just before they write a comment.
import { createHash } from "node:crypto";

/** The line "Waits for: ..." of a description, bold or in a list too. Not one in an example or in a hidden comment. */
export function waitsFor(text) {
  let end = null; // what closes the example or the comment that this line is in
  for (const l of text.split(/\r?\n/)) {
    const comment = l.lastIndexOf("<!--");
    if (end || comment >= 0 || l.startsWith("```")) {
      if (end) end = l.includes(end) ? null : end;
      else if (comment < 0) end = "```";
      else if (!l.includes("-->", comment)) end = "-->";
      continue;
    }
    const said = l.match(/^(?:- )?[*_]{0,2}Waits for:[*_]{0,2} (.{1,200})$/i)?.[1].replace(/[*_`]/g, "").trim();
    if (!said) continue;
    const [, what, until] = said.match(/^(.*?)(?:, until (\d{4}-\d\d-\d\dT\d\d:\d\dZ))?$/);
    if (what) return { what: what.slice(0, 120), until: Date.parse(until) || undefined };
  }
  return {};
}

/**
 * What a pull request tells about the Claude chat behind it. The link to the chat in its text is only kept as a short hash, to see which
 * pull requests belong together. sign: the last push that no bot made, or the last comment by its author. waits: a line "Waits for: ..., until <time>" in the text.
 */
export async function chatOf({ repo, number }, github) {
  const pr = await github("GET", `repos/${repo}/pulls/${number}`), text = pr.body ?? "";
  const link = text.match(/\bthread=(cmsg_\w+)/)?.[1] ?? text.match(/\bclaude\.ai\/code\/(session_\w+)/)?.[1];
  const bot = (x) => x?.type === "Bot" || /\[bot\]$|^flisk-gel$/.test(x?.login ?? "");
  // Whoever can push a branch here is trusted with what the text says. A stranger's pull request comes from a fork, and a bot such as
  // Dependabot copies the text of others.
  if (pr.head.repo?.full_name !== pr.base.repo.full_name || (bot(pr.user) && !/^flisk-gel(\[bot\])?$/.test(pr.user.login))) return {};
  const { what, until } = waitsFor(text), waits = what ? { waits: { what, ...(until ? { until } : {}) } } : {};
  if (!link) return waits;
  // a chat often commits under a name that belongs to no account, so only a push by a bot (GEL, Dependabot) is known not to be its own
  const [head, comments] = await Promise.all([github("GET", `repos/${repo}/commits/${pr.head.sha}`), github("GET", `repos/${repo}/issues/${number}/comments?per_page=100&since=${new Date(Date.parse(pr.updated_at) - 86_400_000).toISOString()}`)]);
  const signs = [pr.created_at, ...(!bot(head.author) ? [head.commit.committer.date] : []), ...comments.filter((c) => c.user?.login === pr.user.login).map((c) => c.created_at)].map((t) => Date.parse(t));
  return { chat: createHash("sha256").update(link).digest("hex").slice(0, 12), sign: Math.max(...signs), ...waits };
}
