// What the owner command does with one mark. `env` has the same DB and AI as the worker.
import { PROOF, judge } from "./guard.js";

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
