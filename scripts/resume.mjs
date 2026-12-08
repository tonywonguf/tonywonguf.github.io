// Build a public resume PDF from the LaTeX source and register it as a version.
// Usage: node scripts/resume.mjs --tex PATH --id main --role general [--title "..."]
// - Works in a temp folder under ~/.cache; the source folder does not change.
// - Removes the phone number line (the public PDF has no phone number).
// - Sets the metadata: title, subject = role, keywords = version id, author; no paths.
// - Writes public/resume/TonyWong_Resume-<id>.pdf and adds or replaces the manifest entry.
import { execFileSync } from "node:child_process";
import { mkdirSync, readFileSync, writeFileSync, copyFileSync } from "node:fs";
import { homedir } from "node:os";
import { join, dirname } from "node:path";
import { PDFDocument } from "pdf-lib";
import { stripPhone, PHONE } from "../src/lib/privacy.js";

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
const src = stripPhone(readFileSync(tex, "utf8"));
if (PHONE.test(src)) throw new Error("a phone number is still in the source");
const name = "resume.tex";
writeFileSync(join(work, name), src);
for (const f of ["resume.cls"]) {
  try {
    copyFileSync(join(dirname(tex), f), join(work, f));
  } catch {}
}
execFileSync("tectonic", ["--keep-logs", "--outdir", work, join(work, name)], { stdio: "inherit", cwd: work });

const pdf = await PDFDocument.load(readFileSync(join(work, "resume.pdf")), { updateMetadata: false });
pdf.setTitle(arg("title", "Tony Wong, resume"));
pdf.setAuthor("Tony Wong");
pdf.setSubject(role);
pdf.setKeywords([id, `version ${id} ${date}`]);
pdf.setCreator("LaTeX");
pdf.setProducer("tectonic and pdf-lib");
pdf.setCreationDate(new Date(`${date}T12:00:00Z`));
pdf.setModificationDate(new Date(`${date}T12:00:00Z`));
const file = `TonyWong_Resume-${id}.pdf`;
const out = new URL(`../public/resume/${file}`, import.meta.url);
writeFileSync(out, await pdf.save({ useObjectStreams: false }));

const mpath = new URL("../public/resume/manifest.json", import.meta.url);
const manifest = JSON.parse(readFileSync(mpath, "utf8"));
const entry = { id, role, date, file, title: pdf.getTitle() };
manifest.versions = [entry, ...manifest.versions.filter((v) => v.id !== id)];
writeFileSync(mpath, JSON.stringify(manifest, null, 2) + "\n");
console.log(`wrote public/resume/${file} (${id}, ${role}, ${date})`);
