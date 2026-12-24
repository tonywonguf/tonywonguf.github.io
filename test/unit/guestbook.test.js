import { describe, expect, test, vi } from "vitest";
import { createGuestbook } from "../../src/lib/guestbook.js";
import { encodeArt } from "../../src/lib/mark.js";
import { isSolved } from "../../src/lib/pow.js";

const art = encodeArt(Array.from({ length: 96 }, (_, i) => (i < 12 ? 1 + (i % 3) : 0)));
const other = encodeArt(Array.from({ length: 96 }, (_, i) => (i > 80 ? 2 : 0)));
const row = (id, a = art, name = "", text = "") => [id, a, name, text, "2026-12-24"];

function memory(start = {}) {
  const data = new Map(Object.entries(start));
  return { getItem: (k) => data.get(k) ?? null, setItem: (k, v) => data.set(k, v), data };
}

/** A store that answers by path. Each entry is a function, a list of answers in turn, or one answer. */
function fakeStore(answers) {
  const calls = [];
  const fetch = async (url, options = {}) => {
    const path = String(url).replace("http://store", "");
    const kind = path.startsWith("/guest/") ? "static" : path.startsWith("/v1/ticket") ? "ticket" : options.method === "POST" ? "post" : "marks";
    const body = options.body && JSON.parse(options.body);
    calls.push({ kind, path, body, options });
    let a = answers[kind];
    if (Array.isArray(a?.[0])) a = a.length > 1 ? a.shift() : a[0];
    if (typeof a === "function") a = a(body, path);
    if (!a) throw new TypeError("network");
    return { status: a[0], json: async () => { if (a[1] === undefined) throw new SyntaxError("no JSON"); return a[1]; } };
  };
  return { fetch, calls, of: (kind) => calls.filter((c) => c.kind === kind) };
}
const TICKET = [200, { ticket: "abc", bits: 4 }];
const empty = [200, { v: 1, total: 0, marks: [] }];
const made = (id = 7, state = "shown") => [201, { id, day: "2026-12-25", state }];

function open(answers, more = {}) {
  let time = 1_000_000;
  const net = fakeStore({ static: [404], marks: empty, ticket: TICKET, post: made(), ...answers });
  const storage = more.storage ?? memory();
  const pauses = [];
  const book = createGuestbook({ store: "http://store", fetch: net.fetch, storage, now: () => time, pause: async (ms = 0) => { pauses.push(ms); time += ms; }, ...more });
  return { book, net, storage, pauses, pass: (ms) => (time += ms) };
}

describe("load", () => {
  test("joins the file of the site with the newer marks of the store, newest first", async () => {
    const { book, net } = open({ static: [200, { v: 1, total: 900, marks: [row(12), row(11)] }], marks: [200, { v: 1, total: 902, marks: [row(13), row(14, other, "Ana", "hi")] }] });
    const got = await book.load();
    expect(got.total).toBe(902);
    expect(got.marks.map((m) => m.id)).toEqual([14, 13, 12, 11]);
    expect(got.marks[0]).toEqual({ id: 14, art: other, name: "Ana", text: "hi", day: "2026-12-24" });
    expect(net.of("marks")[0].path).toBe("/v1/marks?after=12&limit=500");
  });
  test("with no file it asks for the newest marks", async () => {
    const { book, net } = open({ marks: [200, { v: 1, total: 1, marks: [row(3)] }] });
    expect((await book.load()).marks).toHaveLength(1);
    expect(net.of("marks")[0].path).toBe("/v1/marks?newest=200");
  });
  test("each kind of trouble gives an empty book and no error", async () => {
    for (const bad of [null, [500, { error: "BROKEN" }], [200], [200, { v: 2, total: 9, marks: [row(1)] }], [200, { v: 1, marks: "x" }], [200, null]]) {
      const { book } = open({ static: bad, marks: bad });
      expect(await book.load()).toEqual({ total: 0, marks: [] });
    }
  });
  test("a row with a fault is left out", async () => {
    const { book } = open({ marks: [200, { v: 1, total: 5, marks: [row(1), row(2, "short"), row(-3), row("4"), "x", row(5, art, "", "see evil.com")] }] });
    const got = await book.load();
    expect(got.marks.map((m) => m.id)).toEqual([1]);
    expect(got.total).toBe(5);
  });
  test("with no store it reads only the file", async () => {
    const { book, net } = open({ static: [200, { v: 1, total: 1, marks: [row(1)] }] }, { store: "" });
    expect((await book.load()).total).toBe(1);
    expect(net.calls).toHaveLength(1);
  });
});

