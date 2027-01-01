import { describe, it, expect } from "vitest";
import { mkdtempSync, writeFileSync, mkdirSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { deflateSync } from "node:zlib";
import { sweep, pdfText, hasExif, PDF_PHONE, sweepPdfText } from "../../scripts/sweep.mjs";
import { PDFDocument, PDFName, PDFString, StandardFonts } from "pdf-lib";

function site(files) {
  const d = mkdtempSync(join(tmpdir(), "sweep-"));
  const base = { "index.html": "<h1>Hi</h1>", "sitemap.xml": "<loc>/</loc>", "robots.txt": "User-agent: *" };
  for (const [n, c] of Object.entries({ ...base, ...files })) {
    mkdirSync(join(d, n, ".."), { recursive: true });
    writeFileSync(join(d, n), c);
  }
  return d;
}
const o = { email: "a.b@c.com", slugs: ["abc123"], reviewSlug: "zzz999" };

describe("leak sweep", () => {
  it("passes a clean site", () => expect(sweep(site({}), o)).toEqual([]));
  it.each([
    [{ "index.html": "write a.b@c.com" }, "plain email"],
    [{ "a.html": "<p>(555) 123-4567</p>" }, "phone-like"],
    [{ "a.html": "<p>555<b class=x>123-4567</b></p>" }, "a.html: phone-like"], // split by a tag
    [{ "a.js": "x='/home/user/x'" }, "local path"],
    [{ "a.txt": "12 Main Street" }, "street address"],
    [{ "a.html": "<p>1234 SW 12th Avenue</p>" }, "street address"],
    [{ "a.html": "<p>1234 Old Example Dr, Sampletown</p>" }, "street address"],
    [{ "a.html": "<p>2015 Example St, Sampletown</p>" }, "street address"], // a house number like a year
    [{ "a.html": "<p>1925 Old Example Dr</p>" }, "street address"],
    [{ "a.html": "<p>2010 NW 12th St. Sampletown</p>" }, "street address"],
    [{ "a.html": "<p>2015 Example Avenue St. Sampletown</p>" }, "street address"],
    [{ "a.html": "<a href='tel:+13525550100'>Call</a>" }, "phone number in a link"],
    [{ "a.html": "<p>(352) 555\u20130100</p>" }, "phone-like"],
    [{ "a.html": "<p>352\u00ad555\u00ad0100</p>" }, "phone-like"], // some PDF fonts and pages have a soft hyphen
    [{ "a.html": "<p>+1.352.555.0100</p>" }, "phone-like"],
    [{ "a.html": "<a href='tel:%2B13525550100'>Call</a>" }, "phone number in a link"],
    [{ "index.html": "<a href=/r/abc123/>" }, "hidden path abc123"],
    [{ "robots.txt": "Disallow: /p/zzz999/" }, "hidden path zzz999"],
    [{ "p.jpg": Buffer.concat([Buffer.from([0xff, 0xd8]), Buffer.from("Exif\0\0")]) }, "EXIF"],
    [{ "r.pdf": Buffer.from("%PDF stream\n" + "x" + "\nendstream /home/user/a.tex") }, "local path in PDF"],
  ])("finds %o", (files, msg) => {
    expect(sweep(site(files), o).join(" ")).toContain(msg);
  });
  it.each(["May 2021 Kite Tester St. Sampletown", "2021 1st Place St. Sampletown Kite Day", "2021 SW Tester St. Sampletown", "2025 Kite Tester Dr. Sample", "pages 100\u2013200 2024", "In 2026 Google Drive changed", "Tel:          see below"])(
    "passes the normal text %s", (text) => expect(sweep(site({ "a.html": `<p>${text}</p>` }), o)).toEqual([]));
  it("names each file by its path inside the site", () => {
    expect(sweep(site({ "a.html": "<p>(555) 123-4567</p>" }), o)[0]).toMatch(/^a\.html: phone-like/);
  });
  it("reads deflated PDF streams", () => {
    const body = deflateSync(Buffer.from("(555) 123-4567"));
    const pdf = Buffer.concat([Buffer.from("%PDF\nstream\n"), body, Buffer.from("endstream\n")]);
    expect(pdfText(pdf)).toContain("123-4567");
    expect(sweep(site({ "r.pdf": pdf }), o).join(" ")).toContain("phone number in PDF");
  });
  it("the raw PDF check ignores font width arrays", () => {
    expect(PDF_PHONE.test("[500 722 389 556 1000] 333 444 5555")).toBe(false);
    expect(PDF_PHONE.test("\\(555\\) 123-4567")).toBe(true);
  });
  it("reads the visible PDF text: a phone fails, the shipped resumes pass", async () => {
    const doc = await PDFDocument.create();
    const font = await doc.embedFont(StandardFonts.Helvetica);
    doc.addPage().drawText("Call (555) 123-4567", { x: 50, y: 700, font, size: 12 });
    const d = mkdtempSync(join(tmpdir(), "sweep-"));
    writeFileSync(join(d, "r.pdf"), await doc.save());
    expect(await sweepPdfText(d)).toEqual(["r.pdf: phone number in PDF text"]);
    const doc2 = await PDFDocument.create();
    doc2.addPage().drawText("Built in /home/user/cv", { x: 50, y: 700, font: await doc2.embedFont(StandardFonts.Helvetica), size: 12 });
    writeFileSync(join(d, "r.pdf"), await doc2.save());
    expect(await sweepPdfText(d)).toEqual(["r.pdf: local path in PDF text"]);
    expect(await sweepPdfText("public/resume")).toEqual([]);
  }, 30000);
  it("reads the links, the metadata and the addresses of a PDF", async () => {
    const d = mkdtempSync(join(tmpdir(), "sweep-"));
    const check = async (text, link, subject) => {
      const doc = await PDFDocument.create();
      const page = doc.addPage();
      page.drawText(text, { x: 50, y: 700, font: await doc.embedFont(StandardFonts.Helvetica), size: 12 });
      const a = doc.context.obj({ Type: "Annot", Subtype: "Link", Rect: [50, 700, 90, 712], A: { S: "URI", URI: PDFString.of(link) } });
      page.node.set(PDFName.of("Annots"), doc.context.obj([a]));
      doc.setSubject(subject);
      writeFileSync(join(d, "r.pdf"), await doc.save());
      return sweepPdfText(d);
    };
    expect(await check("Since 2024, 1200 tests", "https://github.com/a/b", "backend")).toEqual([]);
    expect(await check("1234 Example Street", "https://github.com/a/b", "backend")).toEqual(["r.pdf: street address in PDF text"]);
    expect(await check("3525550100", "https://github.com/a/b", "backend")).toEqual(["r.pdf: ten digits like a phone number in PDF text"]);
    expect(await check("May 2021 Kite Tester St. Sampletown", "https://github.com/a/b", "uuid:1a482913-4826-41d0-a765-00a0c91e6bf6")).toEqual([]);
    expect(await check("Call", "tel:+13525550100", "backend")).toEqual(["r.pdf: phone number in PDF links or metadata"]);
    expect(await check("Call", "https://github.com/a/b", "/home/user/cv")).toEqual(["r.pdf: local path in PDF links or metadata"]);
  }, 30000);
  it("hasExif per type", () => {
    expect(hasExif(Buffer.from("..eXIf.."), ".png")).toBe(true);
    expect(hasExif(Buffer.from("....."), ".png")).toBe(false);
    expect(hasExif(Buffer.from("EXIF"), ".webp")).toBe(true);
    expect(hasExif(Buffer.from("Exif"), ".svg")).toBe(false);
  });
  it("reports a missing index", () => {
    const d = mkdtempSync(join(tmpdir(), "sweep-"));
    expect(sweep(d, o).join(" ")).toContain("index.html: missing");
  });
});
