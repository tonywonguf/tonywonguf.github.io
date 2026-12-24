// The store of the guest book with a database in memory and a fake clock. The proof of work is
// one fixed number here, so that a test can send hundreds of marks. pow.test.js and
// guest-dev.test.js use the real one.
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { encodeArt } from "../../src/lib/mark.js";
import { migrations, openD1 } from "../../server/guest/dev.mjs";
import { PROOF, SECOND_PROOF } from "../../server/guest/guard.js";
import { showMark } from "../../server/guest/owner.js";
import { RECORDED } from "../../server/guest/recorded.js";
import worker from "../../server/guest/worker.js";

const NONCE = 7;
vi.mock("../../src/lib/pow.js", async (original) => ({
  ...(await original()),
  isSolved: (ticket, nonce, bits) => ticket.length > 60 && nonce === 7 && bits === 16,
}));
vi.mock("../../server/guest/pictures.json", () => ({ default: [[5, 31, 1, 7, 1, 1]] }));

const SITE = "https://site.example";
const HOUR = 60 * 60 * 1000;
const DAY = 24 * HOUR;
/** A drawing that is different for each number: the number in base 3 with inks 1 to 3. */
const picture = (n) => encodeArt(Uint8Array.from({ length: 96 }, (_, i) => (i < 12 ? (Math.floor(n / 3 ** i) % 3) + 1 : i === 12 ? 1 : 0)));
const drawing = (cells, ink = 2) => encodeArt(Uint8Array.from({ length: 96 }, (_, i) => (cells.includes(i) ? ink : 0)));

let env;
let model;
beforeEach(() => {
  vi.useFakeTimers({ toFake: ["Date"], now: new Date("2026-12-24T12:00:00Z") });
  model = vi.fn(RECORDED.safe);
  env = { DB: openD1(), AI: { run: model }, TICKET_KEY: "k".repeat(40), ORIGINS: `${SITE}, https://preview.example` };
});
afterEach(() => {
  vi.useRealTimers();
  vi.restoreAllMocks();
});

const later = (ms) => vi.setSystemTime(Date.now() + ms);
const send = (path, { method = "GET", origin = SITE, ip = "203.0.113.5", body } = {}) => {
  const headers = new Headers();
  if (origin !== null) headers.set("Origin", origin);
  if (ip !== null) headers.set("CF-Connecting-IP", ip);
  return worker.fetch(new Request(`https://store.example${path}`, { method, headers, body, duplex: "half" }), env);
};
const answer = async (response) => [response.status, await response.json()];
const ticket = async () => (await (await send("/v1/ticket")).json()).ticket;
const rows = async (sql) => (await env.DB.prepare(sql).all()).results.map((row) => ({ ...row }));
const run = (sql) => env.DB.prepare(sql).run();
const list = async (query = "") => (await (await send(`/v1/marks${query}`)).json());

/** Sends a mark 2 seconds after its ticket. */
async function post(fields = {}, options = {}) {
  const pass = fields.ticket ?? (await ticket());
  if (!fields.ticket) later(2000);
  return answer(await send("/v1/marks", { method: "POST", body: JSON.stringify({ v: 1, art: picture(1), nonce: NONCE, ...fields, ticket: pass }), ...options }));
}
let networks = 0;
const other = () => ({ ip: `198.51.${networks >> 8}.${networks++ & 255}` });
const tickets = async (count) => {
  const passes = [];
  for (let i = 0; i < count; i++) passes.push(await ticket());
  later(2000);
  return passes;
};

