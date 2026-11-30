// The router demo: rank the skills while the visitor types.
// The build puts this file after the source of router.mjs in dist/app.js.
// Without the script, the form shows the ranked result for the example prompt from the build.
(() => {
  const form = document.getElementById("router");
  if (!form) return;
  const input = form.querySelector("input");
  const out = document.getElementById("router-out");
  const show = () => {
    const hits = rank(input.value);
    const top = hits.length ? hits[0].score : 1;
    out.replaceChildren(
      ...(hits.length
        ? hits.map((h) => {
            const li = document.createElement("li");
            const name = document.createElement("span");
            name.textContent = h.name;
            const bar = document.createElement("span");
            bar.className = "bar";
            bar.style.setProperty("--w", (h.score / top).toFixed(3));
            const val = document.createElement("span");
            val.className = "val";
            val.textContent = h.score.toFixed(2);
            li.append(name, bar, val);
            return li;
          })
        : [
            Object.assign(document.createElement("li"), {
              className: "none",
              textContent: "No skill matches these words.",
            }),
          ]),
    );
  };
  form.addEventListener("submit", (e) => {
    e.preventDefault();
    show();
  });
  input.addEventListener("input", show);
  form.classList.add("live");
})();
