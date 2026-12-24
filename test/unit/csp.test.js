import { test, expect } from "vitest";
import { createHash } from "node:crypto";
import { scriptHashes, policy, withCsp } from "../../src/lib/csp.js";

const hash = (s) => `'sha256-${createHash("sha256").update(s).digest("base64")}'`;
const page = (body) => `<!doctype html><head><meta charset="utf-8">${body}</head>`;

test("hashes each inline script once and skips scripts with src", () => {
  const html = page(`<script>a()</script><script type="module">b()\n</script><script>a()</script><script type="module" src="/x.js"></script>`);
  expect(scriptHashes(html)).toEqual([hash("a()"), hash("b()\n")]);
  expect(scriptHashes(page(`<script src="/x.js"></script>`))).toEqual([]);
});

test("the policy lists the hashes and no unsafe script source", () => {
  const p = policy(page("<script>é()</script>"));
  expect(p).toContain(`script-src 'self' ${hash("é()")}; style-src`);
  expect(p.split("; ").find((d) => d.startsWith("script-src"))).not.toMatch(/unsafe|\*|https:/);
  for (const d of ["default-src 'self'", "object-src 'none'", "base-uri 'none'", "form-action 'none'", "font-src 'self'"]) expect(p.split("; ")).toContain(d);
});

test("only the set analytics site is allowed outside this origin", () => {
  expect(policy("", "me").split("; ")).toContain("connect-src 'self' https://me.goatcounter.com");
  expect(policy("", "me").split("; ")).toContain("img-src 'self' data: https://me.goatcounter.com");
  expect(policy("")).not.toContain("https:");
});

test("the meta tag stands before every script, one time", () => {
  const out = withCsp(page("<script>a()</script>"));
  expect(out).toMatch(/<meta charset="utf-8"><meta http-equiv="Content-Security-Policy" content="default-src/);
  expect(out.indexOf("Content-Security-Policy")).toBeLessThan(out.indexOf("<script>"));
  expect(out).toContain(`">${"<script>a()</script>"}`);
  expect(withCsp(out)).toBe(out);
  expect(() => withCsp("<head></head>")).toThrow(/charset/);
});
