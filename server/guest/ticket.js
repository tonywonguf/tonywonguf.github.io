// Tickets for one mark each. A ticket is `start.id.signature`: the start in ms (base 36), a
// random id and an HMAC-SHA-256 over the two. The store does not keep tickets that nobody used.

export const BITS = 16;
export const MIN_AGE = 2_000;
export const MAX_AGE = 2 * 60 * 60 * 1000;

const TICKET = /^([0-9a-z]{1,10})\.([\w-]{22})\.([\w-]{43})$/;
const utf8 = (text) => new TextEncoder().encode(text);
const toText = (bytes) =>
  btoa(String.fromCharCode(...bytes)).replaceAll("+", "-").replaceAll("/", "_").replaceAll("=", "");
const toBytes = (text) =>
  Uint8Array.from(atob(text.replaceAll("-", "+").replaceAll("_", "/")), (c) => c.charCodeAt(0));

export const randomText = (bytes) => toText(crypto.getRandomValues(new Uint8Array(bytes)));

function hmacKey(secret) {
  // Why: a store with no secret must stop, because its tickets would prove nothing.
  if (typeof secret !== "string" || secret.length < 32) throw new Error("the key needs 32 characters or more");
  return crypto.subtle.importKey("raw", utf8(secret), { name: "HMAC", hash: "SHA-256" }, false, ["sign", "verify"]);
}

/** A keyed hash (HMAC-SHA-256) as base64url text. */
export const sign = async (secret, text) =>
  toText(new Uint8Array(await crypto.subtle.sign("HMAC", await hmacKey(secret), utf8(text))));

export async function makeTicket(secret, now) {
  const body = `${now.toString(36)}.${randomText(16)}`;
  return `${body}.${await sign(secret, body)}`;
}

/** { id, ends } of a ticket that is signed and in its time, or null. */
export async function readTicket(secret, ticket, now) {
  const [, start, id, signature] = TICKET.exec(ticket) ?? [];
  if (!start) return null;
  const age = now - parseInt(start, 36);
  if (age < MIN_AGE || age > MAX_AGE) return null;
  const good = await crypto.subtle.verify("HMAC", await hmacKey(secret), toBytes(signature), utf8(`${start}.${id}`));
  return good ? { id, ends: now - age + MAX_AGE } : null;
}
