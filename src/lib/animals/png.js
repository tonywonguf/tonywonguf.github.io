// A palette PNG of a pixel surface, one byte for each cell. Build only.
import { deflateSync } from "node:zlib";

const TABLE = Array.from({ length: 256 }, (_, n) => {
  for (let k = 0; k < 8; k++) n = n & 1 ? 0xedb88320 ^ (n >>> 1) : n >>> 1;
  return n >>> 0;
});
const crc = (b) => {
  let c = 0xffffffff;
  for (const v of b) c = TABLE[(c ^ v) & 255] ^ (c >>> 8);
  return (c ^ 0xffffffff) >>> 0;
};
const chunk = (type, data) => {
  const body = Buffer.concat([Buffer.from(type, "latin1"), data]);
  const out = Buffer.alloc(body.length + 8);
  out.writeUInt32BE(data.length, 0);
  body.copy(out, 4);
  out.writeUInt32BE(crc(body), body.length + 4);
  return out;
};

/** @param {number[][]} colors  the color of tone 1, 2, ...; tone 0 is clear */
export function png(g, colors) {
  const head = Buffer.alloc(13);
  head.writeUInt32BE(g.w, 0);
  head.writeUInt32BE(g.h, 4);
  head.set([8, 3, 0, 0, 0], 8);
  const rows = Buffer.alloc((g.w + 1) * g.h);
  for (let y = 0; y < g.h; y++) rows.set(g.a.subarray(y * g.w, (y + 1) * g.w), y * (g.w + 1) + 1);
  return Buffer.concat([
    Buffer.from([137, 80, 78, 71, 13, 10, 26, 10]),
    chunk("IHDR", head),
    chunk("PLTE", Buffer.from([[0, 0, 0], ...colors].flat())),
    chunk("tRNS", Buffer.from([0])),
    chunk("IDAT", deflateSync(rows, { level: 9 })),
    chunk("IEND", Buffer.alloc(0)),
  ]);
}
