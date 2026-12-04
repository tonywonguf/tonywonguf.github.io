import { test } from "node:test";
import assert from "node:assert/strict";
import { readFile } from "node:fs/promises";
import { inflateSync } from "node:zlib";

const email = /[\w.+%-]+@(?:[\w-]+\.)+[a-z]{2,}/i;
const phone = /(?<!\d)(?:\+?1[ .-]?)?(?:\(\d{3}\)|\d{3})[ .\t-]?\d{3}[ .\t-]?\d{4}(?!\d)/;

// Read the ToUnicode maps and text operators used by the XeTeX resume.
function resumeText(bytes) {
  const objects = new Map();
  for (const [, id, dict, data] of bytes.toString("latin1").matchAll(
    /(\d+) 0 obj\s*(<<(?:(?!\bendobj\b)[\s\S])*?>>)\s*stream\r?\n([\s\S]*?)\r?\nendstream\b/g,
  )) {
    if (!dict.includes("/FlateDecode")) continue;
    const stream = inflateSync(Buffer.from(data, "latin1")).toString("latin1");
    objects.set(id, stream);
    if (!dict.includes("/ObjStm")) continue;
    const first = Number(dict.match(/\/First\s+(\d+)/)[1]);
    const offsets = [...stream.slice(0, first).matchAll(/(\d+)\s+(\d+)/g)];
    offsets.forEach(([, number, offset], i) => {
      const next = offsets[i + 1];
      objects.set(number, stream.slice(first + Number(offset), next ? first + Number(next[2]) : undefined));
    });
  }

  const pages = [];
  for (const page of objects.values()) {
    if (!/\/Type\s*\/Page\b/.test(page)) continue;
    const contents = page.match(/\/Contents\s*(?:\[\s*(\d+) 0 R\s*\]|(\d+) 0 R)/);
    assert.ok(contents, "expected one PDF content stream per page");
    const fonts = new Map();
    const resources = objects.get(page.match(/\/Resources\s+(\d+) 0 R/)[1]);
    const fontRefs = resources.match(/\/Font\s*<<([^<>]*)>>/)[1];
    for (const [, font, id] of fontRefs.matchAll(/\/(F\d+)\s+(\d+) 0 R/g)) {
      const cmap = objects.get(objects.get(id).match(/\/ToUnicode\s+(\d+) 0 R/)[1]);
      const pairs = cmap.match(/beginbfchar\s+([\s\S]*?)\s+endbfchar/)[1];
      const glyphs = new Map([...pairs.matchAll(/<([\da-f]+)>\s*<([\da-f]+)>/gi)].map(([, code, unicode]) =>
        [code.toLowerCase(), Buffer.from(unicode, "hex").swap16().toString("utf16le")],
      ));
      fonts.set(font, glyphs);
    }

    let glyphs;
    const stream = objects.get(contents[1] ?? contents[2]);
    const operators = /\/(F\d+)\s+[-\d.]+\s+Tf|[-\d.]+\s+([-\d.]+)\s+Td|\[([^\]]*)\]\s*TJ/g;
    for (const [, block] of stream.matchAll(/\bBT\b([\s\S]*?)\bET\b/g)) {
      assert.equal(block.replace(operators, "").trim(), "", "unexpected PDF text operator");
      for (const [, font, y, array] of block.matchAll(operators)) {
        if (font) glyphs = fonts.get(font);
        else if (y && Number(y) !== 0) pages.push("\n");
        else if (array) {
          const width = glyphs.keys().next().value.length;
          const tokens = /<([\da-f]+)>|\(([^()\\]*)\)|(-?[\d.]+)/gi;
          assert.equal(array.replace(tokens, "").trim(), "", "unexpected PDF text operand");
          for (const [, hex, literal, kern] of array.matchAll(tokens)) {
            if (Number(kern) < -150) pages.push(" ");
            const codes = hex?.toLowerCase().match(new RegExp(`.{${width}}`, "g")) ??
              [...(literal ?? "")].map((c) => c.charCodeAt(0).toString(16).padStart(width, "0"));
            for (const code of codes) {
              assert.ok(glyphs.has(code), "unmapped PDF glyph");
              pages.push(glyphs.get(code));
            }
          }
        }
      }
    }
    pages.push("\n");
  }
  return pages.join("");
}

test("the built HTML, llms.txt and resume have no email address or US phone number", async () => {
  const html = await readFile(new URL("../dist/index.html", import.meta.url), "utf8");
  const llms = await readFile(new URL("../dist/llms.txt", import.meta.url), "utf8");
  const pdf = resumeText(await readFile(new URL("../assets/Tony_Wong_Resume.pdf", import.meta.url)));
  assert.ok(pdf.includes("Tony Wong"), "the resume name can be extracted");
  assert.ok(pdf.includes("University of Florida"), "the resume education can be extracted");
  for (const [name, text] of Object.entries({ html, llms, pdf })) {
    assert.ok(!email.test(text), `${name} contains an email address`);
    assert.ok(!phone.test(text), `${name} contains a US phone number`);
  }
});

test("the offline build publishes the 1200 by 630 share PNG", async () => {
  const image = await readFile(new URL("../dist/assets/og.png", import.meta.url));
  assert.deepEqual(image.subarray(0, 8), Buffer.from("89504e470d0a1a0a", "hex"));
  assert.equal(image.readUInt32BE(16), 1200);
  assert.equal(image.readUInt32BE(20), 630);
});
