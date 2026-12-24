// The command of the owner: its functions on a database in memory, and scripts/guest.mjs on a
// database file and on a local server in place of Cloudflare.
import { afterEach, beforeEach, describe, expect, it } from "vitest";
import { spawn } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, readdirSync, statSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { addSamples, openD1 } from "../../server/guest/dev.mjs";
import { TABLES, backUp, hideMark, newestMarks, restore, usageToday } from "../../server/guest/owner.js";
import { dayOf } from "../../server/guest/rates.js";

const ART = "VVVVVVVVVVVVVVVVVVVVVVVVVVVVVVVV";
const today = dayOf(Date.now());
const all = async (db, sql) => (await db.prepare(sql).all()).results.map((row) => ({ ...row }));

/** Three shown marks, one held mark (4, with words) and a row in each other table. */
async function fill(db, count = 3) {
  await addSamples(db, count);
  await db.exec(`INSERT INTO marks (v, art, name, text, day, state, why, key) VALUES (1, '${ART}', 'José', 'It''s "nice"; 100%', '2026-12-24', 'held', 'words', 'k');
    INSERT INTO spent VALUES ('t1', '2026-12-24'); INSERT INTO seen VALUES ('2026-12-24', 'who', 2, 1798113600123);
    INSERT INTO salts VALUES ('2026-12-24', 'SECRET-SALT'); INSERT INTO pace VALUES (2996856, 4);
    INSERT INTO usage VALUES ('${today}', 12, 10, 2600, 30, 290, 8, 2400, 16), ('2020-01-01', 99, 99, 99, 99, 99, 99, 99, 99)`);
  return db;
}

describe("the functions of the owner", () => {
  let db;
  beforeEach(async () => (db = await fill(openD1())));

  it("give the newest marks first, also of one state", async () => {
    expect((await newestMarks(db)).map((mark) => mark.id)).toEqual([4, 3, 2, 1]);
    expect((await newestMarks(db, { limit: 2 })).map((mark) => mark.id)).toEqual([4, 3]);
    expect((await newestMarks(db, { state: "held" })).map((mark) => ({ ...mark }))).toEqual([{ id: 4, day: "2026-12-24", state: "held", why: "words", name: "José", text: `It's "nice"; 100%`, art: ART }]);
  });
  it("hide one mark and keep it in the store", async () => {
    expect(await hideMark(db, 2, "bad drawing")).toBe(true);
    expect(await all(db, "SELECT id, state, why FROM marks")).toEqual([{ id: 1, state: "shown", why: "" }, { id: 2, state: "hidden", why: "bad drawing" }, { id: 3, state: "shown", why: "" }, { id: 4, state: "held", why: "words" }]);
    expect(await hideMark(db, 9, "x")).toBe(false);
  });
  it("read the numbers of today only", async () => {
    expect(await usageToday(db)).toEqual({ day: today, posts: 12, checks: 10, prompt_tokens: 2600, completion_tokens: 30, most: 290, second_checks: 8, second_prompt_tokens: 2400, second_completion_tokens: 16 });
    expect(await usageToday(openD1())).toEqual({ day: today, posts: 0, checks: 0, prompt_tokens: 0, completion_tokens: 0, most: 0, second_checks: 0, second_prompt_tokens: 0, second_completion_tokens: 0 });
  });
});