describe("older", () => {
  test("asks for the file of the site that holds the id, and never the store", async () => {
    const { book, net } = open({ static: (_, path) => [200, { v: 1, total: 2500, marks: path === "/guest/all/001.json" ? [row(1001), row(2000, other)] : [] }] });
    expect((await book.older(1001)).map((m) => m.id)).toEqual([1001, 2000]);
    expect(await book.older(1000)).toEqual([]);
    await book.older(2001);
    expect(net.calls.map((c) => c.path)).toEqual(["/guest/all/001.json", "/guest/all/000.json", "/guest/all/002.json"]);
  });
  test("gives null when the file does not come", async () => {
    for (const bad of [null, [404], [200, { v: 1 }], [200, { v: 2, marks: [] }]]) expect(await open({ static: bad }).book.older(5)).toBeNull();
  });
});

describe("leave", () => {
  test("keeps the mark on the device before the store answers, then takes its number", async () => {
    let atSend;
    const { book, net, storage } = open({ post: () => { atSend = JSON.parse(storage.getItem("guest")); return made(41); } });
    const done = book.leave({ art, name: " Ana ", text: "nice   snake" });
    expect(book.mine()).toMatchObject([{ art, name: "Ana", text: "nice snake", state: "waiting", id: null, day: "1970-01-01" }]);
    expect(await done).toMatchObject({ id: 41, state: "shown", day: "2026-12-25" });
    expect(atSend).toHaveLength(1);
    expect(JSON.parse(storage.getItem("guest"))[0]).toMatchObject({ id: 41, state: "shown" });
    const { body, options } = net.of("post")[0];
    expect(body).toMatchObject({ v: 1, art, name: "Ana", text: "nice snake", ticket: "abc" });
    expect(isSolved("abc", body.nonce, 4)).toBe(true);
    expect(options.headers["Content-Type"]).toBe("application/json");
  });
  test("a held mark stays held, and shows when a person showed it", async () => {
    const { book } = open({ post: made(9, "held"), marks: [200, { v: 1, total: 1, marks: [row(9)] }] });
    expect((await book.leave({ art })).state).toBe("held");
    await book.load();
    expect(book.mine()[0].state).toBe("shown");
  });
  test("a mark with a fault gives null and is not kept", async () => {
    const { book, net } = open({});
    for (const bad of [{ art: "x" }, { art, text: "a@b" }, { art, name: "<b>" }, { art: encodeArt(new Uint8Array(96)) }]) expect(await book.leave(bad)).toBeNull();
    expect(book.mine()).toEqual([]);
    expect(net.calls).toHaveLength(0);
  });
  test("waits until the ticket is 2 seconds old", async () => {
    const { book, pauses } = open({});
    await book.leave({ art });
    expect(pauses.at(-1)).toBe(2200);
    const slow = open({});
    await slow.book.prepare();
    slow.pass(5000);
    slow.pauses.length = 0;
    await slow.book.leave({ art });
    expect(slow.pauses).toEqual([]);
  });
  test("prepare gets one ticket, also when it is called many times", async () => {
    const { book, net } = open({});
    await Promise.all([book.prepare(), book.prepare()]);
    await book.prepare();
    await book.leave({ art });
    expect(net.of("ticket")).toHaveLength(1);
    await book.leave({ art: other });
    expect(net.of("ticket")).toHaveLength(2);
  });
  test("two marks at the same moment do not use one ticket", async () => {
    let n = 0;
    const { book, net } = open({ ticket: () => [200, { ticket: `t${n++}`, bits: 2 }] });
    await Promise.all([book.leave({ art }), book.leave({ art: other })]);
    expect(net.of("post").map((c) => c.body.ticket).sort()).toEqual(["t0", "t1"]);
  });
  test("after a failed ticket the next call asks again", async () => {
    const { book, net } = open({ ticket: [null, TICKET].map((t) => t ?? [500, {}]) });
    await book.prepare();
    await book.prepare();
    expect(net.of("ticket")).toHaveLength(2);
  });
  test("an old ticket is replaced", async () => {
    const { book, net, pass } = open({});
    await book.prepare();
    pass(101 * 60_000);
    await book.leave({ art });
    expect(net.of("ticket")).toHaveLength(2);
  });
  test("a refused ticket: one more try with a new one, then it waits", async () => {
    const good = open({ post: [[409, { error: "BAD_TICKET" }], made(5)] });
    expect(await good.book.leave({ art })).toMatchObject({ id: 5, state: "shown" });
    expect(good.net.of("ticket")).toHaveLength(2);
    const bad = open({ post: [409, { error: "BAD_TICKET" }] });
    expect((await bad.book.leave({ art })).state).toBe("waiting");
    expect(bad.net.of("post")).toHaveLength(2);
  });
  test("400 is not sent again, 429 and 503 wait", async () => {
    const no = open({ post: [400, { error: "BAD_MARK" }] });
    expect((await no.book.leave({ art })).state).toBe("held");
    await no.book.flush();
    expect(no.net.of("post")).toHaveLength(1);
    for (const [status, wait] of [[429, "slow"], [503, "full"], [500, "away"]]) {
      const later = open({ post: [status, { error: "X" }] });
      expect(await later.book.leave({ art })).toMatchObject({ state: "waiting", wait });
      expect(later.net.of("post")).toHaveLength(1);
    }
  });
  test("a bad ticket answer or too much work: the mark waits", async () => {
    for (const ticket of [null, [500, {}], [200, { ticket: 5, bits: 4 }], [200, { ticket: "a", bits: 60 }], [200, null]]) {
      const { book, net } = open({ ticket });
      expect((await book.leave({ art })).state).toBe("waiting");
      expect(net.of("post")).toHaveLength(0);
    }
  });
});

