// The keyword mode of Kumodesu, in the browser. A port of tokens() and stem() in text.rs and
// of bm25(), find_bm25() and select_with() in search.rs (tonywonguf/kumodesu, 426700e).
// The index (public/work/skills.json) holds 156 skills with the public example prompts and
// terms of that repository. The real hook adds vectors (MiniLM), which this page does not load.

const STOP = new Set(
  ("a an the and or of to in on for with is are be this that it as at by from i you my me we can could " +
    "would should do does did please want need like just so if then how what when which will have has had " +
    "make get use using there here about into out up also some any all not no yes yeah okay ok go ahead " +
    "kind sort thing things stuff really actually basically its it's im i'm dont don't know think let lets " +
    "see way now them they their our your").split(" "),
);

const K1 = 1.2;
const B = 0.75;
const JUMP = 0.45; // a hit far below the one before it ends the list
const MAX_HITS = 5;
export const SURE = 0.35; // confidence of a "sure" hit
export const POSSIBLE = 0.08; // below this a skill does not show at all

export function stem(w) {
  const n = w.length;
  if (n > 5 && w.endsWith("ing")) return w.slice(0, -3);
  if (n > 4 && w.endsWith("ies")) return `${w.slice(0, -3)}y`;
  if (n > 4 && w.endsWith("ed")) return w.slice(0, -2);
  if (n > 3 && w.endsWith("s") && !w.endsWith("ss")) return w.slice(0, -1);
  return w;
}

/** The search words of a text: lower case, no stop words, stemmed. */
export function tokens(text) {
  const out = [];
  for (const [raw] of text.toLowerCase().replace(/[-_]/g, " ").matchAll(/[a-z0-9][a-z0-9+#.]*/g)) {
    const w = raw.replace(/^\.+|\.+$/g, "");
    if (w.length > 1 && !STOP.has(w)) out.push(stem(w));
  }
  return out;
}

/** The index from skills.json: { terms: [...], skills: [[name, [term, weight, ...]], ...] }. */
export function buildIndex({ terms, skills }) {
  const postings = new Map();
  const len = skills.map(([, tf], i) => {
    let sum = 0;
    for (let k = 0; k < tf.length; k += 2) {
      const term = terms[tf[k]];
      const list = postings.get(term) ?? [];
      list.push([i, tf[k + 1]]);
      postings.set(term, list);
      sum += tf[k + 1];
    }
    return sum;
  });
  return { names: skills.map((s) => s[0]), postings, len, avg: len.reduce((a, b) => a + b, 0) / len.length };
}

/** BM25 score of each skill, and the words of the prompt that hit it. */
export function scores(ix, prompt) {
  const n = ix.names.length;
  const score = new Float64Array(n);
  const hits = ix.names.map(() => []);
  for (const t of new Set(tokens(prompt))) {
    const rows = ix.postings.get(t);
    if (!rows) continue;
    const idf = Math.log(1 + (n - rows.length + 0.5) / (rows.length + 0.5));
    for (const [i, tf] of rows) {
      score[i] += (idf * tf * (K1 + 1)) / (tf + K1 * (1 - B + (B * ix.len[i]) / ix.avg));
      hits[i].push(t);
    }
  }
  return { score, hits };
}

/** Calibrated confidence of one hit: the "bm25+ex" weights of the repository. */
const W = [-14.733021910738795, 8.013006796435144, 10.611071096635898, 2.2523494591903312, 0.8043009889387692, -0.9501376479315699];
export function confidence(score, top, rank, words) {
  const norm = score / Math.sqrt(words);
  const f = [1, score / (score + 8), norm / (norm + 3), top > 0 ? score / top : 0, 1 / rank, Math.log1p(words) / 4];
  const z = f.reduce((s, x, i) => s + x * W[i], 0);
  return 1 / (1 + Math.exp(-Math.max(-30, Math.min(30, z))));
}

/**
 * Pick the skills for a prompt.
 * @returns {{sure: Hit[], possible: Hit[], score: Float64Array, words: string[]}}
 *   a Hit is { name, index, conf, words }
 */
export function route(ix, prompt) {
  const words = [...new Set(tokens(prompt))];
  const { score, hits } = scores(ix, prompt);
  const order = [...score.keys()].filter((i) => score[i] > 0).sort((a, b) => score[b] - score[a] || a - b).slice(0, 20);
  const top = order.length ? score[order[0]] : 0;
  const list = order
    .map((i, r) => ({ name: ix.names[i], index: i, conf: confidence(score[i], top, r + 1, words.length), words: hits[i] }))
    .sort((a, b) => b.conf - a.conf);
  const kept = [];
  for (const h of list) {
    if (h.conf < POSSIBLE || kept.length >= MAX_HITS) break;
    if (kept.length && h.conf < kept[kept.length - 1].conf * JUMP) break;
    kept.push(h);
  }
  return { sure: kept.filter((h) => h.conf >= SURE), possible: kept.filter((h) => h.conf < SURE), score, words };
}