describe("a mark", () => {
  it("shows at once and comes back in the list", async () => {
    expect(await post({ name: " José ", text: "nice  snake" })).toEqual([201, { id: 1, day: "2026-12-24", state: "shown" }]);
    expect(await list()).toEqual({ v: 1, total: 1, marks: [[1, picture(1), "José", "nice snake", "2026-12-24"]] });
    expect(await rows("SELECT * FROM marks")).toEqual([
      { id: 1, v: 1, art: picture(1), name: "José", text: "nice snake", day: "2026-12-24", state: "shown", why: "", key: expect.stringMatching(/^[0-9a-f]{12}$/), judge: "safe", model: PROOF, second: "no", second_model: SECOND_PROOF },
    ]);
  });
  it("keeps each permitted sign of a text byte for byte", async () => {
    const texts = [`"Robert" 'o' ; DROP TABLE marks %`, `100% + 1 & 'x' "y" ;:!?*()-,.`, `%s %% + ' '' "" ;`, `¿Qué? ¡Sí! ñ ł`];
    for (const [i, text] of texts.entries()) expect((await post({ text, art: picture(i) }, other()))[0]).toBe(201);
    expect((await rows("SELECT text FROM marks ORDER BY id")).map((row) => row.text)).toEqual(texts);
    for (let id = 1; id <= 4; id++) expect(await showMark(env, id)).toBe("shown");
    expect((await list()).marks.map((row) => row[3])).toEqual(texts);
  });
  it("keeps no address and no time with the mark", async () => {
    await post({ name: "Ana" }, { ip: "203.0.113.77" });
    const all = [];
    for (const table of ["marks", "spent", "seen", "salts", "pace", "usage", "totals"]) all.push(await rows(`SELECT * FROM ${table}`));
    expect(JSON.stringify(all)).not.toContain("203.0.113");
    expect(JSON.stringify(all[0])).not.toMatch(/\d\d:\d\d|\b1\d{12}\b/);
  });
});

describe("the format of a request", () => {
  it("refuses a wrong body and does not use the ticket", async () => {
    const [pass] = await tickets(1);
    const good = { v: 1, art: picture(1), name: "a", text: "b", ticket: pass, nonce: NONCE };
    const bad = [
      "", "x", "null", "[]", ...[{ v: 2 }, { art: "x" }, { name: "a.b" }, { text: "a@b" }, { ticket: undefined }, { ticket: 5 }, { nonce: "7" }, { nonce: -1 }, { nonce: 7.5 }].map((part) => JSON.stringify({ ...good, ...part })),
      Buffer.concat([Buffer.from(JSON.stringify(good).slice(0, -1) + ',"x":"'), Buffer.from([0xff]), Buffer.from('"}')]),
      JSON.stringify(good).padEnd(801),
    ];
    for (const body of bad) expect(await answer(await send("/v1/marks", { method: "POST", body })), String(body)).toEqual([400, { error: "BAD_MARK" }]);
    expect(await answer(await send("/v1/marks", { method: "POST" }))).toEqual([400, { error: "BAD_MARK" }]);
    expect((await send("/v1/marks", { method: "POST", body: JSON.stringify(good).padEnd(800) })).status).toBe(201);
  });
  it("stops to read a body that has no end", async () => {
    let read = 0;
    let stopped = false;
    const body = new ReadableStream({
      pull(control) {
        read += 100;
        control.enqueue(new Uint8Array(100).fill(32));
      },
      cancel() {
        stopped = true;
      },
    });
    expect((await send("/v1/marks", { method: "POST", body })).status).toBe(400);
    expect(stopped).toBe(true);
    expect(read).toBeLessThan(1500);
  });
});

describe("tickets", () => {
  it("come with the number of bits and are not kept by a cache", async () => {
    const response = await send("/v1/ticket");
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await response.json()).toEqual({ ticket: expect.stringMatching(/^[0-9a-z]+\.[\w-]{22}\.[\w-]{43}$/), bits: 16 });
  });
  it("work from 2 seconds to 2 hours, one time", async () => {
    const [young, old, used] = [await ticket(), await ticket(), await ticket()];
    later(1999);
    expect(await post({ ticket: young })).toEqual([409, { error: "BAD_TICKET" }]);
    later(1);
    expect((await post({ ticket: young }))[0]).toBe(201);
    expect((await post({ ticket: used }, other()))[0]).toBe(201);
    expect(await post({ ticket: used }, other())).toEqual([409, { error: "BAD_TICKET" }]);
    later(2 * HOUR - 2000 + 1);
    expect(await post({ ticket: old }, other())).toEqual([409, { error: "BAD_TICKET" }]);
  });
  it("need a signature of this store and a solved nonce", async () => {
    const [pass] = await tickets(1);
    env.TICKET_KEY = "j".repeat(40);
    expect((await post({ ticket: pass }))[0]).toBe(409);
    env.TICKET_KEY = "k".repeat(40);
    expect(await post({ ticket: pass, nonce: 8 })).toEqual([409, { error: "BAD_TICKET" }]);
    expect((await post({ ticket: pass }))[0]).toBe(201);
  });
  it("stay used after midnight, and the store forgets them when they are old", async () => {
    vi.setSystemTime(new Date("2026-12-24T23:00:00Z"));
    const pass = await ticket();
    later(HOUR / 2);
    expect((await post({ ticket: pass }))[0]).toBe(201);
    later(HOUR);
    expect((await list()).total).toBe(1);
    expect(await post({ ticket: pass }, other())).toEqual([409, { error: "BAD_TICKET" }]);
    expect(await rows("SELECT * FROM spent")).toEqual([{ ticket: pass.split(".")[1], day: "2026-12-25" }]);
    later(DAY);
    await list();
    expect(await rows("SELECT * FROM spent")).toEqual([]);
  });
  it("work one time when three requests come at the same moment", async () => {
    const [pass] = await tickets(1);
    const results = await Promise.all([other(), other(), other()].map((from) => post({ ticket: pass }, from)));
    expect(results.map(([status]) => status).sort()).toEqual([201, 409, 409]);
  });
});

