// The pure parts of the guest book: the format, tickets, pictures and rate rules.
import { describe, expect, it } from "vitest";
import { spawnSync } from "node:child_process";
import { createHmac } from "node:crypto";
import { mkdtempSync, readFileSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { CELLS, COLS, MASK, ROWS, canPaint, cleanName, decodeArt, encodeArt, readMark, textFault, tidyText } from "../../src/lib/mark.js";
import { hasListedShape, pictureKey, readShapes, shapeEntry } from "../../server/guest/pictures.js";
import { dayBefore, dayOf, firstSlot, networkOf, slotOf } from "../../server/guest/rates.js";
import { samples } from "../../server/guest/samples.js";
import { makeTicket, randomText, readTicket, sign } from "../../server/guest/ticket.js";

/** A drawing from rows of text at a position: "." empty, 1 to 3 the inks. */
function draw(rows, left = 0, top = 0) {
  const cells = new Uint8Array(CELLS);
  rows.forEach((row, y) => [...row].forEach((c, x) => (cells[(top + y) * COLS + left + x] = c === "." ? 0 : Number(c))));
  return cells;
}

describe("format", () => {
  const cells = Uint8Array.from({ length: CELLS }, (_, i) => (i * 7 + (i >> 3)) % 4);
  const art = encodeArt(cells);

  it("keeps each cell in 32 characters, first cell in the highest bits", () => {
    expect(art).toHaveLength(32);
    expect(decodeArt(art)).toEqual(cells);
    const bytes = Buffer.from(art, "base64url");
    expect(bytes).toHaveLength(24);
    cells.forEach((ink, i) => expect((bytes[i >> 2] >> (6 - (i % 4) * 2)) & 3).toBe(ink));
  });
  it("refuses a drawing with a wrong size or a wrong sign", () => {
    expect(() => encodeArt([1, 2, 3])).toThrow("96 cells");
    for (const bad of ["", art.slice(1), art + "A", art.slice(1) + "+", art.slice(1) + "=", null, 5, [art]]) expect(decodeArt(bad)).toBeNull();
  });
  it("has a mask of 8 rows and 12 columns", () => {
    expect(MASK).toHaveLength(ROWS);
    for (const row of MASK) expect(row).toMatch(/^[#.]{12}$/);
    for (let i = 0; i < CELLS; i++) expect(canPaint(i)).toBe(MASK[Math.floor(i / 12)][i % 12] === "#");
  });
  it.each([["tony", "tony"], ["  Mei -  Ling ", "Mei - Ling"], ["Jose\u0301", "José"], ["O'Neil", "O'Neil"], ["", ""], ["Maximilian W", "Maximilian W"], ["ÿÀ", "ÿÀ"]])(
    "cleans the name %j", (raw, name) => expect(cleanName(raw)).toBe(name));
  it.each([["Maximilian Wx"], ["a.b"], ["a/b"], ["a@b"], ["<b>"], ["a×b"], ["a÷b"], ["Łukasz"], ["名"], ["🐟"], [5], [null]])(
    "refuses the name %j", (raw) => expect(cleanName(raw)).toBeNull());

  it("tidies a text", () => {
    expect(tidyText("  a \u00a0  b ")).toBe("a b");
    expect(tidyText("\u201cIt\u2019s\u201d \u2018a\u2019 \u2013 b \u2014 c")).toBe(`"It's" 'a' - b - c`);
    expect(tidyText("ｆｕｌｌ e\u0301 ①")).toBe("full é 1");
  });
  it.each(["", "a".repeat(80), "é".repeat(80), "¡Hola! ¿Qué tal?", "नमस्ते दुनिया", "สวัสดี", "ที่นี่", "안녕", "a. b", "Well... ok", "v2.0", "12345678", "1 (2) 3-4.5 678", "50% + 1 * 2 & more; (x): 'y' \"z\""])(
    "permits the text %j", (text) => expect(textFault(text)).toBeNull());
  it.each([
    ["LONG", "a".repeat(81)],
    ...["a@b", "a/b", "a\\b", "<b>", "{a}", "[a]", "a=b", "a_b", "#a", "$5", "a\nb", "a\tb", "a\u200bb", "a\u202eb", "\u3164", "a\u115fb", "x\u0335", "a\u0315\u0315", "ก็็็็", "🐟", "a|b", "`a`", "^", "~"].map((text) => ["SIGN", text]),
    ["LINK", "name.com"], ["LINK", "see a.bc"], ["LINK", "www example"], ["LINK", "WWW"], ["LINK", "1.co"],
    ["NUMBER", "123456789"], ["NUMBER", "(555) 010-9999"], ["NUMBER", "5.5.5.0.1.0.9.9.9"], ["NUMBER", "tel 5 5 5 0 1 0 9 9 9 ok"],
  ])("gives %s for the text %j", (fault, text) => expect(textFault(text)).toBe(fault));

  it("reads a mark and leaves other fields out", () => {
    expect(readMark({ v: 1, art, name: " a ", text: " b  c ", extra: 1 })).toEqual({ v: 1, art, name: "a", text: "b c" });
    expect(readMark({ v: 1, art })).toEqual({ v: 1, art, name: "", text: "" });
  });
  it("refuses a wrong version, name or text, and fewer than 3 cells", () => {
    for (const bad of [null, undefined, "x", [], { v: 2, art }, { v: "1", art }, { v: 1 }, { v: 1, art, name: "a.b" }, { v: 1, art, text: "a@b" }, { v: 1, art, text: 5 }, { v: 1, art, text: ["a"] }, { v: 1, art, name: 0 }, { v: 1, art, name: false }, { v: 1, art, text: 0 }, { v: 1, art, text: false }])
      expect(readMark(bad)).toBeNull();
    expect(readMark({ v: 1, art: encodeArt(draw(["12"])) })).toBeNull();
    expect(readMark({ v: 1, art: encodeArt(draw(["123"])) })).not.toBeNull();
  });
});

describe("tickets", () => {
  const key = "k".repeat(32);
  const now = Date.UTC(2026, 11, 24, 12);
  const HOURS_2 = 2 * 60 * 60 * 1000;

  it("is valid from 2 seconds to 2 hours after its start", async () => {
    const ticket = await makeTicket(key, now);
    const read = async (age) => (await readTicket(key, ticket, now + age)) !== null;
    expect([await read(-1), await read(0), await read(1999), await read(2000)]).toEqual([false, false, false, true]);
    expect([await read(HOURS_2), await read(HOURS_2 + 1)]).toEqual([true, false]);
  });
  it("gives the random id and the end", async () => {
    const [one, two] = [await makeTicket(key, now), await makeTicket(key, now)];
    const read = await readTicket(key, one, now + 5000);
    expect(read).toEqual({ id: one.split(".")[1], ends: now + HOURS_2 });
    expect(read.id).toHaveLength(22);
    expect(two.split(".")[1]).not.toBe(read.id);
  });
  it("refuses each change of the ticket and a different key", async () => {
    const ticket = await makeTicket(key, now);
    const [start, id, signature] = ticket.split(".");
    const later = (parseInt(start, 36) + 1).toString(36);
    const swap = (text) => (text[0] === "A" ? "B" : "A") + text.slice(1);
    const forged = ["", "a.b.c", `${start}.${id}`, `${later}.${id}.${signature}`, `${start}.${swap(id)}.${signature}`, `${start}.${id}.${swap(signature)}`, `x ${ticket}`, `${ticket}.x`];
    for (const text of forged) expect(await readTicket(key, text, now + 5000)).toBeNull();
    expect(await readTicket("j".repeat(32), ticket, now + 5000)).toBeNull();
    expect(await readTicket(key, ticket, now + 5000)).not.toBeNull();
  });
  it("stops when the key is missing or short", async () => {
    for (const bad of [undefined, "", "k".repeat(31)]) await expect(makeTicket(bad, now)).rejects.toThrow("32 characters");
  });
  it("signs with HMAC-SHA-256 and writes base64url", async () => {
    for (let i = 0; i < 20; i++) expect(await sign(key, `text ${i}`)).toBe(createHmac("sha256", key).update(`text ${i}`).digest("base64url"));
    expect(randomText(16)).toMatch(/^[\w-]{22}$/);
  });
});

describe("the key of a picture", () => {
  // No turn and no mirror of this shape is the same as the shape.
  const shape = ["1...", "11.2", "1111"];
  const all = [
    draw(shape), draw(shape, 8, 5), draw(["...1", "2.11", "1111"], 3, 1), draw(["1111", "11.2", "1..."], 2, 2), draw(["1111", "2.11", "...1"], 5, 4),
    draw(["111", "11.", "1..", "12."], 1, 1), draw(["111", ".11", "..1", ".21"], 9, 0), draw(["12.", "1..", "11.", "111"], 0, 4), draw([".21", "..1", ".11", "111"], 4, 2),
  ];
  it("is the same for each position, turn and mirror", () => {
    expect(new Set(all.map(pictureKey)).size).toBe(1);
    expect(pictureKey(all[0])).toMatch(/^[0-9a-f]{12}$/);
  });
  it("is different for a different shape or ink", () => {
    const others = [draw(["1...", "11.1", "1111"]), draw(["1...", "11.3", "1111"]), draw(["1..1", "11.2", "111."]), draw(["1...", "11..", "1111"])];
    expect(new Set([all[0], ...others].map(pictureKey)).size).toBe(5);
  });
});

describe("blocked shapes", () => {
  const F = ["11111", "1....", "111..", "1....", "1...."];
  const list = readShapes([shapeEntry(F.map((row) => row.replaceAll("1", "#")))]);
  const found = (rows, left, top) => hasListedShape(draw(rows, left, top), list);
  const turn = (rows) => [...rows[0]].map((_, x) => rows.map((row) => row[x]).reverse().join(""));
  const mirror = (rows) => rows.map((row) => [...row].reverse().join(""));

  it("are found in each position, turn, mirror and ink", () => {
    for (let top = 0; top <= 3; top++) for (let left = 0; left <= 7; left++) expect(found(F, left, top)).toBe(true);
    let rows = F;
    for (let i = 0; i < 4; i++) {
      expect(found(rows, 3, 2)).toBe(true);
      expect(found(mirror(rows), 6, 0)).toBe(true);
      rows = turn(rows);
    }
    expect(found(F.map((row) => row.replaceAll("1", "3")), 0, 0)).toBe(true);
    expect(found(["12312", "1....", "231..", "1....", "2...."], 0, 0)).toBe(true);
  });
  it("are found with one or two cells changed, but not with three", () => {
    expect(found(["11111", "1....", "111..", "1....", "....."], 2, 1)).toBe(true);
    expect(found(["11111.", "1....1", "111...", "1.....", "1....."], 2, 1)).toBe(true);
    expect(found(["11111", "1...1", "1.1..", "1....", "1...."], 2, 1)).toBe(true);
    expect(found(["11111", "1...1", "1.1..", "1....", "11..."], 2, 1)).toBe(false);
    expect(found(["11111", "1....", "1....", "1....", "....."], 2, 1)).toBe(false);
  });
  it("are found next to other things, on a painted ground and as a hole", () => {
    expect(found(["11111..22222", "1.......2222", "111......222", "1.......2222", "1......22222"], 0, 0)).toBe(true);
    const on = (ground, ink) => draw(F, 4, 1).map((c) => (c ? ink : ground));
    expect(hasListedShape(on(2, 1), list)).toBe(true);
    expect(hasListedShape(on(2, 0), list)).toBe(true);
    expect(hasListedShape(on(2, 2), list)).toBe(false);
  });
  it("need only one empty row below them", () => {
    expect(found([...F, ".....", "11111"], 3, 0)).toBe(true);
  });
  it("are not found when the edge of the drawing cuts them", () => {
    expect(found(F.slice(0, 4), 3, 4)).toBe(false);
    expect(found(["1111", "1...", "111.", "1...", "1..."], 8, 1)).toBe(false);
  });
  it("need an empty edge, and an empty list has none", () => {
    expect(found(["1111111", "11....1", "11111.1", "11....1", "11....1"], 0, 0)).toBe(false);
    expect(hasListedShape(draw(F), readShapes([]))).toBe(false);
  });
  it("can be as large as the drawing", () => {
    const rows = ["#..........#", "............", "#####.......", "............", "....########", "............", ".#..........", "#..........#"];
    const wide = readShapes([shapeEntry(rows)]);
    expect(hasListedShape(draw(rows.map((row) => row.replaceAll("#", "1"))), wide)).toBe(true);
    expect(hasListedShape(draw(rows.map((row) => row.replaceAll("#", "2")).reverse()), wide)).toBe(true);
  });
  it("let normal drawings pass", () => {
    const real = readShapes(JSON.parse(readFileSync("server/guest/pictures.json", "utf8")));
    expect(real.length).toBeGreaterThan(20);
    const arts = [...new Set(samples(1500).map((mark) => mark.art))];
    expect(arts.filter((art) => hasListedShape(decodeArt(art), real)).length).toBeLessThan(arts.length / 100);
  });
  it("come from plain drawings that are not in the repository", () => {
    const dir = mkdtempSync(join(tmpdir(), "guest-shapes-"));
    const [file, out] = [join(dir, "shapes.txt"), join(dir, "shapes.json")];
    const run = (...args) => spawnSync(process.execPath, ["scripts/guest-shapes.mjs", ...args], { encoding: "utf8" });
    writeFileSync(file, "##.#\n####\n#..#\n\n########\n");
    expect(run(file, out).status).toBe(0);
    expect(JSON.parse(readFileSync(out, "utf8"))).toEqual([[4, 11, 15, 9], [8, 255]]);
    for (const bad of ["####\n###\n####", "#######", "#############", "####xx##", Array(9).fill("##").join("\n")]) {
      writeFileSync(file, `########\n\n${bad}\n`);
      expect(run(file, out)).toMatchObject({ status: 1, stderr: expect.stringContaining("Drawing 2") });
    }
    expect(run().status).toBe(2);
  });
});

describe("rate rules", () => {
  it("uses the UTC date", () => {
    const late = Date.parse("2026-12-31T23:59:59.999Z");
    expect([dayOf(late), dayBefore(late), dayOf(late + 1), dayBefore(late + 1)]).toEqual(["2026-12-31", "2026-12-30", "2027-01-01", "2026-12-31"]);
  });
  it("counts the last hour in steps of 10 minutes", () => {
    const now = Date.parse("2026-12-24T12:05:00Z");
    const counts = (minutes) => slotOf(now - minutes * 60_000) >= firstSlot(now);
    expect([counts(0), counts(60), counts(65), counts(66)]).toEqual([true, true, true, false]);
  });
  it.each([
    ["203.0.113.5", "203.0.113.5"], ["::ffff:203.0.113.5", "203.0.113.5"], ["::FFFF:203.0.113.5", "203.0.113.5"], ["2001:db8:1:2:3:4:5:6", "2001:db8:1:2"], ["2001:0DB8:0001:2::9", "2001:db8:1:2"],
    ["2001:db8::1", "2001:db8:0:0"], ["2001:db8::1:2:3:4:5", "2001:db8:0:1"], ["::1", "0:0:0:0"], ["2001:db8:1:2::", "2001:db8:1:2"],
  ])("takes the network of %s", (ip, network) => expect(networkOf(ip)).toBe(network));
});

describe("example marks", () => {
  it("are correct marks, and the same for each run", () => {
    const marks = samples(400);
    for (const { art, name, text, day } of marks) {
      expect(readMark({ v: 1, art, name, text })).toEqual({ v: 1, art, name, text });
      expect(day).toMatch(/^202[56]-\d\d-\d\d$/);
    }
    expect(samples(400)).toEqual(marks);
    expect(new Set(marks.map((m) => m.art)).size).toBeGreaterThan(250);
    expect(marks.map((m) => m.day)).toEqual(marks.map((m) => m.day).sort());
    expect(marks.at(-1).day).toBe("2026-12-24");
  });
});
