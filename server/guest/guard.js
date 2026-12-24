// Step 6 of the check: the content safety model. This is the only file that calls it.
// Input and output: https://developers.cloudflare.com/workers-ai/models/llama-guard-3-8b/

const MODEL = "@cf/meta/llama-guard-3-8b";
export const PATIENCE = 3000;

/**
 * "safe", "unsafe" or "unknown". The words are only the content of a user message, so they are
 * data for the model. Only the exact answer "safe" is safe: a longer answer can start with the
 * same word and say something different. An error, an empty answer and a late answer are unknown.
 */
export async function judge(env, name, text) {
  let timer;
  const late = new Promise((done) => {
    // ast-grep-ignore: js-no-settimeout -- a real time limit, and `finally` clears it
    timer = setTimeout(done, PATIENCE);
  });
  try {
    const messages = [{ role: "user", content: [name, text].filter(Boolean).join("\n") }];
    const result = await Promise.race([env.AI.run(MODEL, { messages, max_tokens: 20, temperature: 0 }), late]);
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
