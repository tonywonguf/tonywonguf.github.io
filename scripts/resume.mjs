// Build a public resume PDF from the LaTeX source and register it as a version.
// Usage: node scripts/resume.mjs --tex PATH --id main --role general [--title "..."]
//    or: node scripts/resume.mjs --project DIR --tex roles/backend.tex --id backend --role "..."
//        (a project with several .tex files: every .tex file is copied without phone numbers)
// - Works in a temp folder under ~/.cache; the source folder does not change.
// - Removes the phone number line (the public PDF has no phone number).
// - Sets the metadata: title, subject = role, keywords = version id, author; no paths.
// - Writes public/resume/TonyWong_Resume-<id>.pdf and adds or replaces the manifest entry.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, copyFileSync, cpSync, readdirSync, statSync } from "node:fs";
import { homedir } from "node:os";
import { join, dirname } from "node:path";
import { PDFDocument } from "pdf-lib";
import { stripPhone, PHONE, TEL } from "../src/lib/privacy.js";

const arg = (k, d) => {
  const i = process.argv.indexOf(`--${k}`);
  return i > 0 ? process.argv[i + 1] : d;
};
const tex = arg("tex");
const id = arg("id", "main");
const role = arg("role", "general");
const date = arg("date", new Date().toISOString().slice(0, 10));
if (!tex) throw new Error("--tex PATH is required");
if (!/^[a-z0-9-]{2,24}$/.test(id)) throw new Error("bad --id");


const work = join(homedir(), ".cache", "site-resume", id);
mkdirSync(work, { recursive: true });
const project = arg("project");
let pdfPath;
if (project) {
  // Copy the project, then remove phone numbers from every .tex file in the copy.
  cpSync(project, work, { recursive: true, filter: (s) => !/\/(\.git|out|out-tmp|council)(\/|$)/.test(s.slice(project.length)) });
  const walk = (d) => readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));
  for (const f of walk(work).filter((f) => f.endsWith(".tex"))) {
    const src = stripPhone(readFileSync(f, "utf8"));
    if (PHONE.test(src) || TEL.test(src)) throw new Error(`a phone number is still in ${f}`);
    writeFileSync(f, src);
  }
  const main = join(work, tex);
  execFileSync("tectonic", ["--keep-logs", "--outdir", dirname(main), main], { stdio: "inherit", cwd: dirname(main) });
  pdfPath = main.replace(/\.tex$/, ".pdf");
} else {
  const src = stripPhone(readFileSync(tex, "utf8"));
  if (PHONE.test(src) || TEL.test(src)) throw new Error("a phone number is still in the source");
  const name = "resume.tex";
  writeFileSync(join(work, name), src);
  for (const f of ["resume.cls"]) {
    try {
      copyFileSync(join(dirname(tex), f), join(work, f));
    } catch {}
  }
  execFileSync("tectonic", ["--keep-logs", "--outdir", work, join(work, name)], { stdio: "inherit", cwd: work });
  pdfPath = join(work, "resume.pdf");
}

const pdf = await PDFDocument.load(readFileSync(pdfPath), { updateMetadata: false });
pdf.setTitle(arg("title", "Tony Wong Resume"));
pdf.setAuthor("Tony Wong");
pdf.setSubject(role);
pdf.setKeywords([arg("version", `${date}-${id}`)]);
pdf.setCreator("LaTeX");
pdf.setProducer("tectonic and pdf-lib");
pdf.setCreationDate(new Date(`${date}T12:00:00Z`));
pdf.setModificationDate(new Date(`${date}T12:00:00Z`));
const file = `TonyWong_Resume-${id}.pdf`;
const out = new URL(`../public/resume/${file}`, import.meta.url);
writeFileSync(out, await pdf.save({ useObjectStreams: false }));

const mpath = new URL("../public/resume/manifest.json", import.meta.url);
const manifest = JSON.parse(readFileSync(mpath, "utf8"));
const entry = { id, role, date, file, title: pdf.getTitle(), version: arg("version", `${date}-${id}`) };
manifest.versions = [...manifest.versions.filter((v) => v.id !== id), entry].sort((a, b) => a.id.localeCompare(b.id));
writeFileSync(mpath, JSON.stringify(manifest, null, 2) + "\n");
console.log(`wrote public/resume/${file} (${id}, ${role}, ${date})`);
