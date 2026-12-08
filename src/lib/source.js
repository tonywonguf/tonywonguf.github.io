// The short text of a proof source link: the file, the line (from the permalink anchor)
// and the short commit. Example: "README.md, line 124 to 134 (7c6840c)".
export function sourceLabel(src) {
  const m = String(src.url || "").match(/#L(\d+)(?:-L(\d+))?$/);
  const at = m ? `, line ${m[1]}${m[2] ? ` to ${m[2]}` : ""}` : "";
  return `${src.file}${at} (${String(src.commit).slice(0, 7)})`;
}
