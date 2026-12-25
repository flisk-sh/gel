// node ledger/chat-plugin/pack.mjs <file.zip> [--trial]
// Makes a new key, packs the plugin with it, and prints the line for ledger/wrangler.toml. The key is in the zip and nowhere else.
// --trial: a chat sends only after somebody made the file .chat-signals-on in its home folder, so a trial covers one chat.
import { execFileSync } from "node:child_process";
import { createHash, randomBytes } from "node:crypto";
import { cpSync, mkdtempSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const here = dirname(fileURLToPath(import.meta.url)), [file, flag] = process.argv.slice(2);
if (!file?.endsWith(".zip") || !relativeOutside(resolve(file))) throw new Error("usage: pack.mjs <file.zip outside the repository> [--trial]");
const dir = mkdtempSync(join(tmpdir(), "chat-signals-")), key = randomBytes(32).toString("hex");
try {
  for (const part of [".claude-plugin", "hooks"]) cpSync(join(here, part), join(dir, part), { recursive: true });
  writeFileSync(join(dir, "config.json"), JSON.stringify({ url: "https://gel.flisk.si/ledger/v1/signals", key, only: flag === "--trial" ? ".chat-signals-on" : null }));
  rmSync(resolve(file), { force: true });
  execFileSync("/usr/bin/zip", ["-qr", resolve(file), "."], { cwd: dir });
} finally { rmSync(dir, { recursive: true, force: true }); }
console.log(`CHAT_KEY_SHA256 = "${createHash("sha256").update(key).digest("hex")}"`);

/** A key must not end up in a commit. */
function relativeOutside(path) { return !path.startsWith(resolve(here, "../..") + "/"); }
