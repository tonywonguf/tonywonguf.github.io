// Write public/guest/ for the page: latest.json (the newest 200 marks and the total) and
// all/NNN.json (1,000 ids for each file). See docs/guest-book.md, "The page".
// The marks come from the store. If it does not answer, they come from the live site. If the
// live site does not answer, the files are empty. A problem here never stops the build.
import { mkdirSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { fileURLToPath } from "node:url";
import { PER_FILE, VERSION, fileName, fileOf, readMark } from "../src/lib/mark.js";

const NEWEST = 200;
const PAGE = 500;
const PATIENCE = 10_000;
const LAST_ID = 1000 * PER_FILE; // a file name has three digits

async function getMarks(base, path) {
  const response = await fetch(new URL(path, base.replace(/\/*$/, "/")), { signal: AbortSignal.timeout(PATIENCE) });
  if (!response.ok) throw new Error(`${path}: status ${response.status}`);
  const body = await response.json();
  if (body?.v !== VERSION || !Array.isArray(body.marks)) throw new Error(`${path}: not a list of marks`);
  return body;
}

/** One wrong row must not take the other marks away, so it only stays out. */
const isRow = (row) =>
  Array.isArray(row) && Number.isInteger(row[0]) && row[0] > 0 && row[0] <= LAST_ID &&
  readMark({ v: VERSION, art: row[1], name: row[2], text: row[3] }) !== null && /^\d{4}-\d\d-\d\d$/.test(row[4]);

async function fromStore(api) {
  const marks = [];
  for (let after = 0; ; ) {
    const page = (await getMarks(api, `v1/marks?after=${after}&limit=${PAGE}`)).marks;
    // The files are public, so a field that the store adds later does not go into them by itself.
    if (!page.length) return { marks: marks.filter(isRow).map((row) => row.slice(0, 5)) };
    const last = page.at(-1)[0];
    if (!(last > after)) throw new Error("the store gives the same page again");
    marks.push(...page);
    after = last;
  }
}

async function fromSite(site, warn) {
  const latest = await getMarks(site, "guest/latest.json");
  const marks = new Map();
  const keep = (rows) => rows.filter(isRow).forEach((row) => marks.set(row[0], row));
  keep(latest.marks);
  const files = fileOf(Math.max(1, ...marks.keys())) + 1;
  for (let index = 0; index < files; index++) {
    try {
      keep((await getMarks(site, `guest/all/${fileName(index)}`)).marks);
    } catch (error) {
      warn(`guest book: a file of the live site is missing: ${error.message}`);
    }
  }
  return { marks: [...marks.values()], total: latest.total };
}

function write(out, { marks, total = 0 }) {
  marks.sort((a, b) => a[0] - b[0]);
  const all = Math.max(total, marks.length);
  const put = (path, rows) => writeFileSync(join(out, path), JSON.stringify({ v: VERSION, total: all, marks: rows }));
  rmSync(out, { recursive: true, force: true });
  mkdirSync(join(out, "all"), { recursive: true });
  put("latest.json", marks.slice(-NEWEST).reverse());
  const files = Array.from({ length: fileOf(marks.at(-1)?.[0] ?? 1) + 1 }, () => []);
  for (const row of marks) files[fileOf(row[0])].push(row);
  files.forEach((rows, index) => put(join("all", fileName(index)), rows));
}

/** Gives the source of the marks: "store", "site" or "empty". */
export async function guestData({ api, site, out, offline = false, warn = console.warn }) {
  let source = "empty";
  let found = { marks: [] };
  if (api && !offline) {
    try {
      found = await fromStore(api);
      source = "store";
    } catch (error) {
      warn(`guest book: the store does not answer: ${error.message}`);
      try {
        found = await fromSite(site, warn);
        source = "site";
      } catch (second) {
        warn(`guest book: the live site has no marks: ${second.message}`);
      }
    }
  }
  write(out, found);
  return { source, count: found.marks.length };
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  try {
    const { guestStore, siteUrl } = JSON.parse(readFileSync(new URL("../src/content/site.json", import.meta.url), "utf8"));
    const out = fileURLToPath(new URL("../public/guest", import.meta.url));
    const { source, count } = await guestData({ api: guestStore, site: siteUrl, out, offline: Boolean(process.env.SITE_OFFLINE) });
    console.info(`guest book: ${count} marks (${source})`);
  } catch (error) {
    console.warn(`guest book: no files: ${error.message}`);
  }
}