describe("a backup", () => {
  it("has each table and each column of the database, but not the salts", async () => {
    const db = openD1();
    const schema = {};
    for (const { name } of await all(db, "SELECT name FROM sqlite_master WHERE type = 'table' AND name NOT LIKE 'sqlite%'")) schema[name] = (await all(db, `PRAGMA table_info(${name})`)).map((column) => column.name);
    expect(schema).toEqual({ ...TABLES, salts: ["day", "salt"] });
    const text = JSON.stringify(await backUp(await fill(db)));
    expect(text).toContain("José");
    expect(text).not.toContain("SECRET-SALT");
  });
  it("goes into an empty store with equal rows, and the next mark gets the next id", async () => {
    const db = await fill(openD1(), 1203);
    await hideMark(db, 700, "owner");
    const backup = JSON.parse(JSON.stringify(await backUp(db)));
    const empty = openD1();
    expect(await restore(empty, backup)).toBe(1204);
    for (const table of Object.keys(TABLES)) expect(await all(empty, `SELECT * FROM ${table}`), table).toEqual(await all(db, `SELECT * FROM ${table}`));
    expect(await all(empty, "SELECT * FROM totals")).toEqual([{ state: "held", n: 1 }, { state: "hidden", n: 1 }, { state: "shown", n: 1202 }]);
    expect(await all(empty, "SELECT * FROM salts")).toEqual([]);
    await addSamples(empty, 1);
    expect((await newestMarks(empty, { limit: 1 }))[0].id).toBe(1205);
  });
  it("of an empty store is good too", async () => {
    expect(await restore(openD1(), await backUp(openD1()))).toBe(0);
  });
  it("stops when rows are missing", async () => {
    const db = await fill(openD1());
    await db.exec("UPDATE totals SET n = 5 WHERE state = 'shown'");
    await expect(backUp(db)).rejects.toThrow("counts 5 marks with the state shown");
  });
  it("does not go into a store that has rows", async () => {
    const backup = await backUp(await fill(openD1()));
    const db = openD1();
    await db.exec("INSERT INTO pace VALUES (1, 1); INSERT INTO spent VALUES ('t', 'd')");
    await expect(restore(db, backup)).rejects.toThrow("not empty: spent, pace");
    expect(await all(db, "SELECT * FROM marks")).toEqual([]);
  });
  it("cannot show words that have no proof, and then writes nothing", async () => {
    const backup = await backUp(await fill(openD1()));
    backup.tables.marks[3].state = "shown";
    const db = openD1();
    await expect(restore(db, backup)).rejects.toThrow("CHECK constraint failed");
    expect((await backUp(db)).tables).toEqual((await backUp(openD1())).tables);
  });
  it("stops when the store does not get equal rows", async () => {
    const backup = await backUp(await fill(openD1()));
    backup.tables.totals[0].n = 7;
    await expect(restore(openD1(), backup)).rejects.toThrow("not equal");
  });
  it.each([["null", null], ["a different format", { format: "x", tables: {} }], ["no tables", { format: "guest book backup 1" }], ["a missing table", { format: "guest book backup 1", tables: { marks: [] } }]])("is not a backup: %s", async (_, file) => {
    await expect(restore(openD1(), file)).rejects.toThrow("not a backup");
  });
});

const ACCOUNT = "account-0123456789";
const TOKEN = "token-abcdefghij";
async function guest(args, env = {}) {
  const child = spawn(process.execPath, ["scripts/guest.mjs", ...args], { env: { ...process.env, CLOUDFLARE_ACCOUNT_ID: "", CLOUDFLARE_API_TOKEN: "", ...env } });
  let [out, err] = ["", ""];
  child.stdout.on("data", (part) => (out += part));
  child.stderr.on("data", (part) => (err += part));
  const code = await new Promise((done) => child.on("close", done));
  return { code, out, err };
}
const folder = () => mkdtempSync(join(tmpdir(), "guest-owner-"));

