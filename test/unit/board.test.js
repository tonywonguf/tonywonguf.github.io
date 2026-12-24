import { describe, it, expect } from "vitest";
import { COLUMNS, accept, addTask, answer, columnOf, createBoard, reject, tick } from "../../src/lib/board.js";

// An idle agent claims after 900 ms, and each criterion takes 1300 ms.
const CLAIM = 900;
const PART = 1300;
const board = (...tasks) => createBoard({ agents: ["ada"], tasks });
const col = (b, id = 1) => columnOf(b.tasks.find((t) => t.id === id));
const types = (b) => b.log.map((e) => e.type);

describe("columnOf", () => {
  it("done comes before a question, then review, then a claim, then ready", () => {
    const t = { accepted: true, ask: "?", review: true, agent: "ada" };
    expect(columnOf(t)).toBe("done");
    expect(columnOf({ ...t, accepted: false })).toBe("needs-you");
    expect(columnOf({ ...t, accepted: false, ask: null })).toBe("review");
    expect(columnOf({ agent: "ada" })).toBe("progress");
    expect(columnOf({})).toBe("ready");
  });
  it("COLUMNS has each column one time, in the order of the board", () => {
    expect(COLUMNS).toEqual(["ready", "progress", "needs-you", "review", "done"]);
  });
});

describe("a new board", () => {
  it("starts at time 0 with the tasks in ready and the agents idle", () => {
    const b = createBoard({ agents: ["ada", "bo"], tasks: [{ title: "one" }, { title: "two", parts: 3, ask: "Which?" }] });
    expect(b.now).toBe(0);
    expect(b.agents).toEqual([{ name: "ada", task: null, free: 0 }, { name: "bo", task: null, free: 0 }]);
    expect(b.tasks).toEqual([
      { id: 1, title: "one", parts: 2, done: 0, agent: null, ask: null, question: null, review: false, accepted: false, since: 0 },
      { id: 2, title: "two", parts: 3, done: 0, agent: null, ask: null, question: "Which?", review: false, accepted: false, since: 0 },
    ]);
    expect(b.log).toEqual([{ at: 0, type: "add", task: 1, agent: null }, { at: 0, type: "add", task: 2, agent: null }]);
  });
  it("works with no tasks", () => {
    expect(tick(createBoard({ agents: ["ada"] }), 5000).log).toEqual([]);
  });
});

describe("addTask", () => {
  it("makes one clean line of 48 characters at most", () => {
    const b = board();
    expect(addTask(b, { title: "  fix \n the\t bug " }).title).toBe("fix the bug");
    expect(addTask(b, { title: "x".repeat(48) }).title).toBe("x".repeat(48));
    expect(addTask(b, { title: "x".repeat(49) }).title).toBe("x".repeat(48));
    expect(addTask(b, { title: 42 }).title).toBe("42");
  });
  it("refuses an empty title and keeps the board as it was", () => {
    const b = board();
    expect(addTask(b, { title: " \n " })).toBe(null);
    expect(b.tasks).toEqual([]);
    expect(b.log).toEqual([]);
    expect(addTask(b, { title: "first" }).id).toBe(1);
  });
});

describe("from ready to done", () => {
  it("claim, tick, review and accept happen at their exact times", () => {
    const b = board({ title: "one" });
    tick(b, CLAIM - 1);
    expect(col(b)).toBe("ready");
    tick(b, 1);
    expect(col(b)).toBe("progress");
    expect(b.agents[0].task).toBe(1);
    tick(b, PART - 1);
    expect(b.tasks[0].done).toBe(0);
    tick(b, 1);
    expect(b.tasks[0].done).toBe(1);
    expect(col(b)).toBe("progress");
    tick(b, PART);
    expect(b.tasks[0].done).toBe(2);
    expect(col(b)).toBe("review");
    expect(b.agents[0]).toEqual({ name: "ada", task: null, free: CLAIM + 2 * PART });
    expect(accept(b, 1)).toBe(true);
    expect(col(b)).toBe("done");
    expect(b.log).toEqual([
      { at: 0, type: "add", task: 1, agent: null },
      { at: 900, type: "claim", task: 1, agent: "ada" },
      { at: 2200, type: "tick", task: 1, agent: "ada" },
      { at: 3500, type: "review", task: 1, agent: "ada" },
      { at: 3500, type: "accept", task: 1, agent: "ada" },
    ]);
  });
  it("two agents take two tasks, and a free agent waits before the next claim", () => {
    const b = createBoard({ agents: ["ada", "bo"], tasks: [{ title: "a", parts: 1 }, { title: "b", parts: 2 }, { title: "c" }] });
    tick(b, CLAIM);
    expect(b.tasks.map((t) => t.agent)).toEqual(["ada", "bo", null]);
    tick(b, PART);
    expect(col(b, 1)).toBe("review");
    tick(b, CLAIM - 50);
    expect(col(b, 3)).toBe("ready");
    tick(b, 50);
    expect(b.tasks[2].agent).toBe("ada");
  });
});

