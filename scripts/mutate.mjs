// Mutation run for the logic files: each mutant is one small fault, and the unit tests must fail on it.
// Usage: node scripts/mutate.mjs FILE...            files of src/lib
//        node scripts/mutate.mjs --base origin/main  the files of src/lib that changed since that commit
// Options: --max 120 (mutants), --workers 4, --limit 360 (seconds for the full run)
// The tests run on scratch copies. The files of this folder do not change.
// A survivor that does the same as the original code goes into test/mutants-allowed.json with a reason.
import { execFileSync, spawn } from "node:child_process";
import { copyFileSync, existsSync, mkdirSync, mkdtempSync, readFileSync, readdirSync, rmSync, symlinkSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { dirname, join, relative, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { parseArgs } from "node:util";
import { parseAst } from "vite";

const GATE = 80;
const ALLOWED = "test/mutants-allowed.json";
const TESTS = "test/unit";

const SWAP = {
  "<": "<=", "<=": "<", ">": ">=", ">=": ">", "===": "!==", "!==": "===", "==": "!=", "!=": "==",
  "+": "-", "-": "+", "*": "/", "/": "*", "%": "*", "&&": "||", "||": "&&", "??": "&&",
  "+=": "-=", "-=": "+=", "*=": "/=", "/=": "*=", "++": "--", "--": "++",
};

const print = (s) => process.stdout.write(`${s}\n`);
const isTest = (n, key) => key === "test" && ["IfStatement", "ConditionalExpression", "WhileStatement"].includes(n.type);
const PLAIN = ["Identifier", "MemberExpression", "CallExpression", "ChainExpression"];

/** All mutants of one source text: { start, end, text } replaces that part of the source. */
export function mutantsOf(src) {
  const out = [];
  const put = (start, end, text) => out.push({ start, end, text });
  const swapBetween = (from, to, op) => {
    const at = src.indexOf(op, from);
    if (SWAP[op] && at >= 0 && at < to) put(at, at + op.length, SWAP[op]);
  };
  const visit = (n, parent, key) => {
    if (n.type === "ImportDeclaration") return;
    if (["BinaryExpression", "LogicalExpression", "AssignmentExpression"].includes(n.type)) {
      swapBetween(n.left.end, n.right.start, n.operator);
    }
    if (n.type === "UpdateExpression") swapBetween(n.prefix ? n.start : n.argument.end, n.end, n.operator);
    if (n.type === "UnaryExpression" && n.operator === "!") put(n.start, n.start + 1, "");
    if (parent && isTest(parent, key) && PLAIN.includes(n.type)) put(n.start, n.end, `!(${src.slice(n.start, n.end)})`);
    if (n.type === "Literal" && typeof n.value === "boolean") put(n.start, n.end, String(!n.value));
    if (n.type === "Literal" && typeof n.value === "number" && !(parent.type === "Property" && key === "key")) {
      put(n.start, n.end, String(n.value + 1));
      put(n.start, n.end, n.value === 0 ? "(-1)" : String(n.value - 1));
    }
    if (n.type === "ExpressionStatement" && ["CallExpression", "ChainExpression"].includes(n.expression.type)) put(n.start, n.end, ";");
    if (n.type === "ReturnStatement" && n.argument) put(n.start, n.end, "return;");
    if (n.type === "ArrowFunctionExpression" && n.body.type !== "BlockStatement") {
      const from = src.indexOf("=>", n.params.at(-1)?.end ?? n.start) + 2;
      put(from, n.end, " undefined");
    }
    for (const [k, v] of Object.entries(n)) {
      for (const c of Array.isArray(v) ? v : [v]) if (c && typeof c.type === "string") visit(c, n, k);
    }
  };
  visit(parseAst(src), null, null);

  const flat = (s) => s.replace(/\s+/g, " ").trim();
  return out.sort((a, b) => a.start - b.start).flatMap((m) => {
    const code = src.slice(0, m.start) + m.text + src.slice(m.end);
    try {
      parseAst(code);
    } catch (e) {
      // `a ?? b || c` needs brackets, so some swaps do not parse. They are no mutants.
      if (e instanceof Error) return [];
      throw e;
    }
    const from = src.lastIndexOf("\n", m.start - 1) + 1;
    const next = src.indexOf("\n", m.end);
    const to = next < 0 ? src.length : next;
    return [{
      code,
      at: src.slice(0, m.start).split("\n").length,
      line: flat(src.slice(from, to)),
      change: flat(src.slice(from, m.start) + m.text + src.slice(m.end, to)),
    }];
  });
}

/** At most max mutants, the same share for each file, at even distances in each file. */
export function pick(lists, max) {
  const order = [...lists].sort((a, b) => a.length - b.length);
  let left = max;
  const chosen = order.map((list, i) => {
    const n = Math.min(list.length, Math.floor(left / (order.length - i)));
    left -= n;
    return Array.from({ length: n }, (_, k) => list[Math.floor((k * list.length) / n)]);
  });
  // One of each file in turn, so a run that meets its time limit has seen all files.
  return Array.from({ length: Math.max(0, ...chosen.map((c) => c.length)) }, (_, k) => chosen.flatMap((c) => (k < c.length ? [c[k]] : []))).flat();
}

const testsOf = (file) =>
  readdirSync(TESTS)
    .filter((f) => f.endsWith(".test.js"))
    .map((f) => join(TESTS, f))
    .filter((f) => [...readFileSync(f, "utf8").matchAll(/(?:from|import\()\s*["'](\.[^"']+)["']/g)].some(([, to]) => resolve(dirname(f), to) === resolve(file)));

/** Copies the files of this folder to dir, with a link to node_modules. */
export function scratchCopy(dir) {
  const files = execFileSync("git", ["ls-files", "-co", "--exclude-standard"], { encoding: "utf8" }).split("\n").filter((f) => f && existsSync(f));
  for (const f of files) {
    mkdirSync(join(dir, dirname(f)), { recursive: true });
    copyFileSync(f, join(dir, f));
  }
  symlinkSync(resolve("node_modules"), join(dir, "node_modules"));
}

/** Resolves to "passed", "failed" or "timeout". */
function runTests(dir, tests, ms) {
  const flags = ["--bail=1", "--pool=forks", "--maxWorkers=1", "--no-cache", "--fsModuleCache=false", "--configLoader=runner", "--reporter=dot"];
  return new Promise((done, fail) => {
    const p = spawn(process.execPath, ["node_modules/vitest/vitest.mjs", "run", ...flags, ...tests], {
      cwd: dir,
      detached: true,
      stdio: ["ignore", "pipe", "pipe"],
      // A mutant can fill an array without end. The small heap stops it early. The limit works only
      // in a process, not in a worker thread, so the pool is "forks".
      env: { ...process.env, NODE_OPTIONS: "--max-old-space-size=400" },
    });
    let late = false;
    let log = "";
    for (const s of [p.stdout, p.stderr]) s.on("data", (d) => (log = (log + d).slice(-3000)));
    // ast-grep-ignore: js-no-settimeout -- the time limit of one test run
    const timer = setTimeout(() => {
      late = true;
      process.kill(-p.pid, "SIGKILL");
    }, ms);
    p.on("error", fail);
    p.on("close", (code) => {
      clearTimeout(timer);
      done({ status: late ? "timeout" : code === 0 ? "passed" : "failed", log });
    });
  });
}

async function main() {
  const { values, positionals } = parseArgs({
    allowPositionals: true,
    options: { base: { type: "string" }, max: { type: "string", default: "120" }, workers: { type: "string", default: "4" }, limit: { type: "string", default: "360" } },
  });
  const end = Date.now() + Number(values.limit) * 1000;
  const changed = values.base
    ? execFileSync("git", ["diff", "--name-only", "--diff-filter=d", `${values.base}...HEAD`, "--", "src/lib"], { encoding: "utf8" }).split("\n").filter((f) => f.endsWith(".js"))
    : [];
  const files = [...new Set([...positionals.map((f) => relative(".", resolve(f))), ...changed])];
  if (!files.length) {
    if (!values.base) throw new Error("give the files, or --base COMMIT");
    return print("No file of src/lib changed. There is nothing to mutate.");
  }

  const root = mkdtempSync(join(tmpdir(), "mutate-"));
  process.on("exit", () => rmSync(root, { recursive: true, force: true }));
  for (const signal of ["SIGINT", "SIGTERM"]) process.on(signal, () => process.exit(130));

  const dirs = Array.from({ length: Number(values.workers) }, (_, i) => join(root, String(i)));
  for (const d of dirs) scratchCopy(d);

  const info = new Map();
  for (const file of files) {
    const tests = testsOf(file);
    const t0 = Date.now();
    const clean = tests.length ? await runTests(dirs[0], tests, 120000) : null;
    if (clean && clean.status !== "passed") throw new Error(`the tests of ${file} fail without a mutant (${clean.status}):\n${clean.log}`);
    const ms = Date.now() - t0;
    const all = mutantsOf(readFileSync(file, "utf8")).map((m) => ({ ...m, file }));
    info.set(file, { tests, ms, all });
    print(`${file}: ${all.length} mutants, ${tests.length ? `${tests.join(" ")} (${(ms / 1000).toFixed(1)} s)` : "NO TEST FILE imports it, so each mutant survives"}`);
  }

  const chosen = pick([...info.values()].map((i) => i.all), Number(values.max));
  const queue = [...chosen];
  const worker = async (dir) => {
    for (let m = queue.shift(); m; m = queue.shift()) {
      const { tests, ms } = info.get(m.file);
      const limit = Math.min(Math.max(10000, ms * 4), end - Date.now());
      if (limit <= 0) return;
      writeFileSync(join(dir, m.file), m.code);
      const { status } = tests.length ? await runTests(dir, tests, limit) : { status: "passed" };
      copyFileSync(m.file, join(dir, m.file));
      // The end of the full run cut this one short, so it says nothing about the tests.
      if (status === "timeout" && Date.now() >= end) return;
      m.status = status;
    }
  };
  await Promise.all(dirs.map(worker));

  const allowed = existsSync(ALLOWED) ? JSON.parse(readFileSync(ALLOWED, "utf8")) : [];
  const same = (a, m) => a.file === m.file && a.line === m.line && a.change === m.change;
  const ran = chosen.filter((m) => m.status);
  const alive = ran.filter((m) => m.status === "passed");
  const open = alive.filter((m) => !allowed.some((a) => a.reason && same(a, m)));
  const scoreOf = (list, survivors) => (list.length ? (100 * (list.length - survivors.length)) / list.length : 0);

  print("");
  for (const file of files) {
    const of = (list) => list.filter((m) => m.file === file);
    const n = of(ran).length;
    print(`${file}: ${scoreOf(of(ran), of(open)).toFixed(1)} percent (${n} run, ${n - of(alive).length} killed, ${of(alive).length - of(open).length} triaged, ${of(open).length} open)`);
  }
  for (const m of open) print(`\nSURVIVED ${m.file}:${m.at}\n  line:   ${m.line}\n  change: ${m.change}`);
  for (const a of allowed) {
    if (info.has(a.file) && !info.get(a.file).all.some((m) => same(a, m))) print(`\nOLD ENTRY in ${ALLOWED}, no mutant matches it: ${a.file}: ${a.change}`);
  }

  const score = scoreOf(ran, open);
  if (ran.length < chosen.length) print(`\nThe time limit came first: ${chosen.length - ran.length} of ${chosen.length} mutants did not run.`);
  print(`\nScore: ${score.toFixed(1)} percent of ${ran.length} mutants (gate: ${GATE})`);
  if (score < GATE || ran.length < chosen.length / 2) process.exitCode = 1;
}

if (process.argv[1] === fileURLToPath(import.meta.url)) await main();
