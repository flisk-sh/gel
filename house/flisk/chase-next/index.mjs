// No node imports here: this file also runs in a browser. What a product lacks for its next product stage, as far as a public check can see
// (docs/adr/0114). bin/gel-ctx.mjs reads it from the file of Site watch; without that there is nothing to say.
export const name = "chase-next";

export function run({ cfg, ctx }) {
  const findings = [];
  for (const { site, chase } of ctx?.stages ?? []) {
    // this change may be the one that names it
    const left = chase.filter((c) => !["finished", "next"].some((k) => cfg?.[k] && c.includes(`"${k}" in docs/gel.json`)));
    if (left.length) findings.push({ file: "docs/gel.json", line: 0, message: `${site} chases its next stage. Still in the way: ${left.join("; ")}` });
  }
  return { pass: findings.length === 0, findings };
}
