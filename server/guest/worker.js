// The store of the guest book: one Cloudflare Pages Function with a D1 database.
// docs/guest-book.md is the contract. `env` has DB (D1), AI (the model),
// TICKET_KEY (secret) and ORIGINS.
import { CELLS, MIN_CELLS, decodeArt, readMark } from "../../src/lib/mark.js";
import { isSolved } from "../../src/lib/pow.js";
import { checkWords } from "./check.js";
import { proofFor } from "./guard.js";
import { hasListedShape, pictureKey, readShapes } from "./pictures.js";
import { DAY_MAX, GAP, HOUR_MAX, PER_DAY, SAME_MAX, dayBefore, dayOf, firstSlot, networkOf, slotOf } from "./rates.js";
import { BITS, makeTicket, randomText, readTicket, sign } from "./ticket.js";
import pictures from "./pictures.json" with { type: "json" };
import words from "./words.json" with { type: "json" };
import { readList } from "./words.js";

const BODY_MAX = 800;
const PAGE = 200;
const PAGE_MAX = 500;
const WORDS = readList(words);
const SHAPES = readShapes(pictures);

// Why: a request has 10 ms of CPU time on the free plan, and the first run of each pattern and
// loop is slow. The start of the Worker has its own time, so the first run is here.
const blank = new Uint8Array(CELLS).fill(1, 0, MIN_CELLS);
checkWords("Ana", "A warm start, so that the first visitor does not wait", WORDS);
pictureKey(blank);
hasListedShape(blank, SHAPES);
isSolved("ticket", 0, BITS);

const answer = (status, body, keep = "no-store") =>
  Response.json(body, { status, headers: { "Cache-Control": keep, "X-Content-Type-Options": "nosniff" } });
const refuse = (status, error) => answer(status, { error });

export default {
  async fetch(request, env) {
    const origin = request.headers.get("Origin");
    const known = !!origin && (env.ORIGINS ?? "").split(",").some((o) => o.trim() === origin);
    let response;
    try {
      // A request with no origin is not from a browser on a different site: the daily build.
      response = origin === null || known ? await route(request, env, known) : refuse(403, "BAD_ORIGIN");
    } catch (error) {
      console.error("guest book:", error.message);
      response = refuse(500, "BROKEN");
    }
    response.headers.set("Vary", "Origin");
    if (known) response.headers.set("Access-Control-Allow-Origin", origin);
    return response;
  },
};

function route(request, env, known) {
  const { pathname, searchParams } = new URL(request.url);
  const now = Date.now();
  const { method } = request;
  if (pathname !== "/v1/marks" && pathname !== "/v1/ticket") return refuse(404, "NOT_FOUND");
  if (method === "OPTIONS") return preflight();
  if (method === "GET") return pathname === "/v1/marks" ? list(searchParams, env, now) : ticket(env, now);
  if (method !== "POST" || pathname !== "/v1/marks") return refuse(405, "BAD_METHOD");
  return known ? add(request, env, now) : refuse(403, "BAD_ORIGIN");
}

const preflight = () =>
  new Response(null, {
    status: 204,
    headers: {
      "Access-Control-Allow-Methods": "GET, POST",
      "Access-Control-Allow-Headers": "Content-Type",
      "Access-Control-Max-Age": "86400",
    },
  });

/** The salt of the day. The first request of a day deletes what the store knew of the days before. */
async function openDay(db, now) {
  const day = dayOf(now);
  const read = db.prepare("SELECT day, salt FROM salts ORDER BY day");
  const { results: salts } = await read.all();
  if (salts.length === 1 && salts[0].day === day) return salts[0].salt;
  const opened = await db.batch([
    db.prepare("DELETE FROM salts WHERE day < ?").bind(day),
    db.prepare("DELETE FROM seen WHERE day < ?").bind(day),
    db.prepare("DELETE FROM spent WHERE day < ?").bind(day),
    db.prepare("DELETE FROM pace WHERE slot < ?").bind(firstSlot(now)),
    // Two first requests can come together. Both must then use the same salt.
    db.prepare("INSERT OR IGNORE INTO salts (day, salt) VALUES (?, ?)").bind(day, randomText(32)),
    db.prepare("SELECT salt FROM salts WHERE day = ?").bind(day),
  ]);
  return opened.at(-1).results[0].salt;
}

async function ticket(env, now) {
  await openDay(env.DB, now);
  return answer(200, { ticket: await makeTicket(env.TICKET_KEY, now), bits: BITS });
}

/** A whole number from a query value, `other` when there is none, or NaN when it is not permitted. */
function whole(text, other, min, max) {
  if (text === null) return other;
  const n = /^\d{1,15}$/.test(text) ? Number(text) : NaN;
  return n >= min && n <= max ? n : NaN;
}

