// Every producer scripts/fleet.mjs runs, in the order it plans them: a later one sees the files an earlier one planned.
// Add a producer here and its title to GEL_ONLY_TITLES in lib/merge-green.mjs when it is gelOnly (tests/fleet-merge.test.mjs).
import pin from "./pin.mjs";
import ciTrim from "./ci-trim.mjs";

export const PRODUCERS = [pin, ciTrim];
