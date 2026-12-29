// Makes the picture of each resume page that the resume window shows when the browser has
// no PDF viewer (for example headless Chromium), and checks the PDF text.
// Usage: node scripts/resume-preview.mjs   (reads public/resume/manifest.json)
// pdf.js runs only here, at authoring time. The site does not ship it.

import { readFileSync, writeFileSync } from "node:fs";
import { createRequire } from "node:module";
import { dirname, join } from "node:path";
import { chromium } from "@playwright/test";
import * as pdfjs from "pdfjs-dist/legacy/build/pdf.mjs";
import { PHONE } from "../src/lib/privacy.js";

const require = createRequire(import.meta.url);
const pdfDir = dirname(require.resolve("pdfjs-dist/package.json"));
const dir = "public/resume";
const manifest = JSON.parse(readFileSync(join(dir, "manifest.json"), "utf8"));

// 1. Text check: no phone number, no local path in the visible text.
for (const v of manifest.versions) {
  const doc = await pdfjs.getDocument({
    data: new Uint8Array(readFileSync(join(dir, v.file))),
  }).promise;
  for (let p = 1; p <= doc.numPages; p++) {
    const text = (await (await doc.getPage(p)).getTextContent()).items
      .map((i) => i.str)
      .join(" ");
    if (PHONE.test(text))
      throw new Error(`${v.file}: a phone number is in the text`);
    if (/\/home\/|\/Users\/|[A-Z]:\\/.test(text))
      throw new Error(`${v.file}: a local path is in the text`);
  }
  v.pages = doc.numPages;
}

// 2. Pictures: render each page in Chromium with pdf.js, save as WebP (no EXIF).
const browser = await chromium.launch();
const page = await browser.newPage();
await page.route("http://pdf.local/**", (route) => {
  const path = new URL(route.request().url()).pathname;
  if (path === "/")
    return route.fulfill({
      contentType: "text/html",
      body: "<!doctype html><title>r</title>",
    });
  const file = path.startsWith("/resume/")
    ? join(dir, path.slice(8))
    : join(pdfDir, path);
  route.fulfill({
    body: readFileSync(file),
    contentType: path.endsWith(".mjs") ? "text/javascript" : "application/pdf",
  });
});
await page.goto("http://pdf.local/");
for (const v of manifest.versions) {
  v.preview = [];
  for (let p = 1; p <= v.pages; p++) {
    const data = await page.evaluate(
      async ([file, p]) => {
        const lib = await import("/build/pdf.min.mjs");
        lib.GlobalWorkerOptions.workerSrc = "/build/pdf.worker.min.mjs";
        const doc = await lib.getDocument(`/resume/${file}`).promise;
        const pg = await doc.getPage(p);
        // 3 px for each point: sharp on a phone also when the visitor makes the page larger.
        const vp = pg.getViewport({ scale: 3 });
        const c = document.createElement("canvas");
        c.width = vp.width;
        c.height = vp.height;
        await pg.render({ canvasContext: c.getContext("2d"), viewport: vp })
          .promise;
        return c.toDataURL("image/webp", 0.86);
      },
      [v.file, p],
    );
    const name = v.file.replace(/\.pdf$/, `-p${p}.webp`);
    writeFileSync(join(dir, name), Buffer.from(data.split(",")[1], "base64"));
    v.preview.push(name);
  }
}
await browser.close();
writeFileSync(
  join(dir, "manifest.json"),
  JSON.stringify(manifest, null, 2) + "\n",
);
console.log(
  manifest.versions.map((v) => `${v.id}: ${v.pages} page(s)`).join(", "),
);
