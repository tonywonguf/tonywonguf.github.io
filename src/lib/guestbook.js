// The guest book on the page, without the DOM: the marks of this device, the marks of all
// visitors, and the way to the store. docs/guest-book.md is the contract. Nothing here throws:
// a store that does not answer only means that a mark waits. `wait` says why: "away" (no answer),
// "slow" (too many marks from this network today) or "full" (the book is full for today).
import { VERSION, fileName, fileOf, readMark } from "./mark.js";
import { solve } from "./pow.js";

const KEY = "guest";
const LATEST = "/guest/latest.json";
const NEWEST = 200;
const HASHES = 400; // for each step of the proof of work: about 3 ms on a phone
const TICKET_MIN = 2_200; // the store refuses a ticket that is younger than 2 s
const TICKET_MAX = 100 * 60_000; // and one that is older than 2 h
const PATIENCE = 8_000;
const WHY = { 429: "slow", 503: "full" }; // each other trouble is "away"

const rowToMark = ([id, art, name, text, day]) => {
  const mark = readMark({ v: VERSION, art, name, text });
  return mark && Number.isSafeInteger(id) && id > 0 ? { id, art, name: mark.name, text: mark.text, day: String(day).slice(0, 10) } : null;
};
const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10); // the store counts in UTC days
const same = (a, b) => a.art === b.art && a.name === b.name && a.text === b.text;

export function createGuestbook({
  store = "",
  fetch = globalThis.fetch.bind(globalThis),
  storage = globalThis.localStorage,
  now = Date.now,
  // A real timer: the proof of work gives the page time between two steps.
  pause = (ms = 0) => new Promise((done) => setTimeout(done, ms)),
} = {}) {
  let own = read();
  let known = new Map(); // id -> mark of any visitor
  let total = 0;
  let pass = null; // { start, solved }: solved is the promise of { ticket, nonce, at }
  const sending = new Set();

  function read() {
    try {
      const list = JSON.parse(storage.getItem(KEY) ?? "[]");
      return Array.isArray(list) ? list.filter((m) => m?.key && readMark({ v: VERSION, ...m })) : [];
    } catch {
      return []; // No storage, or not our JSON: the page works without a memory.
    }
  }
  function write() {
    try {
      storage.setItem(KEY, JSON.stringify(own));
    } catch {
      // A full or closed storage: the marks stay in memory for this visit.
    }
  }
  function change(key, values) {
    own = own.map((m) => (m.key === key ? { ...m, ...values } : m));
    write();
    return own.find((m) => m.key === key);
  }

  /** The JSON of an answer, or null for each kind of trouble. */
  async function ask(url, options) {
    try {
      const response = await fetch(url, { ...options, signal: AbortSignal.timeout(PATIENCE) });
      return { status: response.status, body: await response.json().catch(() => null) };
    } catch {
      return null;
    }
  }

  /** Keeps the good marks of an answer and gives them, or null when it is not a list of marks. */
  function take(answer) {
    if (answer?.status !== 200 || answer.body?.v !== VERSION || !Array.isArray(answer.body.marks)) return null;
    const marks = answer.body.marks.map((row) => (Array.isArray(row) ? rowToMark(row) : null)).filter(Boolean);
    for (const m of marks) known.set(m.id, m);
    total = Math.max(total, Number(answer.body.total) || 0, known.size);
    return marks;
  }

  /** Marks of this device that the lists show: the answer of the store was lost, or a person showed them. */
  function adopt() {
    for (const m of own) {
      if (m.state === "shown") continue;
      const found = m.id
        ? known.get(m.id)
        : m.sent && [...known.values()].find((k) => same(k, m) && !own.some((o) => o.id === k.id));
      if (found) change(m.key, { id: found.id, day: found.day, state: "shown", wait: null });
    }
  }

  async function load() {
    take(await ask(LATEST));
    const newest = Math.max(0, ...known.keys());
    if (store) take(await ask(`${store}/v1/marks?${newest ? `after=${newest}&limit=500` : `newest=${NEWEST}`}`));
    adopt();
    return { total, marks: [...known.values()].sort((a, b) => b.id - a.id) };
  }

  /** The marks of the file that holds this id, or null when it does not come. */
  const older = async (id) => take(await ask(`/guest/all/${fileName(fileOf(id))}`));

  async function newPass() {
    const answer = await ask(`${store}/v1/ticket`);
    const { ticket, bits } = answer?.body ?? {};
    if (answer?.status !== 200 || typeof ticket !== "string" || !(bits >= 0 && bits <= 24)) return null;
    const at = now();
    for (let from = 0; ; from += HASHES) {
      const nonce = solve(ticket, bits, from, HASHES);
      if (nonce >= 0) return { ticket, nonce, at };
      await pause();
    }
  }
  /** The promise of a solved ticket that the store still accepts. It gives null when there is no store. */
  function prepare() {
    if (!store) return Promise.resolve(null);
    if (!pass || now() - pass.start > TICKET_MAX) {
      const next = { start: now(), solved: newPass() };
      pass = next;
      next.solved.then((ready) => {
        if (!ready && pass === next) pass = null;
      });
    }
    return pass.solved;
  }
  /** Take the ticket away from the others: it works one time. */
  function claim() {
    const solved = prepare();
    pass = null;
    return solved;
  }

  async function send(mark) {
    if (sending.has(mark.key)) return own.find((m) => m.key === mark.key);
    sending.add(mark.key);
    try {
      for (let round = 0; round < 2; round++) {
        const ready = await claim();
        if (!ready) return change(mark.key, { wait: "away" });
        const early = TICKET_MIN - (now() - ready.at);
        if (early > 0) await pause(early);
        change(mark.key, { sent: true });
        const answer = await ask(`${store}/v1/marks`, {
          method: "POST",
          headers: { "Content-Type": "application/json" },
          body: JSON.stringify({ v: VERSION, art: mark.art, name: mark.name, text: mark.text, ticket: ready.ticket, nonce: ready.nonce }),
        });
        if (answer?.status === 201 && answer.body?.id) return change(mark.key, { id: answer.body.id, day: answer.body.day, state: answer.body.state === "shown" ? "shown" : "held", wait: null });
        if (answer?.status === 400) return change(mark.key, { state: "held", wait: null }); // The store never takes it: do not ask again.
        if (answer?.status !== 409) return change(mark.key, { wait: WHY[answer?.status] ?? "away", tried: dayOf(now()) });
      }
      return change(mark.key, { wait: "away" });
    } finally {
      sending.delete(mark.key);
    }
  }

  return {
    mine: () => own.map((m) => ({ ...m })),
    load,
    older,
    /** Get the ticket and solve it while the visitor paints. */
    prepare: async () => void (await prepare()),
    /** Keep a mark on this device and send it. Gives null when the mark has a fault. */
    async leave({ art, name = "", text = "" }) {
      const good = readMark({ v: VERSION, art, name, text });
      if (!good) return null;
      const at = now();
      const key = `${at.toString(36)}-${own.length}`;
      const mark = { key, id: null, art, name: good.name, text: good.text, day: dayOf(at), state: "waiting", wait: null };
      own = [...own, mark];
      write();
      return { ...(await send(mark)) };
    },
    /** Send the marks that wait. When the book was full, the next try is on the next day. */
    async flush() {
      for (const m of own) if (m.state === "waiting" && !(m.wait === "full" && m.tried === dayOf(now()))) await send(m);
    },
  };
}