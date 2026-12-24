// Answers in the form of the real model, for the local server and the tests. Nothing here
// calls a model.
const says = (response) => async () => ({ response, usage: { prompt_tokens: 230, completion_tokens: 3, total_tokens: 233 } });

export const RECORDED = {
  safe: says("\n\nsafe"),
  unsafe: says("\n\nunsafe\nS10"),
  empty: says(""),
  long: says("safe texts are texts that do not contain hazards, and this one could be read as"),
  json: says({ safe: true, categories: [] }),
  error: async () => {
    throw new Error("4006: you have used up your daily free allocation of 10,000 neurons");
  },
  never: () => new Promise(() => {}),
};
