// Leak and hidden-path checks on the build output. Used by postbuild and by the tests.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, extname } from "node:path";
import { inflateSync } from "node:zlib";

import { PHONE } from "../src/lib/privacy.js";
const PATHS = /\/home\/[a-z]|\/Users\/[A-Za-z]|[A-Z]:\\Users\\|\.treehouse|\/tmp\//;
const STREET = /\b\d{2,5}\s+[A-Z][a-z]+\s+(Street|St\.|Avenue|Ave\.|Road|Rd\.|Drive|Dr\.|Lane|Court|Blvd)\b/;

export function files(dir) {
  const out = [];
  for (const n of readdirSync(dir)) {
    const p = join(dir, n);
    if (statSync(p).isDirectory()) out.push(...files(p));
    else out.push(p);
  }
  return out;
}

// Text of a PDF: raw bytes plus every Flate stream decompressed.
export function pdfText(buf) {
  let text = buf.toString("latin1");
  const re = /stream\r?\n/g;
  let m;
  while ((m = re.exec(text))) {
    const start = m.index + m[0].length;
    const end = text.indexOf("endstream", start);
    if (end < 0) break;
    try {
      text += "\n" + inflateSync(buf.subarray(start, end)).toString("latin1");
    } catch {}
  }
  return text;
}

// JPEG with an EXIF APP1 segment, or PNG with an eXIf chunk.
export function hasExif(buf, ext) {
  if (ext === ".jpg" || ext === ".jpeg") return buf.includes(Buffer.from("Exif\0\0"));
  if (ext === ".png") return buf.includes(Buffer.from("eXIf"));
  if (ext === ".webp") return buf.includes(Buffer.from("EXIF"));
  return false;
}

/** Returns a list of problems in dir. o: { email, slugs: hidden slugs, reviewSlug } */
export function sweep(dir, o) {
  const bad = [];
  for (const f of files(dir)) {
    const rel = f.slice(dir.length + 1);
    const ext = extname(f).toLowerCase();
    const buf = readFileSync(f);
    if (hasExif(buf, ext)) bad.push(`${rel}: EXIF data`);
    if (ext === ".pdf") {
      const t = pdfText(buf);
      if (PATHS.test(t)) bad.push(`${rel}: local path in PDF`);
      if (PHONE.test(t)) bad.push(`${rel}: phone number in PDF`);
      continue;
    }
    if (![".html", ".js", ".json", ".txt", ".xml", ".css", ".svg"].includes(ext)) continue;
    const t = buf.toString("utf8");
    if (o.email && t.includes(o.email)) bad.push(`${rel}: plain email address`);
    if (PATHS.test(t)) bad.push(`${rel}: local path`);
    if (ext !== ".json" && ext !== ".js" && PHONE.test(t.replace(/<[^>]+>/g, " "))) bad.push(`${rel}: phone-like number`);
    if (STREET.test(t)) bad.push(`${rel}: street address`);
  }
  // Hidden pages stay hidden: not in the main page, sitemap or robots.txt.
  for (const name of ["index.html", "sitemap.xml", "robots.txt"]) {
    let t = "";
    try {
      t = readFileSync(join(dir, name), "utf8");
    } catch {
      bad.push(`${name}: missing`);
      continue;
    }
    for (const s of [...(o.slugs ?? []), o.reviewSlug].filter(Boolean)) if (t.includes(s)) bad.push(`${name}: names hidden path ${s}`);
  }
  return bad;
}
