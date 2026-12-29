// Role variants: one JSON file per variant in src/variants/.

const SLUG = /^[a-z0-9]{6,16}$/;

/**
 * Check one variant against the work ids and resume versions that exist.
 * Returns a list of problems; empty means the variant is valid.
 */
export function checkVariant(v, workIds, resumeIds) {
  const p = [];
  if (!v || typeof v !== "object") return ["not an object"];
  if (typeof v.id !== "string" || !v.id) p.push("id missing");
  if (typeof v.role !== "string" || !v.role) p.push("role missing");
  if (v.id === "main") {
    if (v.slug !== null) p.push("main has no slug");
  } else if (typeof v.slug !== "string" || !SLUG.test(v.slug)) {
    p.push("slug must be 6 to 16 lower-case letters or digits");
  }
  // null: the page offers no resume.
  if (v.resume !== null && !resumeIds.includes(v.resume)) p.push(`unknown resume ${v.resume}`);
  if (!Array.isArray(v.work) || v.work.length < 1) p.push("work list empty");
  else {
    for (const w of v.work) if (!workIds.includes(w)) p.push(`unknown work ${w}`);
    if (new Set(v.work).size !== v.work.length) p.push("work list has a repeat");
  }
  if (typeof v.hero !== "string" || !v.hero.trim()) p.push("hero line missing");
  if (!Array.isArray(v.about) || !v.about.length) p.push("about missing");
  return p;
}

/** Check all variants: each valid, exactly one main, slugs unique. Throws on a problem. */
export function checkVariants(list, workIds, resumeIds) {
  const errs = [];
  const slugs = new Set();
  const ids = new Set();
  let mains = 0;
  for (const v of list) {
    for (const e of checkVariant(v, workIds, resumeIds)) errs.push(`${v?.id ?? "?"}: ${e}`);
    if (v?.id === "main") mains++;
    if (ids.has(v?.id)) errs.push(`${v.id}: id repeated`);
    ids.add(v?.id);
    if (v?.slug) {
      if (slugs.has(v.slug)) errs.push(`${v.id}: slug repeated`);
      slugs.add(v.slug);
    }
  }
  if (mains !== 1) errs.push(`need exactly one main variant, found ${mains}`);
  if (errs.length) throw new Error("variant config: " + errs.join("; "));
  return list;
}

/** The work items of a variant, in its order. */
export function orderWork(v, items) {
  const byId = new Map(items.map((w) => [w.id, w]));
  return v.work.map((id) => byId.get(id)).filter(Boolean);
}

/** The path of a variant page. */
export const variantPath = (v) => (v.id === "main" ? "/" : `/r/${v.slug}/`);
