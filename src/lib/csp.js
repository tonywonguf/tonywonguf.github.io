// Content-Security-Policy of the built site, as a meta tag. GitHub Pages cannot send headers.
// Each inline script gets its hash, so an injected script does not run.
// A meta tag cannot set frame-ancestors, and X-Content-Type-Options works only as a header.
import { createHash } from "node:crypto";

const INLINE = /<script(?![^>]*\ssrc=)([^>]*)>([\s\S]*?)<\/script>/g;

/** The CSP hash of each inline script of a page, without doubles. */
export function scriptHashes(html) {
  const hashes = [...html.matchAll(INLINE)].map((m) => `'sha256-${createHash("sha256").update(m[2], "utf8").digest("base64")}'`);
  return [...new Set(hashes)];
}

/** The policy of one page. `analytics` is the GoatCounter site code, or empty. */
export function policy(html, analytics = "") {
  const count = analytics ? ` https://${analytics}.goatcounter.com` : "";
  return [
    "default-src 'self'",
    ["script-src 'self'", ...scriptHashes(html)].join(" "),
    // Style attributes and the style blocks of the pond need inline styles.
    "style-src 'self' 'unsafe-inline'",
    `img-src 'self' data:${count}`,
    "font-src 'self'",
    `connect-src 'self'${count}`,
    "object-src 'none'",
    "base-uri 'none'",
    "form-action 'none'",
  ].join("; ");
}

/** The page with its CSP meta tag directly after the charset, before any script. */
export function withCsp(html, analytics = "") {
  if (/http-equiv="Content-Security-Policy"/i.test(html)) return html;
  const charset = /<meta charset="utf-8"\s*\/?>/i;
  if (!charset.test(html)) throw new Error("no charset meta: the CSP has no place");
  return html.replace(charset, (tag) => `${tag}<meta http-equiv="Content-Security-Policy" content="${policy(html, analytics)}">`);
}
