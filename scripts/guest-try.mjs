// Send one mark to a store, as the page does it: ticket, proof of work, 2 seconds, POST.
// Use: node scripts/guest-try.mjs API [--name NAME] [--text TEXT] [--origin ORIGIN]
// The drawing is different for each call. The mark stays, so use it with the test database.
import { setTimeout as sleep } from "node:timers/promises";
import { parseArgs } from "node:util";
import { CELLS, VERSION, encodeArt } from "../src/lib/mark.js";
import { solve } from "../src/lib/pow.js";

const { values, positionals } = parseArgs({
  allowPositionals: true,
  options: { name: { type: "string", default: "" }, text: { type: "string", default: "" }, origin: { type: "string", default: "http://127.0.0.1:4321" } },
});
const [api] = positionals;
if (!api) {
  console.error("Use: node scripts/guest-try.mjs API [--name NAME] [--text TEXT] [--origin ORIGIN]");
  process.exit(2);
}
const headers = { Origin: values.origin, "Content-Type": "application/json" };
const first = await fetch(`${api}/v1/ticket`, { headers });
if (!first.ok) {
  console.error(`ticket: ${first.status} ${await first.text()}`);
  process.exit(1);
}
const { ticket, bits } = await first.json();
const nonce = solve(ticket, bits, 0, 2 ** 26);
await sleep(2100); // a ticket works after 2 seconds
const art = encodeArt(Uint8Array.from({ length: CELLS }, () => Math.floor(Math.random() * 4)));
const body = JSON.stringify({ v: VERSION, art, name: values.name, text: values.text, ticket, nonce });
const answer = await fetch(`${api}/v1/marks`, { method: "POST", headers, body });
console.info(answer.status, await answer.text());
process.exitCode = answer.ok ? 0 : 1;