describe("rate limits", () => {
  it("permits 3 marks in a day for one network, with 10 seconds between them", async () => {
    const passes = await tickets(6);
    expect((await post({ ticket: passes[0] }))[0]).toBe(201);
    later(9999);
    expect(await post({ ticket: passes[1] })).toEqual([429, { error: "SLOW_DOWN" }]);
    later(1);
    expect((await post({ ticket: passes[2] }))[0]).toBe(201);
    later(10_000);
    expect((await post({ ticket: passes[3] }))[0]).toBe(201);
    later(HOUR);
    expect(await post({ ticket: passes[4] })).toEqual([429, { error: "SLOW_DOWN" }]);
    expect((await post({ ticket: passes[5] }, other()))[0]).toBe(201);
  });
  it("uses up the ticket of a refused mark, but not a place of the day", async () => {
    await post();
    const [pass] = await tickets(1);
    expect((await post({ ticket: pass }))[0]).toBe(429);
    expect(await rows("SELECT posts FROM usage")).toEqual([{ posts: 1 }]);
    later(HOUR);
    expect((await post({ ticket: pass }))[0]).toBe(409);
  });
  it("counts a /64 network of IPv6 as one, and requests with no address together", async () => {
    expect((await post({}, { ip: "2001:db8:1:2::1" }))[0]).toBe(201);
    expect((await post({}, { ip: "2001:db8:1:2:ffff::9" }))[0]).toBe(429);
    expect((await post({}, { ip: "2001:db8:1:3::1" }))[0]).toBe(201);
    expect((await post({}, { ip: null }))[0]).toBe(201);
    expect((await post({}, { ip: null }))[0]).toBe(429);
  });
  it("lets one of 6 requests of a network at the same moment through", async () => {
    const results = await Promise.all((await tickets(6)).map((pass) => post({ ticket: pass })));
    expect(results.map(([status]) => status).sort()).toEqual([201, 429, 429, 429, 429, 429]);
    expect(await rows("SELECT n FROM seen")).toEqual([{ n: 1 }]);
  });
  it("starts again on a new day with a new salt, and the old rows are gone", async () => {
    for (let i = 0; i < 3; i++) {
      await post({ art: picture(i) });
      later(10_000);
    }
    expect((await post())[0]).toBe(429);
    const [before] = await rows("SELECT * FROM seen");
    const [salt] = await rows("SELECT * FROM salts");
    expect([before.day, before.n, salt.day]).toEqual(["2026-12-24", 3, "2026-12-24"]);
    expect(salt.salt).toMatch(/^[\w-]{43}$/);

    vi.setSystemTime(new Date("2026-12-25T00:00:00Z"));
    await list();
    expect(await rows("SELECT * FROM seen")).toEqual([]);
    expect(await rows("SELECT * FROM pace")).toEqual([]);
    const salts = await rows("SELECT * FROM salts");
    expect(salts).toHaveLength(1);
    expect(salts[0].day).toBe("2026-12-25");
    expect(salts[0].salt).not.toBe(salt.salt);
    expect((await post({ art: picture(9) }))[0]).toBe(201);
    const [after] = await rows("SELECT * FROM seen");
    expect(after.who).not.toBe(before.who);
    expect(await rows("SELECT COUNT(*) AS n FROM marks")).toEqual([{ n: 4 }]);
  });
  it("keeps one salt for the day", async () => {
    await Promise.all([ticket(), ticket(), list()]);
    const [salt, ...more] = await rows("SELECT * FROM salts");
    expect(more).toEqual([]);
    later(HOUR);
    await list();
    expect(await rows("SELECT * FROM salts")).toEqual([salt]);
  });
  it("deletes a salt that a late request of the day before left", async () => {
    await list();
    await run("INSERT INTO salts VALUES ('2026-12-23', 'old')");
    await list();
    expect((await rows("SELECT day FROM salts")).map((row) => row.day)).toEqual(["2026-12-24"]);
  });
});

