// The product stages: how far a product is in its lifecycle, in the words product managers use (docs/adr/0114). Site watch publishes them in site-health.json,
// Flisk Analytics works out the stage of each product and draws the chart from it, and the check `chase-next` names what GEL can see is missing. So the exit
// criteria are written here and nowhere else.

/**
 * From the first. A product is in the last stage whose needs, and those of all stages before it, are met. `needs`: `people` in 30 days, on `days` different
 * days; `week` people in each of `weeks` weeks; somebody who `finished` in each of `weeks` weeks; `returning` percent of the people who come back a week or more
 * after their first visit (docs/adr/0115); and that it `holds` up.
 */
export const STAGES = [
  { key: "discovery", name: "Discovery", means: "We look for the people who need it. Almost nobody has tried it yet.", needs: {} },
  { key: "validation", name: "Validation", means: "A few people try it. We learn if it helps them.", needs: { people: 5 } },
  { key: "introduction", name: "Introduction", means: "It works, and some people use it.", needs: { people: 10, days: 8, holds: true } },
  { key: "traction", name: "Traction", means: "People use it every week. It still has to show that they finish what they came for.", needs: { week: 25, weeks: 4, holds: true } },
  { key: "fit", name: "Product-market fit", means: "People use it every week, finish what they came for, and come back.", needs: { finished: true, weeks: 4, returning: 20, holds: true } },
];

export const UNFINISHED = 'it does not say when somebody is finished ("finished" in docs/gel.json)';
/** Asked only of a product that says what finished is: the next step comes after that (docs/adr/0124). */
export const NO_NEXT = 'it offers no next step to somebody who finished ("next" in docs/gel.json)';
/** Pure: what stands between a live site and its next stage, as far as GEL can see. `s` is its line in site-health.json. Visitors are private, so they are not in here. */
export const chase = (s) => [...(s.holds === null ? ["nothing says yet if it holds up"] : s.why ?? []), ...(s.finished ? (s.next ? [] : [NO_NEXT]) : [UNFINISHED]), ...(s.lacks ?? []).map((l) => `its front page lacks ${l}`)];

/** A line of the cloud fixer's list. Nothing is broken, so it takes its turn after what is (inTurn in lib/red-defaults.mjs). */
export const CLIMB = "for its next stage, ";
/** Pure: the problem of a site whose visitors are counted and that does not say what finished is, or nothing. */
export const climb = (host, s) => (s.finished ? [] : [{ host, text: `${CLIMB}${UNFINISHED}. Name what a visitor came for as docs/adr/0110 of flisk-sh/gel says: a button or link that is there already, or a page where the thing itself happens. Only when there is none, give the button a data-flisk-event name. A test checks that the name is on the page` }]);

const OLD = 2 * 86_400_000; // Site watch writes every 6 hours
/** Pure: the live sites of one repository in site-health.json, for the check `chase-next`: [{ site, chase }]. An old or broken file says nothing. */
export function sitesOf(file, repo, now = Date.now()) {
  if (!(now - Date.parse(file?.at) <= OLD) || typeof file.sites !== "object" || !file.sites) return [];
  return Object.entries(file.sites).filter(([, s]) => s?.repo === repo && Array.isArray(s.chase)).map(([site, s]) => ({ site, chase: s.chase.map(String) }));
}
