// scripts/guest-data.mjs with a local server in place of the store and the live site.
import { afterEach, describe, expect, it, vi } from "vitest";
import { execFileSync } from "node:child_process";
import { existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { guestData } from "../../scripts/guest-data.mjs";
import { sweep } from "../../scripts/sweep.mjs";
import { createGuestbook } from "../../src/lib/guestbook.js";

const ART = "VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV";
const mark = (id, name = "Ana", text = "hello") => [id, ART, name, text, "2026-12-24"];
const range = (from, to) => Array.from({ length: to - from + 1 }, (_, i) => mark(from + i));
const page = (marks, total = marks.length) => ({ v: 1, total, marks });

let server;
let asked;
afterEach(() => server?.close());
/** Starts a server. `reply(url)` gives a JSON value, a text, or a status number. */
async function serve(reply) {
  asked = [];
  server = createServer((req, res) => {
    asked.push(req.url);
    const value = reply(new URL(req.url, "http://x"));
    res.statusCode = typeof value === "number" ? value : 200;
    res.end(typeof value === "string" ? value : JSON.stringify(value));
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  return `http://127.0.0.1:${server.address().port}`;
}
/** A store with these marks, 500 or fewer for each page. */
const storeOf = (marks) => (url) => {
  if (url.pathname !== "/v1/marks") return 404;
  const [after, limit] = ["after", "limit"].map((name) => Number(url.searchParams.get(name)));
  return page(marks.filter(([id]) => id > after).slice(0, Math.min(limit, 500)), marks.length);
};
const siteOf = (files) => (url) => files[url.pathname] ?? 404;

async function build(options) {
  const out = join(mkdtempSync(join(tmpdir(), "guest-data-")), "guest");
  const warn = vi.fn();
  const result = await guestData({ site: "http://127.0.0.1:9/", out, warn, ...options });
  const read = (path) => JSON.parse(readFileSync(join(out, path), "utf8"));
  return { result, warn, out, latest: read("latest.json"), files: readdirSync(join(out, "all")).sort(), file: (n) => read(`all/${n}.json`) };
}
const DEAD = "http://127.0.0.1:9";

describe("the marks of the daily build", () => {
  it("come from the store: the newest 200, and 1,000 ids in each file", async () => {
    const marks = [...range(1, 998), mark(1000), mark(1001), ...range(1003, 1300), mark(3000)];
    const api = await serve(storeOf(marks));
    const { result, warn, latest, files, file } = await build({ api });
    expect(result).toEqual({ source: "store", count: marks.length });
    expect(warn).not.toHaveBeenCalled();
    expect(latest).toEqual(page(marks.slice(-200).reverse(), marks.length));
    expect(files).toEqual(["000.json", "001.json", "002.json"]);
    expect(file("000")).toEqual(page(marks.filter(([id]) => id <= 1000), marks.length));
    expect(file("001")).toEqual(page(marks.filter(([id]) => id > 1000 && id <= 2000), marks.length));
    expect(file("002")).toEqual(page([mark(3000)], marks.length));
  });
  it("read a store address with and without a path", async () => {
    const api = await serve((url) => storeOf([mark(1)])(new URL(url.href.replace("/book", ""))));
    for (const address of [api, `${api}/`, `${api}/book`]) expect((await build({ api: address })).latest.total).toBe(1);
  });
  it("leave out a wrong row and keep the others", async () => {
    const wrong = [[2, "x", "Ana", "", "2026-12-24"], mark(3, "a@b"), mark(4, "Ana", "a.com"), [5, ART, "Ana", "", "today"], [6, ART, "Ana", "2026-12-24"], "x"];
    const api = await serve(storeOf([mark(1), ...wrong.slice(0, 5), mark(7), mark(1_000_001)]));
    expect((await build({ api })).latest.marks.map(([id]) => id)).toEqual([7, 1]);
  });
  it("start with the id 1", async () => {
    const api = await serve((url) => page(url.searchParams.get("after") === "0" ? [mark(0), mark(1)] : []));
    expect((await build({ api })).latest.marks.map(([id]) => id)).toEqual([1]);
  });
  it("come from the live site when the store does not answer", async () => {
    const live = { "/guest/latest.json": page(range(1101, 1300).reverse(), 1299), "/guest/all/000.json": page(range(1, 999), 1299), "/guest/all/001.json": page(range(1001, 1300), 1299) };
    const site = await serve(siteOf(live));
    for (const api of [DEAD, `${site}/nothing`, "not an address"]) {
      const { result, warn, latest, files, file } = await build({ api, site: `${site}/` });
      expect(result).toEqual({ source: "site", count: 1299 });
      expect(warn).toHaveBeenCalledTimes(1);
      expect(latest).toEqual(live["/guest/latest.json"]);
      expect([files, file("000"), file("001")]).toEqual([["000.json", "001.json"], live["/guest/all/000.json"], live["/guest/all/001.json"]]);
    }
  });
  it("keep what the live site has when one of its files is missing", async () => {
    const site = await serve(siteOf({ "/guest/latest.json": page(range(1101, 1300).reverse(), 1300), "/guest/all/001.json": page(range(1001, 1300), 1300) }));
    const { result, warn, latest } = await build({ api: DEAD, site });
    expect(result).toEqual({ source: "site", count: 300 });
    expect(warn).toHaveBeenCalledTimes(2);
    expect(latest.total).toBe(1300);
  });
  it.each([
    ["a page that is not JSON", "<h1>Hi</h1>"], ["a different version", { v: 2, total: 0, marks: [] }], ["no list", { v: 1, total: 0 }], ["null", null], ["an error", 500],
    ["the same page again and again", page([mark(1)])], ["rows with no id", page([["x"]])],
  ])("take the live site when the store gives %s", async (_, reply) => {
    const base = await serve((url) => (url.pathname.startsWith("/v1/") ? reply : (siteOf({ "/guest/latest.json": page([mark(9)]), "/guest/all/000.json": page([mark(9)]) }))(url)));
    expect((await build({ api: base, site: base })).result).toEqual({ source: "site", count: 1 });
  });
  it("are empty files when neither answers", async () => {
    const { result, warn, latest, files, file } = await build({ api: DEAD, site: DEAD });
    expect(result).toEqual({ source: "empty", count: 0 });
    expect(warn).toHaveBeenCalledTimes(2);
    expect([latest, files, file("000")]).toEqual([page([]), ["000.json"], page([])]);
  });
  it("make no request with an empty address or offline", async () => {
    const base = await serve(storeOf([mark(1)]));
    for (const options of [{ api: "" }, { api: undefined }, { api: base, offline: true }]) {
      const { result, latest, warn } = await build({ site: base, ...options });
      expect([result.source, latest, warn.mock.calls]).toEqual(["empty", page([]), []]);
    }
    expect(asked).toEqual([]);
  });
  it("replace the files of the last build", async () => {
    const api = await serve(storeOf([mark(1)]));
    const out = join(mkdtempSync(join(tmpdir(), "guest-data-")), "guest");
    mkdirSync(join(out, "all"), { recursive: true });
    writeFileSync(join(out, "all", "009.json"), "old");
    await guestData({ api, out });
    expect(existsSync(join(out, "all", "009.json"))).toBe(false);
  });
  it("have the five fields of a mark and nothing more", async () => {
    const api = await serve(storeOf([[...mark(1), "a new field"]]));
    const { latest, file } = await build({ api });
    expect([latest.marks, file("000").marks]).toEqual([[mark(1)], [mark(1)]]);
  });
  it("have the names that the page asks for", async () => {
    const marks = [mark(1), mark(1000), mark(1001), mark(2000), mark(2001)];
    const api = await serve(storeOf(marks));
    const { out } = await build({ api });
    const get = async (url) => ({ status: 200, json: async () => JSON.parse(readFileSync(join(out, url.replace("/guest/", "")), "utf8")) });
    const book = createGuestbook({ fetch: get, storage: { getItem: () => null, setItem() {} } });
    for (const [id] of marks) expect((await book.older(id)).map((m) => m.id)).toContain(id);
    expect((await book.load()).marks.map((m) => m.id)).toEqual([2001, 2000, 1001, 1000, 1]);
  });
  it("are written by the script itself, which makes no request offline", () => {
    const out = execFileSync(process.execPath, ["scripts/guest-data.mjs"], { encoding: "utf8", env: { ...process.env, SITE_OFFLINE: "1" } });
    expect(out).toBe("guest book: 0 marks (empty)\n");
    expect(JSON.parse(readFileSync("public/guest/latest.json", "utf8"))).toEqual(page([]));
  });
});

describe("the leak sweep", () => {
  it("does not stop the build for a name that looks like a street", () => {
    const dir = mkdtempSync(join(tmpdir(), "guest-sweep-"));
    mkdirSync(join(dir, "guest"));
    for (const file of ["index.html", "sitemap.xml", "robots.txt"]) writeFileSync(join(dir, file), "x");
    writeFileSync(join(dir, "guest", "latest.json"), JSON.stringify(page([mark(1, "12 Oak Lane")])));
    expect(sweep(dir, {})).toEqual([]);
    writeFileSync(join(dir, "other.json"), JSON.stringify(page([mark(1, "12 Oak Lane")])));
    expect(sweep(dir, {})).toEqual(["other.json: street address"]);
  });
});
