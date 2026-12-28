// The result of one fix in words. The numbers come from the rule in gate.js.

/** How often luck alone gives a difference like this one, from the p value. */
export function luck(p) {
  if (p < 0.001) return "less than 1 time in 1,000";
  const n = 1 / p;
  if (n < 1.5) return "almost every time";
  return `1 time in ${(n < 100 ? Math.round(n) : Math.round(n / 10) * 10).toLocaleString("en-US")}`;
}

/** The verdict in one word or two, and the reason. Luck is a reason only when more cases got better. */
export function verdict({ better, worse, p, pass }) {
  const count = `${better} better, ${worse} worse.`;
  return { word: pass ? "Stays." : "Thrown out.", why: better > worse ? `${count} Luck does that ${luck(p)}.` : count };
}
