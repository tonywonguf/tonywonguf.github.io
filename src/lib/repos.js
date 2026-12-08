// "More work": public repositories with a topic, minus the excluded and the lead items.

export function isPublic(repo) {
  return repo?.private === false && repo?.visibility === "public";
}

/**
 * @param repos GitHub API repository objects
 * @param o { topic, exclude: names, lead: names already shown as cards }
 * Returns { list, refused } where list is sorted by last push, newest first.
 */
export function moreWork(repos, o) {
  const exclude = new Set([...(o.exclude ?? []), ...(o.lead ?? [])].map((s) => s.toLowerCase()));
  const list = [];
  const refused = [];
  for (const r of repos) {
    if (!isPublic(r)) {
      refused.push(r?.name);
      continue;
    }
    if (r.fork || r.archived) continue;
    if (exclude.has(String(r.name).toLowerCase())) continue;
    if (!(r.topics ?? []).includes(o.topic)) continue;
    list.push({
      name: r.name,
      url: r.html_url,
      description: r.description ?? "",
      language: r.language ?? null,
      pushed: r.pushed_at,
    });
  }
  list.sort((a, b) => String(b.pushed).localeCompare(String(a.pushed)));
  return { list, refused };
}
