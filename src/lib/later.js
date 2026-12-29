// A part of the page that loads when a visitor needs it. No DOM here.

/**
 * load: gives a promise of the part. ask() starts the load early. run(use) gives the part to
 * use(): at once when it is there, else when it comes. A load that fails drops what waits, and
 * the next run() tries again.
 */
export function later(load) {
  let part = null;
  let state = "new";
  let waiting = [];
  const get = () => {
    state = "asked";
    load().then(
      (m) => {
        part = m;
        waiting.forEach((use) => use(m));
        waiting = [];
      },
      () => {
        state = "failed";
        waiting = [];
      },
    );
  };
  return {
    ask() {
      if (state === "new") get();
    },
    run(use) {
      if (part) return use(part);
      waiting.push(use);
      if (state !== "asked") get();
    },
  };
}
