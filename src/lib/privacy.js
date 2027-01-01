// Phone numbers must not reach the public resume or the site.
// Between the parts: a space, a dot, a hyphen or a dash ("--" in LaTeX). "1." can stand before it.
// A range and then a number ("120--150 2400") is no phone number. No area code starts with 0 or 1.
export const PHONE = /(?:(?<![\d.])|(?<=(?<![\d.])1\.))(?!\(?(?:[01]\d\d(?:--|[\u2012-\u2015])\d{3}|\d{3}(?:--|[\u2012-\u2015])[01]\d\d)[\s~])\(?\d{3}\)?(?:--|[\s.~\u00ad\u2010-\u2015\u2212-])?\d{3}(?:--|[\s.~\u00ad\u2010-\u2015\u2212-])\d{4}(?!\d)/;

// The target of a call link. It often has no separators, so PHONE does not find it.
export const TEL = /\b(?:tel|sms|callto):(?:%2B|[+().\s/-])*\d(?:[().\s-]*\d){6}/i;

/** Remove phone numbers (and a LaTeX "$\mid$" separator after one) from source text. */
export function stripPhone(src) {
  return src.replace(new RegExp(PHONE.source + String.raw`\s*(\$\\mid\$)?\s*`, "g"), "");
}
