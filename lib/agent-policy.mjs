// The policy for the agents that work for the owner (docs/adr/0079): templates/shared/agent-policy/agent-policy.jsonc, checked against
// docs/agent-policy.schema.json and against what a schema can't say. tests/agent-policy.test.mjs runs it in CI.
import { existsSync, readFileSync } from "node:fs";

export const POLICY = "templates/shared/agent-policy/agent-policy.jsonc";
const at = (path) => new URL(`../${path}`, import.meta.url);

/** What the owner keeps. A policy that drops one of these is refused, whatever its version. */
export const KEPT = ["money", "terms", "sign-ins", "security", "access", "secrets", "privacy", "deletes", "npm-releases", "switching-on-features"];
/** Repositories are public, and so is this file: no ids of chats, no addresses, no links but the one to the decision. */
const PRIVATE = /\b(?:chan|cmsg|session|user|trig)_\w+|[\w.+-]+@[\w-]+\.\w+|claude\.ai\//;

const typeOf = (v) => (Array.isArray(v) ? "array" : v === null ? "null" : Number.isInteger(v) ? "integer" : typeof v);
const CHECKS = {
  type: (v, want) => typeOf(v) === want || (want === "number" && typeOf(v) === "integer") || `is not of type ${want}`,
  enum: (v, all) => all.includes(v) || `is not one of ${all.join(", ")}`,
  pattern: (v, p) => typeof v !== "string" || new RegExp(p, "u").test(v) || `does not match ${p}`,
  minLength: (v, n) => typeof v !== "string" || v.length >= n || `is shorter than ${n}`,
  maxLength: (v, n) => typeof v !== "string" || v.length <= n || `is longer than ${n}`,
  minimum: (v, n) => typeof v !== "number" || v >= n || `is under ${n}`,
  minItems: (v, n) => !Array.isArray(v) || v.length >= n || `has fewer than ${n} items`,
  uniqueItems: (v, on) => !on || !Array.isArray(v) || new Set(v.map((x) => JSON.stringify(x))).size === v.length || "has the same item twice",
};
const ELSEWHERE = new Set(["$schema", "$defs", "$ref", "title", "properties", "required", "additionalProperties", "items"]);

/** What is wrong with a value, by the part of JSON Schema this repository uses. A keyword it does not know throws, so no check is skipped unseen. */
export function violations(value, schema, root = schema, where = "policy") {
  const unknown = Object.keys(schema).find((k) => !(k in CHECKS) && !ELSEWHERE.has(k));
  if (unknown) throw new Error(`the schema uses "${unknown}", which lib/agent-policy.mjs does not check`);
  if (schema.$ref) {
    const target = root.$defs?.[schema.$ref.replace("#/$defs/", "")];
    if (!target) throw new Error(`the schema has no ${schema.$ref}`);
    return violations(value, target, root, where);
  }
  const out = Object.entries(schema).filter(([k]) => k in CHECKS).map(([k, want]) => CHECKS[k](value, want)).filter((r) => r !== true).map((r) => `${where} ${r}`);
  if (typeOf(value) === "array" && schema.items) value.forEach((v, i) => out.push(...violations(v, schema.items, root, `${where}[${i}]`)));
  if (typeOf(value) === "object") {
    const known = schema.properties ?? {};
    for (const k of schema.required ?? []) if (!Object.hasOwn(value, k)) out.push(`${where} has no ${k}`);
    for (const [k, v] of Object.entries(value)) {
      if (Object.hasOwn(known, k)) out.push(...violations(v, known[k], root, `${where}.${k}`));
      else if (schema.additionalProperties === false) out.push(`${where} has an unknown ${k}`);
    }
  }
  return out;
}

const twice = (list) => list.filter((x, i) => list.indexOf(x) !== i);

/** Everything that is wrong with the text of a policy. */
export function problems(text, { schema = JSON.parse(readFileSync(at("docs/agent-policy.schema.json"), "utf8")), exists = (p) => existsSync(at(p)) } = {}) {
  let policy;
  try { policy = JSON.parse(text); } catch (e) { return [`policy is not JSON: ${e.message}`]; }
  const out = violations(policy, schema);
  if (out.length) return out;
  out.push(...twice(policy.rules.map((r) => r.id)).map((id) => `two rules are called ${id}`), ...twice(policy.models.map((m) => m.job)).map((job) => `two models for ${job}`));
  out.push(...KEPT.filter((k) => !policy.changes.always_ask.includes(k)).map((k) => `always_ask lost ${k}, which only the owner decides`));
  if (policy.messages.some((m) => m.from === "project" && m.to.includes("project"))) out.push("projects may message each other, and there is one coordinator");
  for (const { id, control } of policy.rules) {
    if (control.by === "none" ? control.where : !control.where) out.push(`${id}: where belongs to a control, and only to one that exists`);
    else if (control.where && !exists(control.where)) out.push(`${id}: ${control.where} does not exist`);
  }
  if (!exists(policy.decision.split("/blob/main/")[1])) out.push("the decision it names does not exist");
  const secret = text.match(PRIVATE);
  if (secret) out.push(`"${secret[0]}" is private, and this file is public`);
  return out;
}
