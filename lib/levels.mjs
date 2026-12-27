// A guard is a family of checks on one subject (ADR 0082, part 3). Its name in docs/gel.json or a CI input stands for all of its checks, and a
// check's own name, written next to it, wins. A check that reports by itself (ADR 0086) is never turned to "block" by its family: it has to be named.
import { CARDS, GUARD_NAMES, reportsByItself } from "./guards.mjs";

/** { guard: [check] } */
export const FAMILY_CHECKS = {};
for (const n of GUARD_NAMES) (FAMILY_CHECKS[CARDS[n].guard] ??= []).push(n);
export const isFamily = (name) => Object.hasOwn(FAMILY_CHECKS, name);
export const isName = (name) => isFamily(name) || GUARD_NAMES.includes(name);

/** { check: level } from a map that may name families. A name GEL does not know is kept, for the caller to judge. */
export function expandLevels(map) {
  const families = {}, checks = {};
  for (const [name, level] of Object.entries(map ?? {})) {
    if (!isFamily(name)) checks[name] = level;
    else for (const c of FAMILY_CHECKS[name]) if (!(level === "block" && reportsByItself(c))) families[c] = level;
  }
  return { ...families, ...checks };
}

/** The checks a list such as "enforce" names. A family stands for its checks, without those that report by themselves. */
export const expandNames = (list) => (Array.isArray(list) ? list : []).flatMap((n) => (isFamily(n) ? FAMILY_CHECKS[n].filter((c) => !reportsByItself(c)) : [n]));

/** Every check a repository names, by its own name or by its family: a check of a house that is named runs outside the house too. */
export const namedChecks = (names) => new Set(names.flatMap((n) => (isFamily(n) ? FAMILY_CHECKS[n] : [n])));