describe("a question", () => {
  const asked = () => tick(board({ title: "one", ask: "Which color?" }), CLAIM + 2 * PART);

  it("the agent asks before the last criterion and waits for the answer", () => {
    const b = asked();
    expect(col(b)).toBe("needs-you");
    expect(b.tasks[0].ask).toBe("Which color?");
    tick(b, 60000);
    expect(col(b)).toBe("needs-you");
    expect(b.tasks[0].done).toBe(1);
    expect(b.agents[0].task).toBe(1);
  });
  it("after the answer, the same agent does the last criterion and does not ask again", () => {
    const b = tick(asked(), 1000);
    expect(answer(b, 1, "blue")).toBe(true);
    expect(b.tasks[0].answer).toBe("blue");
    expect(col(b)).toBe("progress");
    tick(b, PART - 50);
    expect(col(b)).toBe("progress");
    tick(b, 50);
    expect(col(b)).toBe("review");
    expect(types(b)).toEqual(["add", "claim", "tick", "ask", "answer", "review"]);
    expect(b.log[4]).toEqual({ at: 4500, type: "answer", task: 1, agent: "ada" });
  });
  it("an answer to a task with no question, or to no task, changes nothing", () => {
    const b = tick(board({ title: "one" }), CLAIM);
    const before = structuredClone(b);
    expect(answer(b, 1, "blue")).toBe(false);
    expect(answer(b, 9, "blue")).toBe(false);
    expect(b).toEqual(before);
  });
});

describe("accept and reject", () => {
  const inReview = () => tick(board({ title: "one", parts: 3 }), CLAIM + 3 * PART);

  it("work goes back with its last criterion open, and an agent claims it again", () => {
    const b = tick(inReview(), 500);
    expect(reject(b, 1)).toBe(true);
    expect(b.tasks[0]).toMatchObject({ review: false, done: 2, agent: null, since: b.now });
    expect(col(b)).toBe("ready");
    expect(b.log.at(-1)).toEqual({ at: b.now, type: "reject", task: 1, agent: null });
    tick(b, CLAIM + PART);
    expect(col(b)).toBe("review");
    expect(types(b).slice(-3)).toEqual(["reject", "claim", "review"]);
  });
  it.each([["accept", accept], ["reject", reject]])("%s works only on a task in review", (_, act) => {
    const b = tick(board({ title: "one" }), CLAIM);
    const before = structuredClone(b);
    expect(act(b, 1)).toBe(false);
    expect(act(b, 9)).toBe(false);
    expect(b).toEqual(before);
    const done = inReview();
    accept(done, 1);
    expect(act(done, 1)).toBe(false);
    expect(col(done)).toBe("done");
  });
});

describe("tick", () => {
  const tasks = [{ title: "a", ask: "Which?" }, { title: "b", parts: 3 }, { title: "c", parts: 1 }];
  const start = () => createBoard({ agents: ["ada", "bo"], tasks });

  it("one long gap gives the same board as many short frames", () => {
    const long = tick(start(), 20000);
    const short = start();
    for (let i = 0; i < 2000; i++) tick(short, 10);
    expect(short).toEqual(long);
    expect(types(long)).toContain("ask");
  });
  it("the order of events is the same with the uneven frames of a real screen", () => {
    const long = tick(start(), 20000);
    const frames = start();
    while (frames.now < 20000) tick(frames, 16);
    expect(types(frames)).toEqual(types(long));
  });
  it("gives back the board and adds the exact time", () => {
    const b = board();
    expect(tick(b, 123)).toBe(b);
    expect(b.now).toBe(123);
    expect(tick(b, 0).now).toBe(123);
  });
  it("with no time, no agent moves", () => {
    const b = tick(board(), CLAIM);
    addTask(b, { title: "new" });
    expect(col(tick(b, 0))).toBe("ready");
    expect(col(tick(b, 1))).toBe("progress");
  });
});
