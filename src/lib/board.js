// A small Murmel board: the column rules of column_of() in src/kanban.rs (tonywonguf/murmel,
// 1fdc0c4). Nobody moves a card: the state of the task gives its column. An open question comes
// first, then review, then a claim, then ready. Only the person accepts work or answers.
// Pure state: tick() moves the time on, so a test or a still page can run it with no clock.

export const COLUMNS = ["ready", "progress", "needs-you", "review", "done"];

export function columnOf(t) {
  if (t.accepted) return "done";
  if (t.ask) return "needs-you";
  if (t.review) return "review";
  if (t.agent) return "progress";
  return "ready";
}

const CLAIM_MS = 900; // an idle agent looks at the board this often
const PART_MS = 1300; // work on one criterion

/**
 * @param {{agents: string[], tasks?: Seed[]}} o  a Seed is { title, parts?, ask? }
 *   parts: acceptance criteria (2 by default); ask: the question that the agent stops at
 */
export function createBoard({ agents, tasks = [] }) {
  const b = { now: 0, seq: 0, tasks: [], agents: agents.map((name) => ({ name, task: null, free: 0 })), log: [] };
  for (const t of tasks) addTask(b, t);
  return b;
}

const say = (b, type, task, agent) => b.log.push({ at: b.now, type, task: task.id, agent: agent ?? null });

export function addTask(b, { title, parts = 2, ask = null }) {
  const clean = String(title).replace(/\s+/g, " ").trim().slice(0, 48);
  if (!clean) return null;
  const t = { id: ++b.seq, title: clean, parts, done: 0, agent: null, ask: null, question: ask, review: false, accepted: false, since: b.now };
  b.tasks.push(t);
  say(b, "add", t);
  return t;
}

const release = (b, t) => {
  const a = b.agents.find((x) => x.task === t.id);
  if (a) Object.assign(a, { task: null, free: b.now });
};

function step(b, a) {
  if (a.task === null) {
    if (b.now - a.free < CLAIM_MS) return;
    const t = b.tasks.find((x) => columnOf(x) === "ready");
    if (!t) return;
    Object.assign(t, { agent: a.name, since: b.now });
    a.task = t.id;
    return say(b, "claim", t, a.name);
  }
  const t = b.tasks.find((x) => x.id === a.task);
  if (t.ask || b.now - t.since < PART_MS) return;
  // The agent stops at its question before the last criterion.
  if (t.question && t.done === t.parts - 1) {
    t.ask = t.question;
    t.question = null;
    return say(b, "ask", t, a.name);
  }
  t.done++;
  t.since = b.now;
  if (t.done < t.parts) return say(b, "tick", t, a.name);
  t.review = true;
  say(b, "review", t, a.name);
  release(b, t);
}

/** Move the time on by ms, in small steps, so a long gap gives the same board as many frames. */
export function tick(b, ms) {
  for (let left = ms; left > 0; left -= 50) {
    b.now += Math.min(50, left);
    for (const a of b.agents) step(b, a);
  }
  return b;
}

/** The person answers the question of a task; its agent goes on. */
export function answer(b, id, text) {
  const t = b.tasks.find((x) => x.id === id);
  if (!t?.ask) return false;
  Object.assign(t, { ask: null, answer: text, since: b.now });
  say(b, "answer", t, t.agent);
  return true;
}

/** The person accepts work in review. */
export function accept(b, id) {
  const t = b.tasks.find((x) => x.id === id);
  if (!t || columnOf(t) !== "review") return false;
  t.accepted = true;
  say(b, "accept", t, t.agent);
  return true;
}

/** The person sends work back: the last criterion is open again and the task is free. */
export function reject(b, id) {
  const t = b.tasks.find((x) => x.id === id);
  if (!t || columnOf(t) !== "review") return false;
  Object.assign(t, { review: false, done: t.parts - 1, agent: null, since: b.now });
  say(b, "reject", t);
  return true;
}
