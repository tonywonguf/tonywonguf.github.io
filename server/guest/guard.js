// Step 6 of the check: the content safety model. This is the only file that calls it.
// Input and output: https://developers.cloudflare.com/workers-ai/models/llama-guard-3-8b/
import { dayOf } from "./rates.js";

const MODEL = "@cf/meta/llama-guard-3-8b";
// Change this number when the message below changes. Each mark keeps it as a part of its proof.
const TEMPLATE = "t1";
export const PROOF = `${MODEL} ${TEMPLATE}`;
export const PATIENCE = 3000;

/** Template t1: only the words. The model adds its own list of hazards, so each word more costs. */
export const messagesFor = (name, text) => [{ role: "user", content: [name, text].filter(Boolean).join("\n") }];

const count = (n) => (Number.isSafeInteger(n) && n > 0 ? n : 0);

function keepUsage(db, usage) {
  const input = count(usage?.prompt_tokens);
  return db
    .prepare(
      `INSERT INTO usage (day, checks, prompt_tokens, completion_tokens, most) VALUES (?, 1, ?, ?, ?)
       ON CONFLICT (day) DO UPDATE SET checks = checks + 1, prompt_tokens = prompt_tokens + excluded.prompt_tokens,
         completion_tokens = completion_tokens + excluded.completion_tokens, most = MAX(most, excluded.most)`,
    )
    .bind(dayOf(Date.now()), input, count(usage?.completion_tokens), input)
    .run();
}

/**
 * "safe", "unsafe" or "unknown". `env` has AI (the model) and DB (for the numbers of the day).
 * Only the exact answer "safe" is safe: a longer answer can start with the same word and say
 * something different. An error, an empty answer and a late answer are unknown.
 */
export async function judge(env, name, text) {
  let timer;
  const late = new Promise((done) => {
    // ast-grep-ignore: js-no-settimeout -- a real time limit, and `finally` clears it
    timer = setTimeout(done, PATIENCE);
  });
  try {
    const input = { messages: messagesFor(name, text), max_tokens: 20, temperature: 0 };
    const result = await Promise.race([env.AI.run(MODEL, input), late]);
    await keepUsage(env.DB, result?.usage);
    const answer = result?.response;
    if (typeof answer !== "string") return "unknown";
    if (answer.trim() === "safe") return "safe";
    return /^\s*unsafe\b/.test(answer) ? "unsafe" : "unknown";
  } catch (error) {
    console.error("guest book, model:", error.message);
    return "unknown";
  } finally {
    clearTimeout(timer);
  }
}
