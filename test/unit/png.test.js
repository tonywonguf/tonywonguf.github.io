// The PNG writer of the still picture, read back chunk by chunk.
import { describe, it, expect } from "vitest";
import { crc32, inflateSync } from "node:zlib";
import { maskPng } from "../../scripts/png.mjs";

function read(png) {
  const out = {};
  expect([...png.subarray(0, 8)]).toEqual([137, 80, 78, 71, 13, 10, 26, 10]);
  for (let at = 8; at < png.length; ) {
    const n = png.readUInt32BE(at);
    const body = png.subarray(at + 4, at + 8 + n);
    expect(png.readUInt32BE(at + 8 + n)).toBe(crc32(body));
    out[body.toString("latin1", 0, 4)] = body.subarray(4);
    at += n + 12;
  }
  return out;
}
/** The strength of each pixel, as a browser reads the picture. */
function pixels(png) {
  const { IHDR, PLTE, tRNS, IDAT, IEND } = read(png);
  const [cols, rows, bits] = [IHDR.readUInt32BE(0), IHDR.readUInt32BE(4), IHDR[8]];
  expect([...IHDR.subarray(9)]).toEqual([3, 0, 0, 0]);
  expect(PLTE.length).toBe(tRNS.length * 3);
  expect(IEND.length).toBe(0);
  const plain = inflateSync(IDAT);
  const wide = Math.ceil((cols * bits) / 8) + 1;
  expect(plain.length).toBe(wide * rows);
  const cells = [];
  for (let y = 0; y < rows; y++) {
    expect(plain[y * wide]).toBe(0);
    for (let x = 0; x < cols; x++) {
      const byte = plain[y * wide + 1 + Math.floor((x * bits) / 8)];
      cells.push(tRNS[(byte >> (8 - bits - ((x * bits) % 8))) & (2 ** bits - 1)]);
    }
  }
  return { cols, rows, bits, cells };
}

describe("maskPng", () => {
  it("keeps a mask of two strengths, 1 bit for each pixel, also with a part of a byte", () => {
    const cells = Array.from({ length: 11 * 3 }, (_, i) => (i % 3 === 0 ? 255 : 0));
    expect(pixels(maskPng(11, 3, cells))).toEqual({ cols: 11, rows: 3, bits: 1, cells });
  });
  it("uses 2 bits for three and four strengths", () => {
    const four = Array.from({ length: 7 * 5 }, (_, i) => [0, 30, 78, 110][(i * 3 + (i >> 2)) % 4]);
    expect(pixels(maskPng(7, 5, four))).toEqual({ cols: 7, rows: 5, bits: 2, cells: four });
    const three = [0, 9, 200, 9];
    expect(pixels(maskPng(2, 2, three))).toEqual({ cols: 2, rows: 2, bits: 2, cells: three });
  });
  it("takes a mask with one strength", () => {
    expect(pixels(maskPng(9, 1, new Uint8Array(9))).cells).toEqual(Array(9).fill(0));
  });
  it("refuses five strengths, and a size that does not match", () => {
    expect(() => maskPng(5, 1, [0, 1, 2, 3, 4])).toThrow("4 is the limit");
    expect(() => maskPng(3, 2, [0, 1])).toThrow("size");
  });
});
