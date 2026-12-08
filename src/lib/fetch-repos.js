// Build-time: public repositories of the user, for "More work".
// Online: GitHub API (GITHUB_TOKEN if set), and the slim result is cached in data/repos.json.
// Offline (SITE_OFFLINE=1) or on an API error: the cached file.
import { readFile, writeFile, mkdir } from "node:fs/promises";
import { join } from "node:path";

// Paths from the project root (the build runs there); import.meta.url moves when bundled.
const dataDir = join(process.cwd(), "data");
const cache = join(dataDir, "repos.json");
const KEEP = ["name", "private", "visibility", "fork", "archived", "html_url", "description", "language", "pushed_at", "topics"];

export async function fetchRepos(user) {
  if (!process.env.SITE_OFFLINE) {
    try {
      const headers = { Accept: "application/vnd.github+json", "User-Agent": "personal-site-build" };
      if (process.env.GITHUB_TOKEN) headers.Authorization = `Bearer ${process.env.GITHUB_TOKEN}`;
      const res = await fetch(`https://api.github.com/users/${user}/repos?type=owner&per_page=100&sort=pushed`, { headers });
      if (!res.ok) throw new Error(`GitHub API ${res.status}`);
      const slim = (await res.json()).map((r) => Object.fromEntries(KEEP.map((k) => [k, r[k] ?? null])));
      await mkdir(dataDir, { recursive: true });
      await writeFile(cache, JSON.stringify(slim, null, 2) + "\n");
      return slim;
    } catch (e) {
      console.warn(`More work: using the cached repos (${e.message})`);
    }
  }
  try {
    return JSON.parse(await readFile(cache, "utf8"));
  } catch {
    return [];
  }
}
