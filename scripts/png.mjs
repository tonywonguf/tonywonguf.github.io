// A small PNG writer for pictures with 2 to 4 kinds of pixels (1 or 2 bits for each pixel).
import { crc32, deflateSync } from "node:zlib";

const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc32(body), body.length + 4);
  return out;
};

/** All orders of a short list. */
const orders = (list) => (list.length < 2 ? [list] : list.flatMap((v, i) => orders(list.toSpliced(i, 1)).map((rest) => [v, ...rest])));

/** Zlib finds the smallest file with other settings for each picture, so this tries them all. */
const smallest = (plain) =>
  [6, 7, 8, 9].flatMap((level) => [1, 2, 3, 4, 5, 6, 7, 8, 9].flatMap((memLevel) => [0, 1, 2, 3].map((strategy) => deflateSync(plain, { level, memLevel, strategy })))).reduce((a, b) => (b.length < a.length ? b : a));

/**
 * A mask: cells has the strength (0 to 255) of each pixel, row by row. The picture is black
 * with that strength as its alpha. It can have at most 4 different strengths.
 */
export function maskPng(cols, rows, cells) {
  const kinds = [...new Set(cells)].sort((a, b) => a - b);
  if (kinds.length > 4) throw new Error(`${kinds.length} strengths, and 4 is the limit`);
  if (cells.length !== cols * rows) throw new Error("the size does not match the pixels");
  const bits = kinds.length > 2 ? 2 : 1;
  const wide = Math.ceil((cols * bits) / 8);
  const pack = (order) => {
    const plain = Buffer.alloc((wide + 1) * rows); // one byte for the filter, then the pixels
    cells.forEach((a, i) => {
      const x = i % cols;
      const at = ((i - x) / cols) * (wide + 1) + 1 + ((x * bits) >> 3);
      plain[at] |= order.indexOf(a) << (8 - bits - ((x * bits) & 7));
    });
    return { order, plain, size: deflateSync(plain, { level: 9 }).length };
  };
  // The number that a strength has in the file changes the size by about 1 percent, so this tries each order.
  const { order, plain } = orders(kinds).map(pack).reduce((a, b) => (b.size < a.size ? b : a));
  const head = Buffer.alloc(13);
  head.writeUInt32BE(cols, 0);
  head.writeUInt32BE(rows, 4);
  head.set([bits, 3, 0, 0, 0], 8);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", head),
    chunk("PLTE", Buffer.alloc(kinds.length * 3)),
    chunk("tRNS", Buffer.from(order)),
    chunk("IDAT", smallest(plain)),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
