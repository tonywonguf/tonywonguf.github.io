// Phone numbers must not reach the public resume or the site.
export const PHONE = /(?<![\d.])\(?\d{3}\)?[\s.-]?\d{3}[\s.-]\d{4}(?!\d)/;

/** Remove phone numbers (and a LaTeX "$\mid$" separator after one) from source text. */
export function stripPhone(src) {
  return src.replace(new RegExp(PHONE.source + String.raw`\s*(\$\\mid\$)?\s*`, "g"), "");
}
