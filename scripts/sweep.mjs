// Leak and hidden-path checks on the build output. Used by postbuild and by the tests.
import { readdirSync, readFileSync, statSync } from "node:fs";
import { join, extname } from "node:path";
import { inflateSync } from "node:zlib";

import { PHONE, TEL } from "../src/lib/privacy.js";
const PATHS = /\/home\/[a-z]|\/Users\/[A-Za-z]|[A-Z]:\\Users\\|\.treehouse|\/tmp\//;
// In raw PDF streams, number arrays (font widths) look like loose phone numbers, so the PDF
// check needs the usual separators. scripts/resume-preview.mjs checks the extracted text.
export const PDF_PHONE = /\\?\(\d{3}\\?\)\s?\d{3}[-.\s]\d{4}\b|\b\d{3}[-.]\d{3}[-.]\d{4}\b/;
// A house number, 1 to 4 words (also SW or 12th) and the kind of street. After a year, "St. Name" and "Dr. Name"
// are a city or a title ("May 2021 Kite Tester St. Sampletown"), so an address of this form with a house number
// from 1900 to 2099 is found only for a numbered street ("12th St. Sampletown"). Google Drive is no street.
const NAME = String.raw`\s+(?:(?:[NSEW]{1,2}\.?|[A-Z][a-z]+|\d{1,3}(?:st|nd|rd|th))\s+){1,4}`;
const KIND = String.raw`Street|Avenue|Ave|Road|Rd|(?<!Google\s+)Drive|Lane|Ln|Court|Ct|Circle|Boulevard|Blvd|Parkway|Pkwy|Terrace`;
const STREET = new RegExp(String.raw`\b(?:\d{2,5}${NAME}(?:${KIND}|(?:St|Dr)(?!\.\s+[A-Z][a-z])|(?<=\d(?:st|nd|rd|th)\s+)(?:St|Dr))|(?!(?:19|20)\d\d\b)\d{2,5}${NAME}(?:St|Dr))\b`);
// A phone number with no separator. Only for the visible text of a PDF: other files have such numbers as data.
const TEN = /(?<!\d)(?:\+?1)?[2-9]\d\d[2-9]\d{6}(?!\d)/;
const UUID = /\b[\da-f]{8}(?:-[\da-f]{4}){3}-[\da-f]{12}\b/gi;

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
    if (TEL.test(t)) bad.push(`${rel}: phone number in a link`);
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

/** The visible text of a PDF, as a reader sees it, and its hidden text: link targets and metadata
 *  (pdf.js, authoring and build time only). */
export async function pdfTexts(buf) {
  const pdfjs = await import("pdfjs-dist/legacy/build/pdf.mjs");
  const doc = await pdfjs.getDocument({ data: new Uint8Array(buf), verbosity: 0 }).promise;
  const { info, metadata } = await doc.getMetadata();
  let visible = "";
  let hidden = [...Object.values({ ...info, ...info.Custom }), metadata?.getRaw() ?? ""].join("\n") + "\n";
  for (let p = 1; p <= doc.numPages; p++) {
    const page = await doc.getPage(p);
    visible += (await page.getTextContent()).items.map((i) => i.str).join(" ") + "\n";
    hidden += (await page.getAnnotations()).map((a) => `${a.unsafeUrl ?? ""} ${a.contentsObj?.str ?? ""}`).join("\n") + "\n";
  }
  await doc.destroy();
  // The groups of a document id can look like a phone number.
  return { visible, hidden: hidden.replace(UUID, "") };
}

/** Problems in the text of every PDF in dir: phone numbers, local paths and street addresses. */
export async function sweepPdfText(dir) {
  const bad = [];
  for (const f of files(dir).filter((f) => extname(f).toLowerCase() === ".pdf")) {
    const { visible, hidden } = await pdfTexts(readFileSync(f));
    const rel = f.slice(dir.length + 1);
    for (const [t, where] of [[visible, "PDF text"], [hidden, "PDF links or metadata"]]) {
      if (PHONE.test(t) || TEL.test(t)) bad.push(`${rel}: phone number in ${where}`);
      if (PATHS.test(t)) bad.push(`${rel}: local path in ${where}`);
      if (STREET.test(t)) bad.push(`${rel}: street address in ${where}`);
    }
    if (TEN.test(visible)) bad.push(`${rel}: ten digits like a phone number in PDF text`);
  }
  return bad;
}
