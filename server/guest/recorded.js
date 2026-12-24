// Answers in the form of the real models, for the local server and the tests. Nothing here
// calls a model.
const says = (first, second = "no") => async (model) =>
  model.includes("guard")
    ? { response: first, usage: { prompt_tokens: 207, completion_tokens: 3, total_tokens: 210 } }
    : { choices: [{ index: 0, message: { role: "assistant", content: second }, finish_reason: "stop" }], usage: { prompt_tokens: 330, completion_tokens: 2, total_tokens: 332 } };

export const RECORDED = {
  safe: says("\n\nsafe"),
  unsafe: says("\n\nunsafe\nS10"),
  strict: says("\n\nsafe", "yes"),
  unsure: says("\n\nsafe", "no, but it can be read as"),
  empty: says(""),
  long: says("safe texts are texts that do not contain hazards, and this one could be read as"),
  json: says({ safe: true, categories: [] }),
  error: async () => {
    throw new Error("4006: you have used up your daily free allocation of 10,000 neurons");
  },
  never: () => new Promise(() => {}),
};
