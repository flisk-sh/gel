// Trailers for the commits GEL makes in other repositories.
// The flisk-gel App's bot account (flisk-gel[bot]) has no GitHub profile, so its commits never show on a contribution graph.
// Every GEL commit also names the flisk-gel user account (github.com/flisk-gel) as co-author: GitHub counts a co-authored
// commit on the co-author's graph when the email belongs to that account, and a squash merge keeps the commit body.
export const PROFILE = { login: "flisk-gel", id: 371556647 };
export const CO_AUTHOR = `Co-authored-by: ${PROFILE.login} <${PROFILE.id}+${PROFILE.login}@users.noreply.github.com>`;

// me: the account the token belongs to (GET /user, or GET /users/<GEL_BOT_LOGIN> for an App token).
export function signoffFor(me) {
  if (!me) return "";
  const lines = [`Signed-off-by: ${me.name || me.login} <${me.id}+${me.login}@users.noreply.github.com>`];
  if (me.login !== PROFILE.login) lines.push(CO_AUTHOR);
  return lines.join("\n");
}