describe("the limit of 750 for one day", () => {
  it("lets 2 of 20 requests at the same moment through at 748", async () => {
    const passes = await tickets(20);
    await run("INSERT INTO usage (day, posts) VALUES ('2026-12-24', 748)");
    const results = await Promise.all(passes.map((pass, i) => post({ ticket: pass, art: picture(i), text: "hello" }, other())));
    expect(results.filter(([status]) => status === 201)).toHaveLength(2);
    expect(results.filter(([status, body]) => status === 503 && body.error === "CLOSED")).toHaveLength(18);
    expect(model).toHaveBeenCalledTimes(4);
    expect(await rows("SELECT posts, checks, second_checks FROM usage")).toEqual([{ posts: 750, checks: 2, second_checks: 2 }]);
  });
  it("counts marks without words and held marks, before the call of the model", async () => {
    model.mockImplementation(async (name) => {
      expect(await rows("SELECT posts, checks FROM usage")).toEqual([{ posts: 3, checks: 0 }]);
      return RECORDED.unsafe(name);
    });
    await post({ art: picture(1) }, other());
    await post({ art: picture(2), text: "example dot com" }, other());
    await post({ art: picture(3), text: "hello" }, other());
    expect(model).toHaveBeenCalledTimes(1);
    expect(await rows("SELECT * FROM usage")).toEqual([{ day: "2026-12-24", posts: 3, checks: 1, prompt_tokens: 207, completion_tokens: 3, most: 207, second_checks: 0, second_prompt_tokens: 0, second_completion_tokens: 0 }]);
  });
  it("opens again on the next day", async () => {
    await run("INSERT INTO usage (day, posts) VALUES ('2026-12-24', 750)");
    expect(await post({}, other())).toEqual([503, { error: "CLOSED" }]);
    expect(await rows("SELECT * FROM marks")).toEqual([]);
    later(DAY);
    expect((await post({}, other()))[0]).toBe(201);
    expect(await rows("SELECT day, posts FROM usage ORDER BY day")).toEqual([{ day: "2026-12-24", posts: 750 }, { day: "2026-12-25", posts: 1 }]);
  });
});

