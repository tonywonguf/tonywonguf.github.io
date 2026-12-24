// The command of the owner for the guest book. Nothing here deletes a mark.
import { existsSync, mkdirSync, readFileSync, writeFileSync } from "node:fs";
import { join } from "node:path";
import { parseArgs } from "node:util";
import { COLS, decodeArt } from "../src/lib/mark.js";
import { openD1 } from "../server/guest/dev.mjs";
import { backUp, hideMark, newestMarks, restore, showMark, usageToday } from "../server/guest/owner.js";
import { DAY_MAX } from "../server/guest/rates.js";
import { neuronsOf } from "../server/guest/guard.js";
import { RECORDED } from "../server/guest/recorded.js";
import { openAccount } from "./guest-account.mjs";

const USE = `Use: node scripts/guest.mjs COMMAND [--env production|preview]
  list [--limit 20]            the newest marks
  held [--limit 20]            the newest marks that wait for you
  show ID                      show a mark. A mark with words needs the good answer of both models first
  hide ID [WHY]                take a mark off the page
  backup DIR                   write all tables except salts to one file with the date
  restore FILE --to preview    write a backup into the empty test database, never into production
  stats                        posts and tokens of today
--local FILE uses a database file on this computer and no account. restore makes the file.
--judge NAME is the recorded answers of the models for --local: ${Object.keys(RECORDED).join(", ")}.
In all other cases, set CLOUDFLARE_ACCOUNT_ID and CLOUDFLARE_API_TOKEN (D1: edit, Workers AI: read).`;

const DATABASES = { production: "tile-marks", preview: "tile-marks-test" };
const ARGUMENTS = { list: [0, 0], held: [0, 0], show: [1, 1], hide: [1, Infinity], backup: [1, 1], restore: [1, 1], stats: [0, 0] };
const INKS = ["· ", "██", "▒▒", "░░"];

class WrongUse extends Error {}
const need = (good, message) => {
  if (!good) throw new WrongUse(message);
};

function readArguments() {
  const text = { type: "string" };
  const { values, positionals } = parseArgs({ allowPositionals: true, options: { env: text, local: text, judge: text, to: text, limit: text } });
  const [command, ...rest] = positionals;
  need(Object.hasOwn(ARGUMENTS, command ?? ""), "Give a command");
  const [least, most] = ARGUMENTS[command];
  need(rest.length >= least && rest.length <= most, `${command}: wrong number of words`);
  const { env, local, judge, to, limit = "20" } = values;
  need(/^[1-9]\d{0,5}$/.test(limit), "--limit is a number from 1");
  if (command === "show" || command === "hide") need(/^[1-9]\d{0,14}$/.test(rest[0]), "ID is a number from 1");
  if (command === "restore") need(!env && (local ? !to : to === "preview"), "restore writes only to the test database (--to preview) or to a file (--local FILE)");
  else need(!to, "--to is only for restore");
  need(!env || (!local && Object.hasOwn(DATABASES, env)), "--env is production or preview, and not with --local");
  need(!judge || (local && Object.hasOwn(RECORDED, judge)), "--judge is one of the recorded answers, and only with --local");
  need(!local || command === "restore" || existsSync(local), `There is no file ${local}`);
  return { command, rest, local, judge, limit: Number(limit), env: to ?? env ?? "production" };
}

async function openStore({ local, judge = "safe", env }) {
  if (local) return { name: "local", DB: openD1(local), AI: { run: RECORDED[judge] } };
  const account = openAccount(process.env);
  return { name: DATABASES[env], DB: await account.database(DATABASES[env]), AI: account };
}

function printMark({ id, day, state, why, name, text, art }) {
  const cells = [...decodeArt(art)].map((ink) => INKS[ink]).join("");
  const rows = cells.match(new RegExp(`.{${COLS * 2}}`, "gu"));
  const reason = why && state !== "shown" ? ` (${why})` : "";
  console.info([`#${id}  ${day}  ${state}${reason}  name ${JSON.stringify(name)}  text ${JSON.stringify(text)}`, ...rows, ""].join("\n"));
}

const list = (state) => async (store, { limit }) => {
  const marks = await newestMarks(store.DB, { state, limit });
  marks.forEach(printMark);
  console.info(`${marks.length} marks${marks.length === limit ? ", use --limit for more" : ""}`);
};

const COMMANDS = {
  list: list(""),
  held: list("held"),
  async show(store, { rest: [id] }) {
    const result = await showMark(store, id);
    if (result === "missing") throw new Error(`There is no mark ${id}`);
    if (result !== "shown") throw new Error(`The models do not release mark ${id} (${result}), so its state stays the same`);
    console.info(`Mark ${id} is shown`);
  },
  async hide(store, { rest: [id, ...why] }) {
    if (!(await hideMark(store.DB, id, why.join(" ") || "owner"))) throw new Error(`There is no mark ${id}`);
    console.info(`Mark ${id} is hidden`);
  },
  async backup(store, { rest: [dir] }) {
    const backup = await backUp(store.DB);
    const file = join(dir, `${store.name}-${backup.day}.json`);
    mkdirSync(dir, { recursive: true, mode: 0o700 });
    // "wx": a backup never replaces a different one.
    try {
      writeFileSync(file, JSON.stringify(backup), { flag: "wx", mode: 0o600 });
    } catch (error) {
      throw error.code === "EEXIST" ? new Error(`There is a backup of today: ${file}`) : error;
    }
    console.info(`${backup.tables.marks.length} marks in ${file}`);
  },
  async restore(store, { rest: [file] }) {
    console.info(`${await restore(store.DB, JSON.parse(readFileSync(file, "utf8")))} marks restored, all rows are equal`);
  },
  async stats(store) {
    const now = await usageToday(store.DB);
    console.info(`${now.day}: ${now.posts} of ${DAY_MAX} posts, about ${Math.round(neuronsOf(now))} of 10000 neurons
First model: ${now.checks} checks, ${now.prompt_tokens} input tokens (${now.most} in the largest check), ${now.completion_tokens} output tokens
Second model: ${now.second_checks} checks, ${now.second_prompt_tokens} input tokens, ${now.second_completion_tokens} output tokens`);
  },
};

try {
  const options = readArguments();
  const store = await openStore(options);
  console.error(`Store: ${store.name}`);
  await COMMANDS[options.command](store, options);
} catch (error) {
  const wrongUse = error instanceof WrongUse || error.code?.startsWith?.("ERR_PARSE_ARGS");
  console.error(wrongUse ? `${error.message}\n${USE}` : error.message);
  process.exitCode = wrongUse ? 2 : 1;
}
