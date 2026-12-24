// The rate rules. A day is a UTC date.

export const PER_DAY = 3; // marks of one network
export const GAP = 10_000; // ms between two marks of one network
export const DAY_MAX = 500; // marks of all visitors
export const HOUR_MAX = 40; // marks in the last hour that show at once
export const SAME_MAX = 2; // marks with the same picture that show at once

const DAY = 24 * 60 * 60 * 1000;
const SLOT = 10 * 60 * 1000;
const SLOTS = 6;

export const dayOf = (ms) => new Date(ms).toISOString().slice(0, 10);
export const dayBefore = (ms) => dayOf(ms - DAY);

/** The store counts marks in steps of 10 minutes, so it needs no exact time for "the last hour". */
export const slotOf = (ms) => Math.floor(ms / SLOT);
export const firstSlot = (ms) => slotOf(ms) - SLOTS;

/** The network of an address: the address for IPv4, the first 64 bits for IPv6. */
export function networkOf(ip) {
  const v4 = /^(?:::ffff:)?(\d+\.\d+\.\d+\.\d+)$/i.exec(ip);
  if (v4) return v4[1];
  const [head, tail] = ip.split("::");
  const left = head.split(":").filter(Boolean);
  const right = tail === undefined ? [] : tail.split(":").filter(Boolean);
  const gap = Array(Math.max(0, 8 - left.length - right.length)).fill("0");
  return [...left, ...gap, ...right].slice(0, 4).map((part) => parseInt(part, 16).toString(16)).join(":");
}
