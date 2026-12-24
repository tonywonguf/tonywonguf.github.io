// The full flow over HTTP, as the page and the person who deploys do it: the real local server,
// the real proof of work and scripts/guest-try.mjs.
import { afterEach, describe, expect, it } from "vitest";
import { spawn } from "node:child_process";
import { mkdtempSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { createInterface } from "node:readline";
import { solve } from "../../src/lib/pow.js";

const Origin = "http://127.0.0.1:4321";
const started = [];
afterEach(() => started.splice(0).forEach((child) => child.kill()));

/** Starts dev.mjs on a free port and gives its address. */
async function serve(...args) {
  const child = spawn(process.execPath, ["server/guest/dev.mjs", "--port", "0", ...args], { stdio: ["ignore", "pipe", "ignore"] });
  started.push(child);
  for await (const line of createInterface({ input: child.stdout })) {
    const [api] = /http:\/\/127\.0\.0\.1:\d+/.exec(line) ?? [];
    if (api) return api;
  }
  throw new Error("the server did not start");
}
const get = async (url, headers = { Origin }) => (await fetch(url, { headers })).json();

async function script(name, ...args) {
  const child = spawn(process.execPath, [`scripts/${name}`, ...args], { stdio: ["ignore", "pipe", "pipe"] });
  let out = "";
  for (const stream of [child.stdout, child.stderr]) stream.on("data", (part) => (out += part));
  const code = await new Promise((done) => child.on("close", done));
  return [code, out.trim()];
}
const tryIt = (...args) => script("guest-try.mjs", ...args);

describe("the local server", () => {
  it("does the full flow: ticket, proof of work, mark, list", async () => {
    const api = await serve("--seed", "30");
    expect((await get(`${api}/v1/marks`)).total).toBe(30);
    const early = await get(`${api}/v1/ticket`);
    const art = "VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV";
    const send = async (ticket, nonce) => {
      const response = await fetch(`${api}/v1/marks`, { method: "POST", headers: { Origin, "Content-Type": "application/json" }, body: JSON.stringify({ v: 1, art, name: "a", ticket, nonce }) });
      return [response.status, response.headers.get("access-control-allow-origin"), await response.json()];
    };
    expect(await send(early.ticket, solve(early.ticket, early.bits, 0, 2 ** 24))).toEqual([409, Origin, { error: "BAD_TICKET" }]);

    const [code, out] = await tryIt(api, "--name", "José", "--text", "It's nice; 100% + 1");
    expect([code, out]).toEqual([0, expect.stringMatching(/^201 \{"id":31,.*"state":"shown"\}$/)]);
    const { total, marks } = await get(`${api}/v1/marks?after=30`);
    expect([total, marks[0].slice(2, 4)]).toEqual([31, ["José", "It's nice; 100% + 1"]]);
    expect(await tryIt(api)).toEqual([1, '429 {"error":"SLOW_DOWN"}']);
  }, 20_000);

  it("plays a different answer of the model, and a new network for each request", async () => {
    const api = await serve("--judge", "unsafe", "--loose");
    const results = await Promise.all([tryIt(api, "--text", "hello"), tryIt(api)]);
    expect(results.map(([code, out]) => [code, /"state":"(\w+)"/.exec(out)?.[1]])).toEqual([[0, "held"], [0, "shown"]]);
  }, 20_000);

  it("keeps a held mark in a file, and the owner shows it and hides it again", async () => {
    const file = join(mkdtempSync(join(tmpdir(), "guest-dev-")), "store.db");
    const api = await serve("--file", file, "--seed", "2", "--judge", "unsafe");
    const owner = (...args) => script("guest.mjs", ...args, "--local", file);
    const seen = async () => (await get(`${api}/v1/marks`)).marks.map(([id]) => id);
    expect((await tryIt(api, "--text", "hello"))[1]).toContain('"state":"held"');
    expect((await owner("held"))[1]).toMatch(/#3 .* held \(unsafe\) .*"hello"/);
    expect((await owner("show", "3", "--judge", "unsafe"))[0]).toBe(1);
    expect(await seen()).toEqual([1, 2]);
    expect((await owner("show", "3"))[0]).toBe(0);
    expect(await seen()).toEqual([1, 2, 3]);
    expect((await owner("hide", "3"))[0]).toBe(0);
    expect(await seen()).toEqual([1, 2]);

    // The file keeps its marks when the server starts again.
    const again = await serve("--file", file);
    expect((await get(`${again}/v1/marks`)).total).toBe(2);
  }, 20_000);

  it("fails each request when the database is down", async () => {
    const api = await serve("--down");
    for (const path of ["/v1/marks", "/v1/ticket"]) expect(await get(api + path)).toEqual({ error: "BROKEN" });
    expect(await tryIt(api)).toEqual([1, 'ticket: 500 {"error":"BROKEN"}']);
  }, 20_000);

  it("refuses a different site", async () => {
    const api = await serve();
    expect(await get(`${api}/v1/marks`, { Origin: "https://evil.example" })).toEqual({ error: "BAD_ORIGIN" });
    expect(await get(`${api}/v1/marks`, { Origin: "http://localhost:3000" })).toEqual({ v: 1, total: 0, marks: [] });
  }, 20_000);
});
