// The ladder every product climbs, one rung at a time (docs/adr/0114). Site watch publishes it in site-health.json, Flisk Analytics works out the rung and
// draws the chart from it, and the check `chase-next` names what GEL can see is missing. So the lines are written here and nowhere else.

/**
 * From the lowest. A product stands on the highest rung whose needs, and those of all rungs under it, are met. `needs`: `people` in 30 days, on `days` different
 * days; `week` people in each of `weeks` weeks; somebody who `finished` in each of `weeks` weeks; and that it `holds` up.
 */
export const LADDER = [
  { key: "hypothesis", name: "Hypothesis", means: "We think people need it. Almost nobody has tried it yet.", needs: {} },
  { key: "experiment", name: "Experiment", means: "A few people try it. We learn if it helps them.", needs: { people: 5 } },
  { key: "silver", name: "Silver", means: "It works, and some people use it.", needs: { people: 10, days: 8, holds: true } },
  { key: "candidate", name: "Gold candidate", means: "People use it every week. It still has to show that they finish what they came for.", needs: { week: 25, weeks: 4, holds: true } },
  { key: "gold", name: "Gold", means: "People use it every week, finish what they came for, and it holds up.", needs: { finished: true, weeks: 4, holds: true } },
];

export const UNFINISHED = 'it does not say when somebody is finished ("finished" in docs/gel.json)';
/** Pure: what stands between a live site and its next rung, as far as GEL can see. `s` is its line in site-health.json. Visitors are private, so they are not in here. */
export const chase = (s) => [...(s.holds === null ? ["nothing says yet if it holds up"] : s.why ?? []), ...(s.finished ? [] : [UNFINISHED]), ...(s.lacks ?? []).map((l) => `its front page lacks ${l}`)];

/** A line of the cloud fixer's list. Nothing is broken, so it takes its turn after what is (inTurn in lib/red-defaults.mjs). */
export const CLIMB = "for its next level, ";
/** Pure: the problem of a site whose visitors are counted and that does not say what finished is, or nothing. */
export const climb = (host, s) => (s.finished ? [] : [{ host, text: `${CLIMB}${UNFINISHED}. Name what a visitor came for as docs/adr/0110 of flisk-sh/gel says: a button or link that is there already, or a page where the thing itself happens. Only when there is none, give the button a data-flisk-event name. A test checks that the name is on the page` }]);

const OLD = 2 * 86_400_000; // Site watch writes every 6 hours
/** Pure: the live sites of one repository in site-health.json, for the check `chase-next`: [{ site, chase }]. An old or broken file says nothing. */
export function sitesOf(file, repo, now = Date.now()) {
  if (!(now - Date.parse(file?.at) <= OLD) || typeof file.sites !== "object" || !file.sites) return [];
  return Object.entries(file.sites).filter(([, s]) => s?.repo === repo && Array.isArray(s.chase)).map(([site, s]) => ({ site, chase: s.chase.map(String) }));
}