describe("the automatic check", () => {
  it("holds a mark when 40 came in the last hour, also over midnight", async () => {
    vi.setSystemTime(new Date("2026-12-24T23:40:00Z"));
    for (let i = 0; i < 40; i++) expect((await post({ art: picture(i) }, other()))[1].state).toBe("shown");
    expect((await post({ art: picture(50) }, other()))[1].state).toBe("held");
    vi.setSystemTime(new Date("2026-12-25T00:40:00Z"));
    expect((await post({ art: picture(51) }, other()))[1].state).toBe("held");
    expect((await rows("SELECT why FROM marks WHERE state = 'held'")).map((row) => row.why)).toEqual(["busy", "busy"]);
    vi.setSystemTime(new Date("2026-12-25T01:00:00Z"));
    expect((await post({ art: picture(52) }, other()))[1].state).toBe("shown");
  });
  it("holds the third copy of a picture, also when it moved or turned, for two dates", async () => {
    const states = [];
    for (const cells of [[0, 1, 2, 12], [40, 41, 42, 54], [30, 42, 54, 55]]) states.push((await post({ art: drawing(cells) }, other()))[1].state);
    expect(states).toEqual(["shown", "shown", "held"]);
    expect((await rows("SELECT why FROM marks WHERE id = 3"))[0].why).toBe("same");
    later(DAY);
    expect((await post({ art: drawing([0, 1, 2, 12]) }, other()))[1].state).toBe("held");
    later(2 * DAY);
    expect((await post({ art: drawing([0, 1, 2, 12]) }, other()))[1].state).toBe("shown");
  });
  it("holds a blocked picture that is mirrored and has a changed cell, and does not ask the model", async () => {
    const mirrored = [7, 8, 9, 10, 11, 23, 33, 34, 35, 47];
    expect((await post({ art: drawing(mirrored, 3), text: "hello" }))[1].state).toBe("held");
    expect(await rows("SELECT why, judge, model FROM marks")).toEqual([{ why: "picture", judge: "", model: "" }]);
    expect(model).not.toHaveBeenCalled();
  });
  it.each([
    ["letters", { text: "Привет" }], ["words", { name: "1d10t" }], ["words", { name: "id", text: "iot page" }], ["patterns", { text: "example dot com" }], ["letters words patterns", { text: "Привет idiot 555-0199" }],
  ])("holds the reason %j and does not ask the model", async (why, fields) => {
    expect((await post(fields))[1]).toEqual({ id: 1, day: "2026-12-24", state: "held" });
    expect((await rows("SELECT why FROM marks"))[0].why).toBe(why);
    expect(await list()).toEqual({ v: 1, total: 0, marks: [] });
    expect(model).not.toHaveBeenCalled();
  });
  it("gives a name and a text to both models in one call each, but not a drawing alone", async () => {
    await post({ art: picture(1) }, other());
    expect(model).not.toHaveBeenCalled();
    expect(await rows("SELECT state, judge, model FROM marks")).toEqual([{ state: "shown", judge: "", model: "" }]);
    await post({ art: picture(2), name: "Ana" }, other());
    await post({ art: picture(3), text: "hello" }, other());
    await post({ art: picture(4), name: "Ana", text: "hello" }, other());
    const read = (id) => model.mock.calls.filter(([name]) => name.includes(id)).map(([, input]) => input.messages.at(-1).content);
    expect(read("guard")).toEqual(["Ana", "hello", "Ana\nhello"]);
    expect(read("gemma")).toEqual(['{"name":"Ana","text":""}', '{"name":"","text":"hello"}', '{"name":"Ana","text":"hello"}']);
  });
  it("asks again for the same words: no answer is kept to release a later mark", async () => {
    await post({ art: picture(2), text: "hello" }, other());
    model.mockImplementation(RECORDED.unsafe);
    expect((await post({ art: picture(3), text: "hello" }, other()))[1].state).toBe("held");
  });
  it.each([["unsafe", "unsafe"], ["empty", "unknown"], ["long", "unknown"], ["error", "unknown"]])("holds the text when the model answers %s", async (name, why) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    env.AI.run = RECORDED[name];
    expect((await post({ text: "hello" }))[1].state).toBe("held");
    expect(await rows("SELECT why, state, judge, model, second, second_model FROM marks")).toEqual([{ why, state: "held", judge: why, model: PROOF, second: "", second_model: "" }]);
  });
  it.each([["strict", "strict", "yes"], ["unsure", "unknown", "unknown"]])("holds the text when the first model says safe and the second answers %s", async (name, why, second) => {
    env.AI.run = RECORDED[name];
    expect((await post({ text: "hello" }))[1].state).toBe("held");
    expect(await rows("SELECT why, state, judge, model, second, second_model FROM marks")).toEqual([{ why, state: "held", judge: "safe", model: PROOF, second, second_model: SECOND_PROOF }]);
    expect((await list()).marks).toEqual([]);
  });
  it("holds the text when the allowance ends between the two models", async () => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    env.AI.run = (name) => (name.includes("guard") ? RECORDED.safe : RECORDED.error)(name);
    await post({ text: "hello" });
    expect(await rows("SELECT why, state, judge, second FROM marks")).toEqual([{ why: "unknown", state: "held", judge: "safe", second: "unknown" }]);
  });
});

