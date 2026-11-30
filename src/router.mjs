// A small copy of the first stage of Kumodesu: BM25 over short skill descriptions.
// The page uses it in the demo under the Kumodesu section. The real router also uses
// MiniLM vectors and a calibrated confidence. This file has no imports, so the build
// can put its source in dist/app.js without the word "export".

export const SKILLS = [
  [
    "accessibility-engineering",
    "Audit a page or component for WCAG accessibility: screen reader, contrast, keyboard, axe-core violations.",
  ],
  [
    "aws-iam",
    "AWS IAM policy evaluation, trust policies, STS sessions, roles and permissions.",
  ],
  [
    "ci-cd-and-automation",
    "Set up build and deploy pipelines, quality gates and test runners in CI.",
  ],
  [
    "code-review",
    "Review a code change against the coding standards and the spec of the task.",
  ],
  [
    "copywriting",
    "Write or rewrite page copy: homepage, landing page, headline, about page.",
  ],
  [
    "diagnosing-bugs",
    "Debug a hard bug, a failing test, a broken build, an error or a slow performance regression.",
  ],
  [
    "diagram-design",
    "Draw architecture diagrams, flowcharts, sequence diagrams, data models and timelines.",
  ],
  [
    "frontend-design",
    "Visual design for a new web page or UI: typography, color, layout, style.",
  ],
  [
    "gsap-scrolltrigger",
    "Scroll animations with GSAP ScrollTrigger: pinning, scrub, parallax.",
  ],
  [
    "inference-optimisation",
    "Make a local LLM serve faster on a GPU: quantization, tokens per second, speculative decoding.",
  ],
  [
    "kafka-tuning-advisor",
    "Tune a Kafka topic, producer or consumer for latency, throughput or durability.",
  ],
  [
    "mutation-testing",
    "Measure test strength with mutation testing: plant small faults that the tests must catch.",
  ],
  [
    "observability-and-instrumentation",
    "Add logging, metrics, tracing and alerts so production behavior is visible.",
  ],
  [
    "performance-optimization",
    "Make an app faster: page load, Core Web Vitals, slow queries, database N+1.",
  ],
  [
    "security-audit",
    "Security review of code, APIs and services: find vulnerabilities, secrets and attack paths.",
  ],
  [
    "tdd",
    "Test-driven development: write the failing test first, then the code, red green refactor.",
  ],
];

const STOP = new Set(
  "a an and the of for to in on with my me i is it this that be how do can what why by or at from".split(
    " ",
  ),
);

export function tokens(text) {
  return String(text)
    .toLowerCase()
    .split(/[^a-z0-9]+/)
    .filter((w) => w.length > 1 && !STOP.has(w))
    .map((w) =>
      w.length > 4 && w.endsWith("s") && !w.endsWith("ss") ? w.slice(0, -1) : w,
    );
}

// Rank the skills for one query with BM25 (k1 = 1.2, b = 0.75).
// The name of a skill counts as part of its text. Returns [{ name, score }], best first,
// only the skills with a score above 0, at most `limit` of them.
export function rank(query, skills = SKILLS, limit = 3) {
  const docs = skills.map(([name, desc]) => tokens(`${name} ${desc}`));
  const avg = docs.reduce((n, d) => n + d.length, 0) / docs.length;
  const df = new Map();
  for (const d of docs)
    for (const w of new Set(d)) df.set(w, (df.get(w) || 0) + 1);
  const q = [...new Set(tokens(query))];
  const out = [];
  docs.forEach((d, i) => {
    let score = 0;
    for (const w of q) {
      const f = d.filter((x) => x === w).length;
      if (!f) continue;
      const n = df.get(w);
      const idf = Math.log(1 + (docs.length - n + 0.5) / (n + 0.5));
      score +=
        (idf * f * 2.2) / (f + 1.2 * (1 - 0.75 + (0.75 * d.length) / avg));
    }
    if (score > 0) out.push({ name: skills[i][0], score });
  });
  return out
    .sort((a, b) => b.score - a.score || (a.name < b.name ? -1 : 1))
    .slice(0, limit);
}