async function list(params, env, now) {
  const db = env.DB;
  const newest = whole(params.get("newest"), 0, 1, PAGE_MAX);
  const after = whole(params.get("after"), 0, 0, Number.MAX_SAFE_INTEGER);
  const limit = whole(params.get("limit"), PAGE, 1, PAGE_MAX);
  if (Number.isNaN(newest + after + limit)) return refuse(400, "BAD_QUERY");
  await openDay(db, now);
  const columns = "SELECT id, art, name, text, day FROM marks WHERE state = 'shown'";
  const [marks, total] = await db.batch([
    newest
      ? db.prepare(`${columns} ORDER BY id DESC LIMIT ?`).bind(newest)
      : db.prepare(`${columns} AND id > ? ORDER BY id LIMIT ?`).bind(after, limit),
    db.prepare("SELECT n FROM totals WHERE state = 'shown'"),
  ]);
  const rows = marks.results.map((m) => [m.id, m.art, m.name, m.text, m.day]);
  return answer(200, { v: 1, total: total.results[0].n, marks: rows }, "public, max-age=30");
}

/** The JSON of the body, or null when it is too long or not JSON. It stops at the limit. */
async function readBody(request) {
  const reader = request.body?.getReader();
  if (!reader) return null;
  const bytes = new Uint8Array(BODY_MAX);
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    if (size + value.length > BODY_MAX) {
      await reader.cancel();
      return null;
    }
    bytes.set(value, size);
    size += value.length;
  }
  try {
    return JSON.parse(new TextDecoder("utf-8", { fatal: true }).decode(bytes.subarray(0, size)));
  } catch {
    return null; // Not JSON: the caller answers BAD_MARK.
  }
}

async function add(request, env, now) {
  const db = env.DB;
  const body = await readBody(request);
  const mark = readMark(body);
  if (!mark || typeof body.ticket !== "string" || !Number.isSafeInteger(body.nonce) || body.nonce < 0)
    return refuse(400, "BAD_MARK");
  const pass = await readTicket(env.TICKET_KEY, body.ticket, now);
  if (!pass || !isSolved(body.ticket, body.nonce, BITS)) return refuse(409, "BAD_TICKET");

  const day = dayOf(now);
  const salt = await openDay(db, now);
  // Each claim is one statement that writes only when the rule permits it. A check first and a
  // write later would let many requests at the same moment through.
  const spent = await db
    .prepare("INSERT OR IGNORE INTO spent (ticket, day) VALUES (?, ?) RETURNING ticket")
    .bind(pass.id, dayOf(pass.ends))
    .first();
  if (!spent) return refuse(409, "BAD_TICKET");
  const who = await sign(salt, networkOf(request.headers.get("CF-Connecting-IP") ?? ""));
  const seen = await db
    .prepare(
      `INSERT INTO seen (day, who, n, last) VALUES (?, ?, 1, ?)
       ON CONFLICT (day, who) DO UPDATE SET n = n + 1, last = excluded.last
       WHERE n < ? AND last <= excluded.last - ?
       RETURNING n`,
    )
    .bind(day, who, now, PER_DAY, GAP)
    .first();
  if (!seen) return refuse(429, "SLOW_DOWN");
  // Why here: the count must come before the call of the model, so its cost has a fixed limit.
  const open = await db
    .prepare(
      `INSERT INTO usage (day, posts) VALUES (?, 1)
       ON CONFLICT (day) DO UPDATE SET posts = posts + 1 WHERE posts < ?
       RETURNING posts`,
    )
    .bind(day, DAY_MAX)
    .first();
  if (!open) return refuse(503, "CLOSED");

  const cells = decodeArt(mark.art);
  const key = pictureKey(cells);
  const [, , hour, same] = await db.batch([
    db.prepare("DELETE FROM pace WHERE slot < ?").bind(firstSlot(now)),
    db.prepare("INSERT INTO pace (slot, n) VALUES (?, 1) ON CONFLICT (slot) DO UPDATE SET n = n + 1").bind(slotOf(now)),
    db.prepare("SELECT SUM(n) AS n FROM pace"),
    db.prepare("SELECT COUNT(*) AS n FROM marks WHERE day IN (?, ?) AND key = ?").bind(day, dayBefore(now), key),
  ]);

  const why = [
    same.results[0].n >= SAME_MAX && "same",
    hasListedShape(cells, SHAPES) && "picture",
    hour.results[0].n > HOUR_MAX && "busy",
    ...checkWords(mark.name, mark.text, WORDS),
  ].filter(Boolean);
  // The models do not read a mark that is held already.
  const { why: doubt, proof } = why.length ? { why: "", proof: ["", "", "", ""] } : await proofFor(env, mark.name, mark.text);
  if (doubt) why.push(doubt);
  const state = why.length ? "held" : "shown";
  const row = await db
    .prepare(
      `INSERT INTO marks (v, art, name, text, day, state, why, key, judge, model, second, second_model)
       VALUES (?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?, ?) RETURNING id`,
    )
    .bind(mark.v, mark.art, mark.name, mark.text, day, state, why.join(" "), key, ...proof)
    .first();
  return answer(201, { id: row.id, day, state });
}