describe("scripts/guest.mjs on a database file", () => {
  let file;
  let local;
  beforeEach(async () => {
    file = join(folder(), "store.db");
    await fill(openD1(file));
    local = (...args) => guest([...args, "--local", file]);
  });
  const stateOf = async (id) => (await all(openD1(file), `SELECT state, why, judge FROM marks WHERE id = ${id}`))[0];

  it("lists marks with the state, the reason, the words and the drawing", async () => {
    const { code, out, err } = await local("list", "--limit", "2");
    expect([code, err]).toEqual([0, "Store: local\n"]);
    expect(out).toContain(`#4  2026-12-24  held (words)  name "José"  text "It's \\"nice\\"; 100%"\n${`${"██".repeat(12)}\n`.repeat(8)}\n#3  `);
    expect(out).toMatch(/\n2 marks, use --limit for more\n$/);
    expect(out).not.toContain("#2 ");
    expect((await local("held")).out).toMatch(/^#4 [^#]*\n1 marks\n$/);
  });
  it("hides a mark, and shows it only with the answer safe", async () => {
    expect(await local("hide", "4", "not", "nice")).toMatchObject({ code: 0, out: "Mark 4 is hidden\n" });
    expect(await stateOf(4)).toEqual({ state: "hidden", why: "not nice", judge: "" });
    for (const [answer, word] of [["unsafe", "unsafe"], ["long", "unknown"], ["error", "unknown"], ["strict", "strict"], ["unsure", "unknown"]]) {
      const { code, out, err } = await local("show", "4", "--judge", answer);
      expect([code, out]).toEqual([1, ""]);
      expect(err).toContain(`The models do not release mark 4 (${word})`);
      expect(await stateOf(4)).toMatchObject({ state: "hidden", judge: word === "strict" || answer === "unsure" ? "safe" : word });
    }
    expect(await local("show", "4")).toMatchObject({ code: 0, out: "Mark 4 is shown\n" });
    expect(await stateOf(4)).toMatchObject({ state: "shown", judge: "safe" });
    await local("hide", "1");
    expect(await stateOf(1)).toMatchObject({ state: "hidden", why: "owner" });
    for (const command of ["show", "hide"]) expect(await local(command, "9")).toMatchObject({ code: 1, err: "Store: local\nThere is no mark 9\n" });
  });
  it("gives the numbers of today", async () => {
    expect((await local("stats")).out).toBe(`${today}: 12 of 750 posts, about 137 of 10000 neurons
First model: 10 checks, 2600 input tokens (290 in the largest check), 30 output tokens
Second model: 8 checks, 2400 input tokens, 16 output tokens\n`);
  });
  it("writes a backup that only the owner can read, and restores it into a new file", async () => {
    const dir = join(folder(), "copies");
    const copy = join(dir, `local-${today}.json`);
    expect(await local("backup", dir)).toMatchObject({ code: 0, out: `4 marks in ${copy}\n` });
    expect([readdirSync(dir), statSync(copy).mode & 0o777]).toEqual([[`local-${today}.json`], 0o600]);
    const before = readFileSync(copy, "utf8");
    expect(await local("backup", dir)).toMatchObject({ code: 1, err: expect.stringContaining("There is a backup of today") });
    expect(readFileSync(copy, "utf8")).toBe(before);

    const next = join(folder(), "new.db");
    expect(await guest(["restore", copy, "--local", next])).toMatchObject({ code: 0, out: "4 marks restored, all rows are equal\n" });
    expect(JSON.stringify((await backUp(openD1(next))).tables)).toBe(JSON.stringify(JSON.parse(before).tables));
    expect(await guest(["restore", copy, "--local", next])).toMatchObject({ code: 1, err: expect.stringContaining("not empty") });
  });
  it("refuses a wrong use and does nothing", async () => {
    const copy = join(folder(), "x.json");
    writeFileSync(copy, "{}");
    const env = { CLOUDFLARE_ACCOUNT_ID: ACCOUNT, CLOUDFLARE_API_TOKEN: TOKEN, CLOUDFLARE_API: "http://127.0.0.1:9" };
    const wrong = [
      [], ["delete", "1"], ["toString"], ["list", "1"], ["show"], ["show", "1", "2"], ["show", "1 OR 1"], ["hide"], ["hide", "0"], ["backup"], ["list", "--limit", "0"], ["list", "--what"],
      ["restore", copy], ["restore", copy, "--to", "production"], ["restore", copy, "--env", "production"], ["restore", copy, "--to", "preview", "--env", "production"], ["restore", copy, "--to", "preview", "--local", file],
      ["list", "--to", "preview"], ["list", "--env", "live"], ["list", "--env", "preview", "--local", file], ["show", "4", "--judge", "safe"], ["show", "4", "--judge", "yes", "--local", file], ["list", "--local", `${file}.no`],
    ];
    const results = [];
    for (const args of wrong) results.push([args, (await guest(args, env)).code]);
    expect(results).toEqual(wrong.map((args) => [args, 2]));
    expect(existsSync(`${file}.no`)).toBe(false);
  }, 30_000);
});

describe("scripts/guest.mjs on an account", () => {
  let server;
  let env;
  let stores;
  let asked;
  let answer;
  /** The part of the Cloudflare API that the command uses. It checks the token and the path. */
  beforeEach(async () => {
    stores = { "tile-marks-test": openD1(), "tile-marks": await fill(openD1()) };
    asked = [];
    answer = "\n\nsafe";
    server = createServer(async (req, res) => {
      const text = Buffer.concat(await req.toArray()).toString();
      const send = (status, value) => {
        res.statusCode = status;
        res.end(JSON.stringify(value));
      };
      asked.push(`${req.method} ${req.url}`);
      const path = req.url.replace(`/accounts/${ACCOUNT}/`, "");
      const [, name] = /^d1\/database\/id-of-([\w-]+)\/query$/.exec(path) ?? [];
      try {
        if (req.headers.authorization !== `Bearer ${TOKEN}`) throw new Error(`no right for ${req.headers.authorization}`);
        if (path.startsWith("d1/database?name=")) return send(200, { success: true, result: Object.keys(stores).map((one) => ({ name: one, uuid: `id-of-${one}` })) });
        if (path === "ai/run/@cf/google/gemma-4-26b-a4b-it") return send(200, { success: true, result: { choices: [{ message: { content: "no" } }], usage: { prompt_tokens: 330, completion_tokens: 2 } } });
        if (path === "ai/run/@cf/meta/llama-guard-3-8b") return send(200, { success: true, result: { response: answer, usage: { prompt_tokens: 240, completion_tokens: 3 } } });
        if (!name) throw new Error(`Could not route to ${req.url}`);
        const { sql, params, batch } = JSON.parse(text);
        const steps = (batch ?? [{ sql, params }]).map((step) => {
          if (step.params.some((value) => typeof value !== "string")) throw new Error("params are texts");
          return stores[name].prepare(step.sql).bind(...step.params);
        });
        send(200, { success: true, result: await stores[name].batch(steps) });
      } catch (error) {
        send(400, { success: false, result: null, errors: [{ code: 7003, message: error.message }] });
      }
    });
    await new Promise((done) => server.listen(0, "127.0.0.1", done));
    env = { CLOUDFLARE_ACCOUNT_ID: ACCOUNT, CLOUDFLARE_API_TOKEN: TOKEN, CLOUDFLARE_API: `http://127.0.0.1:${server.address().port}` };
  });
  afterEach(() => server?.close());
  const run = async (...args) => {
    const result = await guest(args, env);
    expect(result.out + result.err).not.toMatch(new RegExp(`${ACCOUNT}|${TOKEN}`));
    return result;
  };

  it("uses production, or the test database with --env preview", async () => {
    expect(await run("list")).toMatchObject({ code: 0, err: "Store: tile-marks\n", out: expect.stringContaining("\n4 marks\n") });
    expect(await run("list", "--env", "preview")).toMatchObject({ code: 0, err: "Store: tile-marks-test\n", out: "0 marks\n" });
  });
  it("hides and shows, and counts the tokens in the same database", async () => {
    expect((await run("hide", "4")).code).toBe(0);
    answer = "\n\nunsafe\nS10";
    expect((await run("show", "4")).code).toBe(1);
    expect(await all(stores["tile-marks"], "SELECT state, judge FROM marks WHERE id = 4")).toEqual([{ state: "hidden", judge: "unsafe" }]);
    answer = "\n\nsafe";
    expect((await run("show", "4")).out).toBe("Mark 4 is shown\n");
    expect((await run("stats")).out).toContain("12 checks, 3080 input tokens (290 in the largest check), 36 output tokens\nSecond model: 9 checks, 2730 input tokens, 18 output tokens");
    expect(await all(stores["tile-marks-test"], "SELECT * FROM usage")).toEqual([]);
  });
  it("restores production into the test database, and never writes to production", async () => {
    const dir = folder();
    await run("backup", dir);
    asked = [];
    const copy = join(dir, `tile-marks-${today}.json`);
    expect(await run("restore", copy, "--to", "preview")).toMatchObject({ code: 0, err: "Store: tile-marks-test\n" });
    expect((await backUp(stores["tile-marks-test"])).tables).toEqual((await backUp(stores["tile-marks"])).tables);
    expect(asked.filter((line) => line.includes("id-of-tile-marks/"))).toEqual([]);
  });
  it("never prints the account or the token in an error", async () => {
    const list = () => guest(["list"], env);
    env.CLOUDFLARE_API += "/old";
    expect(await list()).toEqual({ code: 1, out: "", err: `Cloudflare gives the status 400: 7003 Could not route to /old/accounts/***/d1/database?name=tile-marks\n` });
    env.CLOUDFLARE_API = env.CLOUDFLARE_API.replace("/old", "");
    env.CLOUDFLARE_API_TOKEN = `${TOKEN}x`;
    expect((await list()).err).toBe("Cloudflare gives the status 400: 7003 no right for Bearer ***\n");
    env.CLOUDFLARE_API_TOKEN = `${TOKEN}\nsecond-line`;
    expect((await list()).err).toBe("Cloudflare gives no answer (TypeError)\n");
    env = { ...env, CLOUDFLARE_API_TOKEN: TOKEN, CLOUDFLARE_API: "http://127.0.0.1:9" };
    expect((await list()).err).toMatch(/^Cloudflare gives no answer \(\w+\)\n$/);
    delete stores["tile-marks"];
    env.CLOUDFLARE_API = `http://127.0.0.1:${server.address().port}`;
    expect((await list()).err).toBe("The account has no database tile-marks\n");
    env.CLOUDFLARE_API_TOKEN = "";
    expect((await list()).err).toBe("Set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN\n");
  });
});