describe("the rules in the database", () => {
  const insert = (fields) => {
    const mark = { name: "", text: "", state: "shown", judge: "", model: "", second: "", second_model: "", ...fields };
    return env.DB.prepare("INSERT INTO marks (v, art, name, text, day, state, why, key, judge, model, second, second_model) VALUES (1, 'x', ?, ?, '2026-12-24', ?, '', '', ?, ?, ?, ?)")
      .bind(mark.name, mark.text, mark.state, mark.judge, mark.model, mark.second, mark.second_model).run();
  };
  const first = { judge: "safe", model: "m" };
  const last = { second: "no", second_model: "n" };
  const proof = { ...first, ...last };

  it.each([
    { name: "Ana" }, { text: "hello" }, { name: "Ana", judge: "safe" }, { text: "hello", model: "m" }, { text: "hello", judge: "unsafe", model: "m" }, { text: "hello", judge: "unknown", model: "m" }, { text: "hello", judge: "Safe", model: "m" },
    { text: "hello", ...first }, { text: "hello", ...last }, { text: "hello", ...proof, second: "yes" }, { text: "hello", ...proof, second: "unknown" }, { name: "Ana", ...proof, second: "No" }, { name: "Ana", ...proof, second_model: "" }, { name: "Ana", ...proof, model: "" }, { name: "Ana", ...proof, judge: "unsafe" },
  ])("refuse to insert %j as shown", async (fields) => {
    await expect(insert(fields)).rejects.toThrow("CHECK");
    expect(await rows("SELECT * FROM marks")).toEqual([]);
  });
  it("permit words with a proof, held words, and a drawing alone", async () => {
    await insert({ name: "Ana", text: "hello", ...proof });
    await insert({ text: "hello", state: "held" });
    await insert({});
    expect((await rows("SELECT state FROM marks")).map((row) => row.state)).toEqual(["shown", "held", "shown"]);
  });
  it("refuse an update that shows words with no proof or takes the proof away", async () => {
    await insert({ text: "hello", state: "held" });
    await insert({ text: "hello", state: "hidden", judge: "unsafe", model: "m" });
    await insert({ text: "hello", ...proof });
    for (const change of ["state = 'shown' WHERE id = 1", "state = 'shown' WHERE id = 2", "state = 'shown', judge = 'safe' WHERE id = 1", "judge = '' WHERE id = 3", "judge = 'unsafe' WHERE id = 3", "model = '' WHERE id = 3", "second = 'yes' WHERE id = 3", "second_model = '' WHERE id = 3", "state = 'shown', judge = 'safe', model = 'm' WHERE id = 1"])
      await expect(run(`UPDATE marks SET ${change}`), change).rejects.toThrow("CHECK");
    await run("UPDATE marks SET state = 'shown', judge = 'safe', model = 'm', second = 'no', second_model = 'n' WHERE id = 1");
    expect((await list()).marks.map((row) => row[0])).toEqual([1, 3]);
  });
  it("refuse a change of the words, the drawing or the day, and a delete", async () => {
    await insert({ text: "hello", ...proof });
    for (const column of ["v", "art", "name", "text", "day", "key"]) await expect(run(`UPDATE marks SET ${column} = '2'`)).rejects.toThrow("never changes");
    await expect(run("DELETE FROM marks")).rejects.toThrow("never deleted");
    expect((await list()).marks).toEqual([[1, "x", "", "hello", "2026-12-24"]]);
  });
  it("keep the totals of each state", async () => {
    await insert({ text: "hello", ...proof });
    await insert({ state: "held" });
    await run("UPDATE marks SET state = 'hidden' WHERE id = 1");
    expect(await rows("SELECT * FROM totals ORDER BY state")).toEqual([{ state: "held", n: 1 }, { state: "hidden", n: 1 }, { state: "shown", n: 0 }]);
  });
});

