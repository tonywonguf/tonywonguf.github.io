// The bearcat frames must match the copies that were reviewed in the browser.
// After a change that you reviewed, write new copies with:
//   UPDATE_SNAPSHOT=1 npm test
import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile, writeFile } from "node:fs/promises";
import { bearcat } from "../src/art.mjs";

// The stage uses these steps: breath in thirds, the sway in thirds, the z in twelfths.
const cases = [
  [0, 0, 0, -1],
  [1, 0, 0, 0],
  [1 / 3, 0, -1, 0.5],
  [2 / 3, 1, 1, -1],
  [0, 0, 1 / 3, 11 / 12],
  [1, 1, -2 / 3, 0.25],
];
const frames = Object.fromEntries(
  cases.map((c) => [c.join(","), bearcat(...c)]),
);

test("the bearcat frames match the reviewed copies", async () => {
  const file = new URL("fixtures/bearcat-frames.json", import.meta.url);
  if (process.env.UPDATE_SNAPSHOT)
    await writeFile(file, JSON.stringify(frames, null, 1) + "\n");
  assert.deepEqual(frames, JSON.parse(await readFile(file, "utf8")));
});
