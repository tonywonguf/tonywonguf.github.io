// Build-time loading of the content files.
import { checkVariants, orderWork } from "./variants.js";
import manifest from "../../public/resume/manifest.json";

const workFiles = import.meta.glob("../content/work/*.json", { eager: true, import: "default" });
const variantFiles = import.meta.glob("../variants/*.json", { eager: true, import: "default" });

export const work = Object.values(workFiles);
export const resumes = manifest.versions;
export const variants = checkVariants(
  Object.values(variantFiles),
  work.map((w) => w.id),
  resumes.map((r) => r.id),
);

export function variantData(v) {
  const resume = resumes.find((r) => r.id === v.resume);
  return { variant: v, items: orderWork(v, work), resume };
}