describe("the migrations", () => {
  it("work on a database that is there already, and hold words that have no proof", async () => {
    env.DB = openD1(":memory:", migrations.slice(0, 1));
    const insert = env.DB.prepare("INSERT INTO marks (v, art, name, text, day, state, why, key) VALUES (1, 'x', ?, ?, '2026-12-23', ?, '', 'k')");
    for (const row of [["", "", "shown"], ["Ana", "", "shown"], ["", "hello", "shown"], ["", "hello", "hidden"]]) await insert.bind(...row).run();
    for (const sql of migrations) await env.DB.exec(sql);
    expect(await rows("SELECT id, state, why FROM marks")).toEqual([{ id: 1, state: "shown", why: "" }, { id: 2, state: "held", why: "unknown" }, { id: 3, state: "held", why: "unknown" }, { id: 4, state: "hidden", why: "" }]);
    expect((await list()).total).toBe(1);
    expect((await post({ text: "hello" }))[1].state).toBe("shown");
    await expect(run("UPDATE marks SET state = 'shown' WHERE id = 2")).rejects.toThrow("CHECK");
  });
  it("hold words that have only the proof of the first model", async () => {
    env.DB = openD1(":memory:", migrations.slice(0, 2));
    await run("INSERT INTO marks (v, art, name, text, day, state, why, key, judge, model) VALUES (1, 'x', '', 'hello', '2026-12-23', 'shown', '', 'k', 'safe', 'm'), (1, 'x', '', '', '2026-12-23', 'shown', '', 'k', '', '')");
    await run("INSERT INTO usage VALUES ('2026-12-23', 2, 1, 207, 3, 207)");
    await env.DB.exec(migrations[2]);
    expect(await rows("SELECT id, state, why FROM marks")).toEqual([{ id: 1, state: "held", why: "unknown" }, { id: 2, state: "shown", why: "" }]);
    expect(await rows("SELECT posts, most, second_checks FROM usage")).toEqual([{ posts: 2, most: 207, second_checks: 0 }]);
    await expect(run("UPDATE marks SET state = 'shown' WHERE id = 1")).rejects.toThrow("CHECK");
    expect(await showMark(env, 1)).toBe("shown");
  });
  it("have numbers in their names, and the first one changes nothing the second time", async () => {
    await post();
    const before = await rows("SELECT * FROM marks");
    await env.DB.exec(migrations[0]);
    expect(await rows("SELECT * FROM marks")).toEqual(before);
    expect((await list()).total).toBe(1);
  });
});

describe("the owner shows a mark", () => {
  const hide = (id) => run(`UPDATE marks SET state = 'hidden', why = 'owner' WHERE id = ${id}`);

  it("hides a mark and shows it again without a change, after a new answer of the model", async () => {
    await post({ name: "Ana", text: "hello" });
    const before = await list();
    await hide(1);
    expect(await list()).toEqual({ v: 1, total: 0, marks: [] });
    expect(await showMark(env, 1)).toBe("shown");
    expect(model).toHaveBeenCalledTimes(4);
    expect(await list()).toEqual(before);
  });
  it.each([["unsafe", "unsafe"], ["error", "unknown"]])("does not show it when the model answers %s", async (name, word) => {
    vi.spyOn(console, "error").mockImplementation(() => {});
    await post({ text: "hello" });
    await hide(1);
    env.AI.run = RECORDED[name];
    expect(await showMark(env, 1)).toBe(word);
    expect(await rows("SELECT state, judge, model FROM marks")).toEqual([{ state: "hidden", judge: word, model: PROOF }]);
  });
  it("keeps a mark on the page that is shown already", async () => {
    await post({ text: "hello" });
    env.AI.run = RECORDED.unsafe;
    expect(await showMark(env, 1)).toBe("unsafe");
    expect(await rows("SELECT state, judge FROM marks")).toEqual([{ state: "shown", judge: "safe" }]);
  });
  it("does not show it when only the first model releases it", async () => {
    await post({ text: "hello" });
    await hide(1);
    env.AI.run = RECORDED.strict;
    expect(await showMark(env, 1)).toBe("strict");
    expect(await rows("SELECT state, judge, second, second_model FROM marks")).toEqual([{ state: "hidden", judge: "safe", second: "yes", second_model: SECOND_PROOF }]);
  });
  it("shows words that a step held, when both models release them", async () => {
    await post({ text: "Привет" });
    expect(await showMark(env, 1)).toBe("shown");
    expect(await rows("SELECT state, judge, model FROM marks")).toEqual([{ state: "shown", judge: "safe", model: PROOF }]);
  });
  it("shows a drawing without the model, and knows when there is no mark", async () => {
    await post();
    await hide(1);
    expect(await showMark(env, 1)).toBe("shown");
    expect(model).not.toHaveBeenCalled();
    expect(await showMark(env, 99)).toBe("missing");
  });
});

