// From the result of the router to the skills that the spider gets.

/** The sure skills first, then the possible ones, three at most. */
export const chosen = ({ sure, possible }) =>
  [...sure.map((h) => ({ ...h, maybe: false })), ...possible.map((h) => ({ ...h, maybe: true }))].slice(0, 3);

export const label = ({ name, maybe }) => (maybe ? `${name} maybe` : name);

/** One sentence for a screen reader. */
export const spoken = (hits) =>
  hits.length ? `Picked ${hits.map((h) => (h.maybe ? `maybe ${h.name}` : h.name)).join(", ")}.` : "Nothing fits, so it picks none.";
