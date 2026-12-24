// Make server/guest/pictures.json from plain drawings that are not in the repository.
// Use: node scripts/guest-shapes.mjs FILE [OUT]
// A drawing has rows of "#" and "." with the same length, 12 by 8 or less, 8 cells or more. An
// empty line is between two drawings. One position is sufficient: the check also finds the shape
// when it is moved, turned or mirrored. The new list replaces the old list.
import { readFileSync, writeFileSync } from "node:fs";
import { fileURLToPath } from "node:url";
import { COLS, ROWS } from "../src/lib/mark.js";
import { shapeEntry } from "../server/guest/pictures.js";

const [file, out = fileURLToPath(new URL("../server/guest/pictures.json", import.meta.url))] = process.argv.slice(2);
if (!file) {
  console.error("Use: node scripts/guest-shapes.mjs FILE [OUT]");
  process.exit(2);
}
const drawings = readFileSync(file, "utf8").trim().split(/\n\s*\n/).map((drawing) => drawing.split("\n").map((row) => row.trim()));
const isGood = (rows) =>
  rows.length <= ROWS && rows[0].length <= COLS && rows.every((row) => /^[#.]+$/.test(row) && row.length === rows[0].length) &&
  rows.join("").replaceAll(".", "").length >= 8;
const wrong = drawings.findIndex((rows) => !isGood(rows));
if (wrong >= 0) {
  console.error(`Drawing ${wrong + 1} is wrong: use rows of "#" and "." with one length, 12 by 8 or less, 8 cells or more`);
  process.exit(1);
}
writeFileSync(out, `[\n${drawings.map((rows) => JSON.stringify(shapeEntry(rows))).join(",\n")}\n]\n`);
console.info(`${drawings.length} shapes`);
