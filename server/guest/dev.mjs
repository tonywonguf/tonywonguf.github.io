// The guest book on this computer, with a database in memory. It needs no network and no account.
// Use: node server/guest/dev.mjs [--port 8788] [--file FILE] [--seed N] [--down] [--loose] [--judge NAME]
//   --file FILE  keeps the database in this file, so scripts/guest.mjs --local FILE can use it
//   --seed N   starts with N example marks, always the same ones
//   --down     the database is dead: each request gets 500 BROKEN
//   --loose    each request comes from a new network, so the limit of 3 marks does not stop a test
//   --judge NAME  the recorded answers of the models: safe (default), unsafe, strict, unsure, empty,
//              long, json, error or never. No model is called.
// For a store that does not answer at all, do not start this server.
import { readFileSync, readdirSync } from "node:fs";
import { createServer } from "node:http";
import { Readable } from "node:stream";
import { DatabaseSync } from "node:sqlite";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { decodeArt } from "../../src/lib/mark.js";
import { pictureKey } from "./pictures.js";
import { RECORDED } from "./recorded.js";
import { samples } from "./samples.js";
import { randomText } from "./ticket.js";
import worker from "./worker.js";

const MIGRATIONS = new URL("migrations/", import.meta.url);
export const migrations = readdirSync(MIGRATIONS).sort().map((file) => readFileSync(new URL(file, MIGRATIONS), "utf8"));

/** The part of the D1 interface that the worker uses, on node:sqlite. */
export function openD1(path = ":memory:", files = migrations) {
  const db = new DatabaseSync(path);
  db.exec("PRAGMA busy_timeout = 2000"); // the server and the owner command can use one file
  const ready = db.prepare("SELECT 1 FROM sqlite_master WHERE name = 'marks'").get();
  if (!ready) for (const sql of files) db.exec(sql);
  const statement = (sql, values = []) => {
    const all = () => ({ success: true, results: db.prepare(sql).all(...values) });
    return {
      bind: (...next) => statement(sql, next),
      all: async () => all(),
      run: async () => all(),
      first: async (column) => {
        const row = all().results[0] ?? null;
        return column && row ? row[column] : row;
      },
      now: all,
    };
  };
  return {
    prepare: (sql) => statement(sql),
    exec: async (sql) => db.exec(sql),
    // D1 runs a batch as one transaction.
    async batch(statements) {
      db.exec("BEGIN");
      try {
        const results = statements.map((s) => s.now());
        db.exec("COMMIT");
        return results;
      } catch (error) {
        db.exec("ROLLBACK");
        throw error;
      }
    },
  };
}

export async function addSamples(db, count) {
  const add = db.prepare("INSERT INTO marks (v, art, name, text, day, state, why, key, judge, model, second, second_model) VALUES (1, ?, ?, ?, ?, 'shown', '', ?, 'safe', 'example', 'no', 'example')");
  await db.batch(samples(count).map((m) => add.bind(m.art, m.name, m.text, m.day, pictureKey(decodeArt(m.art)))));
}

const deadD1 = {
  prepare() {
    throw new Error("the database is down (--down)");
  },
};

const LOCAL = /^http:\/\/(127\.0\.0\.1|localhost):\d+$/;

/** Starts the store on 127.0.0.1 and gives the server. Port 0 takes a free port. */
export async function startDev({ port = 8788, file = ":memory:", seed = 0, down = false, loose = false, judge = "safe" } = {}) {
  if (!RECORDED[judge]) throw new Error(`--judge has no answer "${judge}"`);
  const db = down ? deadD1 : openD1(file);
  if (!down) await addSamples(db, seed);
  const secret = randomText(32);
  let networks = 0;
  const server = createServer(async (req, res) => {
    const headers = new Headers(req.headers);
    const { origin } = req.headers;
    if (loose) headers.set("CF-Connecting-IP", `10.${(networks >> 16) & 255}.${(networks >> 8) & 255}.${networks++ & 255}`);
    else if (!headers.has("CF-Connecting-IP")) headers.set("CF-Connecting-IP", req.socket.remoteAddress);
    const hasBody = req.method !== "GET" && req.method !== "HEAD";
    const request = new Request(`http://${req.headers.host}${req.url}`, {
      method: req.method,
      headers,
      body: hasBody ? Readable.toWeb(req) : undefined,
      duplex: "half",
    });
    const response = await worker.fetch(request, {
      DB: db,
      AI: { run: RECORDED[judge] },
      TICKET_KEY: secret,
      ORIGINS: LOCAL.test(origin) ? origin : "",
    });
    res.writeHead(response.status, Object.fromEntries(response.headers));
    res.end(Buffer.from(await response.arrayBuffer()));
  });
  await new Promise((done, fail) => server.once("error", fail).listen(port, "127.0.0.1", done));
  return server;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) {
  const { values } = parseArgs({
    options: { port: { type: "string", default: "8788" }, file: { type: "string" }, seed: { type: "string", default: "0" }, down: { type: "boolean" }, loose: { type: "boolean" }, judge: { type: "string" } },
  });
  const server = await startDev({ ...values, port: Number(values.port), seed: Number(values.seed) });
  console.info(`guest book on http://127.0.0.1:${server.address().port}`);
}