describe("the list", () => {
  beforeEach(async () => {
    for (let i = 0; i < 6; i++) await post({ art: picture(i), name: i === 2 ? "idiot" : `n${i + 1}` }, other());
  });
  const ids = async (query) => (await list(query)).marks.map((row) => row[0]);

  it("gives pages of shown marks, lowest id first", async () => {
    expect(await ids("")).toEqual([1, 2, 4, 5, 6]);
    expect(await ids("?limit=2")).toEqual([1, 2]);
    expect(await ids("?after=2&limit=2")).toEqual([4, 5]);
    expect(await ids("?after=5")).toEqual([6]);
    expect(await list("?after=6")).toEqual({ v: 1, total: 5, marks: [] });
  });
  it("gives the newest marks, newest first", async () => {
    expect(await ids("?newest=3")).toEqual([6, 5, 4]);
    expect(await ids("?newest=500")).toEqual([6, 5, 4, 2, 1]);
  });
  it("gives 200 marks when no limit is given", async () => {
    const add = env.DB.prepare("INSERT INTO marks (v, art, name, text, day, state, why, key) VALUES (1, 'x', '', '', '2026-01-01', 'shown', '', '')");
    await env.DB.batch(Array(600).fill(add));
    expect(await ids("")).toHaveLength(200);
    expect(await ids("?limit=500")).toHaveLength(500);
  });
  it("can be kept for 30 seconds", async () => expect((await send("/v1/marks")).headers.get("Cache-Control")).toBe("public, max-age=30"));
  it.each(["limit=0", "limit=501", "limit=x", "limit=", "limit=1.5", "after=-1", "after=x", "newest=0", "newest=501", "after=9999999999999999"])("refuses %s", async (query) => {
    const response = await send(`/v1/marks?${query}`);
    expect(response.headers.get("Cache-Control")).toBe("no-store");
    expect(await answer(response)).toEqual([400, { error: "BAD_QUERY" }]);
  });
});

describe("origins and errors", () => {
  it("answers each permitted origin and names it", async () => {
    for (const origin of [SITE, "https://preview.example"]) {
      const response = await send("/v1/marks", { origin });
      expect([response.status, response.headers.get("Access-Control-Allow-Origin"), response.headers.get("Vary")]).toEqual([200, origin, "Origin"]);
      expect(response.headers.get("X-Content-Type-Options")).toBe("nosniff");
    }
  });
  it.each(["https://evil.example", "https://site.example.evil.example", "http://site.example", "null", ""])("refuses the origin %j", async (origin) => {
    for (const method of ["GET", "POST", "OPTIONS"]) {
      const response = await send("/v1/marks", { method, origin });
      expect(response.headers.get("Access-Control-Allow-Origin")).toBeNull();
      expect(await answer(response)).toEqual([403, { error: "BAD_ORIGIN" }]);
    }
  });
  it("refuses each origin when none is set", async () => {
    delete env.ORIGINS;
    expect((await send("/v1/marks")).status).toBe(403);
    env.ORIGINS = "";
    expect((await send("/v1/marks", { origin: "" })).status).toBe(403);
  });
  it("lets the daily build read with no origin, but not write", async () => {
    const response = await send("/v1/marks", { origin: null });
    expect([response.status, response.headers.get("Access-Control-Allow-Origin")]).toEqual([200, null]);
    expect(await post({}, { origin: null })).toEqual([403, { error: "BAD_ORIGIN" }]);
  });
  it("answers the question of the browser before a POST", async () => {
    const response = await send("/v1/marks", { method: "OPTIONS" });
    expect(response.status).toBe(204);
    expect(Object.fromEntries(response.headers)).toMatchObject({
      "access-control-allow-origin": SITE, "access-control-allow-methods": "GET, POST", "access-control-allow-headers": "Content-Type", "access-control-max-age": "86400",
    });
  });
  it.each([["/", "GET", 404, "NOT_FOUND"], ["/v1/marks/", "GET", 404, "NOT_FOUND"], ["/v1/ticket", "POST", 405, "BAD_METHOD"], ["/v1/marks", "DELETE", 405, "BAD_METHOD"], ["/v1/marks", "PUT", 405, "BAD_METHOD"]])(
    "answers %s %s with %i", async (path, method, status, error) => expect(await answer(await send(path, { method }))).toEqual([status, { error }]));
  it("answers BROKEN when the database or the key does not work", async () => {
    const log = vi.spyOn(console, "error").mockImplementation(() => {});
    delete env.TICKET_KEY;
    expect(await answer(await send("/v1/ticket"))).toEqual([500, { error: "BROKEN" }]);
    env.DB = { prepare: () => { throw new Error("no database"); } };
    const response = await send("/v1/marks");
    expect(response.headers.get("Access-Control-Allow-Origin")).toBe(SITE);
    expect(await answer(response)).toEqual([500, { error: "BROKEN" }]);
    expect(log).toHaveBeenLastCalledWith("guest book:", "no database");
  });
});
