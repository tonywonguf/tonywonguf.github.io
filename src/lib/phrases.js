// The exact phrase rules of saola, in the browser: a port of parse_rules() and apply() in
// components/handy-guard/src/rules.rs (tonywonguf/saola, ba56fc7). A rule fires only on the
// phrase it names, never on a similar one. The rules are the built-in ones of that file.

const FILLERS = new Set("uh um ah oh er hmm yeah yes ok okay so and but well alright".split(" "));

export const RULES = `
task hive => Taskhive
handy glow => HandyGlow
clawed => Claude
claude code => Claude Code
cloud code => Claude Code
clawed code => Claude Code
cloud agent view => Claude agent view
clawed agent view => Claude agent view
cloud setup => Claude setup
cloud set up => Claude setup
cloud model => Claude model
cloud models => Claude models
cloud session => Claude session
cloud sessions => Claude sessions
cloud max => Claude Max
cloud plan => Claude plan
cloud agent => Claude agent
cloud agents => Claude agents
t mux => tmux
tea mux => tmux
ghost tea => Ghostty
ghosty => Ghostty
task warrior => Taskwarrior
neo vim => Neovim
lazy vim => LazyVim
anthropic => Anthropic
claw setup => Claude setup
claw mem => claude-mem
clawed mem => claude-mem
scale => skill
scales => skills
at scale => at scale
to scale => to scale
scale up => scale up
scale down => scale down
scale out => scale out
scale well => scale well
scales well => scales well
scale better => scale better
scale of => scale of
scale factor => scale factor
large scale => large scale
small scale => small scale
full scale => full scale
gray scale => gray scale
grey scale => grey scale
severity scale => severity scale
sliding scale => sliding scale
time scale => time scale
on a scale => on a scale
scale the => scale the
scale it => scale it
scale them => scale them
scale horizontally => scale horizontally
scale vertically => scale vertically
^ except => accept
except for => except for
except when => except when
except if => except if
except where => except where
except maybe => except maybe
except all => accept all
except merge => accept merge
accepting criteria => acceptance criteria
wig on lan => wake on LAN
wig on land => wake on LAN
wake on land => wake on LAN
wake on nan => wake on LAN
wake on lan => wake on LAN
heiku => Haiku
high cruise => Haiku
bitward => Bitwarden
logo models => local models
quen => Qwen
zem browser => Zen browser
`;

export const norm = (w) =>
  [...w].filter((c) => /[\p{L}\p{N}']/u.test(c)).join("").toLowerCase().replace(/^'+|'+$/g, "");

export function parseRules(text) {
  const rules = [];
  for (const line of text.split("\n").map((l) => l.trim())) {
    if (!line || line.startsWith("#") || !line.includes("=>")) continue;
    const at = line.indexOf("=>");
    const left = line.slice(0, at).trim();
    const anchored = left.startsWith("^");
    const from = left.replace(/^\^/, "").split(/\s+/).map(norm).filter(Boolean);
    const to = line.slice(at + 2).trim();
    const same = rules.some((r) => r.anchored === anchored && r.from.join(" ") === from.join(" "));
    if (from.length && to && !same) rules.push({ from, to, anchored });
  }
  // Longer phrases first, so "cloud code" wins over a shorter rule.
  return rules.sort((a, b) => b.from.length - a.from.length);
}

const split = (w) => {
  const m = w.match(/^([^\p{L}\p{N}]*)(.*?)([^\p{L}\p{N}]*)$/u);
  return { lead: m[1], core: m[2], trail: m[3] };
};
const ends = (w) => /[.!?:]/.test(split(w).trail);

function sentenceStart(words, i) {
  for (let j = i - 1; j >= 0; j--) {
    if (ends(words[j])) return true;
    const n = norm(words[j]);
    if (n && !FILLERS.has(n)) return false;
  }
  return true;
}

const keepCase = (heard, to) =>
  heard.length > 1 && /^\p{Lu}/u.test(heard) && /^\p{Ll}/u.test(to) ? to[0].toUpperCase() + to.slice(1) : to;

/**
 * Apply the rules to one line of heard text.
 * @returns {{text: string, parts: {heard: string, text: string, fixed: boolean}[]}}
 *   parts in order; a part is one word, or one phrase that a rule replaced
 */
export function applyRules(line, rules) {
  const words = line.split(/\s+/).filter(Boolean);
  const normed = words.map((w) => norm(split(w).core));
  const parts = [];
  for (let i = 0; i < words.length; ) {
    const rule = rules.find(
      (r) =>
        r.from.every((f, k) => normed[i + k] === f) &&
        (!r.anchored || sentenceStart(words, i)) &&
        !words.slice(i, i + r.from.length - 1).some(ends),
    );
    if (!rule) {
      parts.push({ heard: words[i], text: words[i], fixed: false });
      i++;
      continue;
    }
    const n = rule.from.length;
    const heard = words.slice(i, i + n);
    const to = rule.to.split(" ");
    const text =
      n > 1 && to.length === n
        ? heard.map((w, k) => { const p = split(w); return p.lead + keepCase(p.core, to[k]) + p.trail; }).join(" ")
        : split(heard[0]).lead + keepCase(split(heard[0]).core, rule.to) + split(heard[n - 1]).trail;
    parts.push({ heard: heard.join(" "), text, fixed: text !== heard.join(" ") });
    i += n;
  }
  return { text: parts.map((p) => p.text).join(" "), parts };
}
