// GEL commits are authored by flisk-gel[bot], which has no profile: the co-author line puts them on github.com/flisk-gel.
import { test } from "node:test";
import assert from "node:assert/strict";
import { signoffFor, CO_AUTHOR } from "../lib/credit.mjs";

const bot = { login: "flisk-gel[bot]", id: 370892715, name: null };

test("an App commit signs off as the bot and names flisk-gel as co-author", () => {
  assert.equal(signoffFor(bot), "Signed-off-by: flisk-gel[bot] <370892715+flisk-gel[bot]@users.noreply.github.com>\n" + CO_AUTHOR);
  assert.equal(CO_AUTHOR, "Co-authored-by: flisk-gel <371556647+flisk-gel@users.noreply.github.com>");
});

test("flisk-gel itself is not its own co-author", () => {
  assert.equal(signoffFor({ login: "flisk-gel", id: 371556647, name: "flisk-gel" }), "Signed-off-by: flisk-gel <371556647+flisk-gel@users.noreply.github.com>");
});

test("no account, no trailers (a dry run)", () => {
  assert.equal(signoffFor(null), "");
});
