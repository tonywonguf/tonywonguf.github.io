// GoatCounter page counts. The counter script (public/gc/count.js, ISC license) is a copy
// of the GoatCounter script, so no third-party script host is needed. It loads after the
// first paint and never on a local preview.

/** True if this host is a local or private address (no count). */
export function isLocalHost(hostname, protocol = "https:") {
  if (protocol === "file:") return true;
  const h = String(hostname || "").toLowerCase().replace(/^\[|\]$/g, "");
  if (h === "" || h === "localhost" || h.endsWith(".localhost") || h === "::1" || h === "0.0.0.0") return true;
  return /^(127\.|10\.|192\.168\.|169\.254\.|172\.(1[6-9]|2\d|3[01])\.)/.test(h);
}

/** The endpoint to count with, or null when this visit must not be counted. */
export function countEndpoint(endpoint, loc) {
  if (!endpoint || !/^https:\/\/[a-z0-9-]+\.goatcounter\.com\/count$/.test(endpoint)) return null;
  if (isLocalHost(loc.hostname, loc.protocol)) return null;
  return endpoint;
}

/** Adds the counter script. The path that it counts is the page path, so each role page counts apart. */
export function loadCounter(doc = document, loc = location) {
  const meta = doc.querySelector('meta[name="gc-endpoint"]');
  const endpoint = countEndpoint(meta?.content, loc);
  if (!endpoint) return null;
  const s = doc.createElement("script");
  s.async = true;
  s.src = "/gc/count.js";
  s.dataset.goatcounter = endpoint;
  doc.head.appendChild(s);
  return s;
}
