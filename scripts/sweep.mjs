// Leak and hidden-path checks on the build output. Used by postbuild and by the tests.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, extname } from "node:path";
import { inflateSync } from "node:zlib";

import { PHONE } from "../src/lib/privacy.js";
const PATHS = /\/home\/[a-z]|\/Users\/[A-Za-z]|[A-Z]:\\Users\\|\.treehouse|\/tmp\//;
// In raw PDF streams, number arrays (font widths) look like loose phone numbers, so the PDF
// check needs the usual separators. scripts/resume-preview.mjs checks the extracted text.
export const PDF_PHONE = /\\?\(\d{3}\\?\)\s?\d{3}[-.\s]\d{4}\b|\b\d{3}[-.]\d{3}[-.]\d{4}\b/;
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
      if (PDF_PHONE.test(t)) bad.push(`${rel}: phone number in PDF`);
      continue;
    }
    if (![".html", ".js", ".json", ".txt", ".xml", ".css", ".svg"].includes(ext)) continue;
    const t = buf.toString("utf8");
    if (o.email && t.includes(o.email)) bad.push(`${rel}: plain email address`);
    if (PATHS.test(t)) bad.push(`${rel}: local path`);
    if (ext !== ".json" && ext !== ".js" && PHONE.test(t.replace(/<[^>]+>/g, " "))) bad.push(`${rel}: phone-like number`);
    // A visitor writes the names in guest/. A name such as "12 Oak Lane" must not stop the build.
    if (!rel.startsWith("guest/") && STREET.test(t)) bad.push(`${rel}: street address`);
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

/** The visible text of a PDF, as a reader sees it (pdf.js, authoring and build time only). */
export async function pdfVisibleText(buf) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), verbosity: 0 }).promise;
  let text = "";
  for (let p = 1; p <= doc.numPages; p++) {
    const c = await (await doc.getPage(p)).getTextContent();
    text += c.items.map((i) => i.str).join(" ") + "\n";
  }
  await doc.destroy();
  return text;
}

/** Problems in the visible text of every PDF in dir: phone numbers and local paths. */
export async function sweepPdfText(dir) {
  const bad = [];
  for (const f of files(dir).filter((f) => extname(f).toLowerCase() === ".pdf")) {
    const t = await pdfVisibleText(readFileSync(f));
    const rel = f.slice(dir.length + 1);
    if (PHONE.test(t)) bad.push(`${rel}: phone number in PDF text`);
    if (PATHS.test(t)) bad.push(`${rel}: local path in PDF text`);
  }
  return bad;
}
