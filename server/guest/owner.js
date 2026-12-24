// What the owner command does with the store. `env` has the same DB and AI as the worker.
import { PROOF, judge } from "./guard.js";
import { dayOf } from "./rates.js";

/** The newest marks, newest first: all, or only the marks with this state. */
export async function newestMarks(db, { state = "", limit = 20 } = {}) {
  const { results } = await db
    .prepare("SELECT id, day, state, why, name, text, art FROM marks WHERE ?1 IN ('', state) ORDER BY id DESC LIMIT CAST(?2 AS INTEGER)")
    .bind(state, limit)
    .all();
  return results;
}

/** Takes a mark off the page. It stays in the store. Gives false when there is no such mark. */
export async function hideMark(db, id, why) {
  return Boolean(await db.prepare("UPDATE marks SET state = 'hidden', why = ? WHERE id = ? RETURNING id").bind(why, id).first());
}

/**
 * Shows a mark that is held or hidden. A person cannot go around the model: a mark with words
 * needs its answer "safe" first. Gives "shown", "missing", "unsafe" or "unknown".
 */
export async function showMark(env, id) {
  const mark = await env.DB.prepare("SELECT name, text FROM marks WHERE id = ?").bind(id).first();
  if (!mark) return "missing";
  const words = Boolean(mark.name || mark.text);
  const word = words ? await judge(env, mark.name, mark.text) : "";
  const good = !words || word === "safe";
  // A mark that is on the page keeps its proof when the model does not answer now.
  const change = good ? "state = 'shown', judge = ?, model = ? WHERE id = ?" : "judge = ?, model = ? WHERE id = ? AND state <> 'shown'";
  await env.DB.prepare(`UPDATE marks SET ${change}`).bind(word, words ? PROOF : "", id).run();
  return good ? "shown" : word;
}

/** The numbers of today. */
export async function usageToday(db) {
  const day = dayOf(Date.now());
  const row = await db.prepare("SELECT posts, checks, prompt_tokens, completion_tokens, most FROM usage WHERE day = ?").bind(day).first();
  return { day, posts: 0, checks: 0, prompt_tokens: 0, completion_tokens: 0, most: 0, ...row };
}

// Not in a backup: `salts`, because with a salt a person can compute the hashes of `seen` again.
export const TABLES = {
  marks: ["id", "v", "art", "name", "text", "day", "state", "why", "key", "judge", "model"],
  totals: ["state", "n"],
  spent: ["ticket", "day"],
  seen: ["day", "who", "n", "last"],
  pace: ["slot", "n"],
  usage: ["day", "posts", "checks", "prompt_tokens", "completion_tokens", "most"],
};
const FORMAT = "guest book backup 1";
const ROWS_IN_STEP = 500;

/** All rows of the store. The triggers count the marks, so a different count shows that rows are missing. */
export async function backUp(db) {
  const results = await db.batch(Object.entries(TABLES).map(([table, columns]) => db.prepare(`SELECT ${columns.join(", ")} FROM ${table} ORDER BY 1, 2`)));
  const tables = Object.fromEntries(Object.keys(TABLES).map((table, i) => [table, results[i].results]));
  for (const { state, n } of tables.totals)
    if (tables.marks.filter((mark) => mark.state === state).length !== n) throw new Error(`The store counts ${n} marks with the state ${state}, but the backup has a different number`);
  return { format: FORMAT, day: dayOf(Date.now()), tables };
}

/**
 * Writes a backup into an empty store and compares all rows. The rules of the database apply, so
 * a mark with words and no proof stops it. Gives the number of marks.
 */
export async function restore(db, backup) {
  const names = Object.keys(TABLES);
  if (backup?.format !== FORMAT || names.some((table) => !Array.isArray(backup.tables?.[table]))) throw new Error("This file is not a backup of the guest book");
  const { tables } = await backUp(db);
  // `totals` always has its three rows, and the triggers count the marks again.
  const filled = names.filter((table) => table !== "totals");
  const used = filled.filter((table) => tables[table].length);
  if (used.length) throw new Error(`The store is not empty: ${used.join(", ")}`);
  const steps = filled.flatMap((table) => {
    const values = TABLES[table].map((column) => `json_extract(value, '$.${column}')`);
    const add = db.prepare(`INSERT INTO ${table} (${TABLES[table].join(", ")}) SELECT ${values.join(", ")} FROM json_each(?)`);
    const rows = backup.tables[table];
    return Array.from({ length: Math.ceil(rows.length / ROWS_IN_STEP) }, (_, i) => add.bind(JSON.stringify(rows.slice(i * ROWS_IN_STEP, (i + 1) * ROWS_IN_STEP))));
  });
  if (steps.length) await db.batch(steps);
  const after = await backUp(db);
  if (JSON.stringify(after.tables) !== JSON.stringify(backup.tables)) throw new Error("The rows in the store are not equal to the backup");
  return backup.tables.marks.length;
}
