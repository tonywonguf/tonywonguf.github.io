// The email address is never in the HTML. The page holds the parts in data attributes,
// reversed, and a script joins them. Plain-text scrapers see no address.

/** Encode user and domain for the HTML: each part reversed. */
export function encodeEmail(user, domain) {
  return { u: [...user].reverse().join(""), d: [...domain].reverse().join("") };
}

/** Join the encoded parts back into the address. */
export function decodeEmail(u, d) {
  const rev = (s) => [...s].reverse().join("");
  return `${rev(u)}@${rev(d)}`;
}
