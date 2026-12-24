// Parts that more than one browser test file uses.

/** Collects each script error and each console error of a page. */
export function watchErrors(page) {
  const errs = [];
  page.on("pageerror", (e) => errs.push(String(e)));
  page.on("console", (m) => m.type() === "error" && errs.push(m.text()));
  return errs;
}