describe("flush and the next visit", () => {
  test("a full book: no new try on the same UTC day, one on the next day", async () => {
    const { book, net, pass } = open({ post: [[503, { error: "CLOSED" }], made(8)] });
    expect(await book.leave({ art })).toMatchObject({ state: "waiting", wait: "full" });
    await book.flush();
    expect(net.of("post")).toHaveLength(1);
    pass(24 * 60 * 60_000);
    await book.flush();
    expect(book.mine()[0]).toMatchObject({ id: 8, state: "shown", wait: null });
  });
  test("a network with too many marks is asked again at the next flush", async () => {
    const { book, net } = open({ post: [[429, { error: "SLOW_DOWN" }], made(8)] });
    expect((await book.leave({ art })).wait).toBe("slow");
    await book.flush();
    expect(net.of("post")).toHaveLength(2);
    expect(book.mine()[0].state).toBe("shown");
  });
  test("a mark that waits is sent at the next visit, one time", async () => {
    const storage = memory();
    const away = open({ ticket: null }, { storage });
    await away.book.leave({ art, text: "hello" });
    const back = open({}, { storage });
    expect(back.book.mine()[0].state).toBe("waiting");
    await Promise.all([back.book.flush(), back.book.flush()]);
    expect(back.net.of("post")).toHaveLength(1);
    expect(back.book.mine()[0]).toMatchObject({ id: 7, state: "shown", text: "hello" });
    await back.book.flush();
    expect(back.net.of("post")).toHaveLength(1);
  });
  test("a lost answer: the mark that is in the list already is not sent again", async () => {
    const storage = memory();
    const first = open({ post: null }, { storage });
    expect((await first.book.leave({ art, name: "Kai" })).state).toBe("waiting");
    const next = open({ marks: [200, { v: 1, total: 2, marks: [row(20, art, "Kai"), row(21, art, "Ana")] }] }, { storage });
    await next.book.load();
    expect(next.book.mine()[0]).toMatchObject({ id: 20, state: "shown" });
    await next.book.flush();
    expect(next.net.of("post")).toHaveLength(0);
  });
  test("a mark that was never sent does not take the mark of somebody else", async () => {
    const storage = memory();
    await open({ ticket: null }, { storage }).book.leave({ art });
    const next = open({ marks: [200, { v: 1, total: 1, marks: [row(20)] }] }, { storage });
    await next.book.load();
    expect(next.book.mine()[0]).toMatchObject({ id: null, state: "waiting" });
  });
  test("two equal marks of this device take two different numbers", async () => {
    const storage = memory();
    const first = open({ post: null }, { storage });
    await first.book.leave({ art });
    await first.book.leave({ art });
    const next = open({ marks: [200, { v: 1, total: 2, marks: [row(20), row(21)] }] }, { storage });
    await next.book.load();
    expect(next.book.mine().map((m) => m.id).sort()).toEqual([20, 21]);
  });
});

describe("the memory of the device", () => {
  test("bad data and a closed storage give an empty list, and marks stay for this visit", async () => {
    for (const text of ["{", "5", '[{"key":"a","art":"x"}]', '[{"art":"' + art + '"}]', "[null]"]) expect(open({}, { storage: memory({ guest: text }) }).book.mine()).toEqual([]);
    const closed = { getItem: () => { throw new Error("no"); }, setItem: vi.fn(() => { throw new Error("no"); }) };
    const { book } = open({}, { storage: closed });
    expect((await book.leave({ art })).state).toBe("shown");
    expect(book.mine()).toHaveLength(1);
    expect(closed.setItem).toHaveBeenCalled();
  });
  test("mine gives copies", async () => {
    const { book } = open({});
    await book.leave({ art });
    book.mine()[0].state = "x";
    expect(book.mine()[0].state).toBe("shown");
  });
  test("without a store the mark waits on the device", async () => {
    const { book, net } = open({}, { store: "" });
    expect((await book.leave({ art })).state).toBe("waiting");
    expect(net.calls).toHaveLength(0);
  });
});
