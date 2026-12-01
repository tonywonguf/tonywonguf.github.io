// Draw the saved pose with the original glyph metrics and palette.
(() => {
  const stage = document.getElementById("old");
  if (stage.closest("article").hidden) return;
  const cv = stage.querySelector(".reference");
  const ramp = stage.querySelector(".ramp");
  const ctx = cv.getContext("2d");
  const ground = ramp.getContext("2d");
  const B4 = bayer(4);
  const B8 = bayer(8);
  const palette = [
    [168, 122, 79], [201, 145, 90], [224, 122, 69], [240, 185, 58],
    [255, 90, 95], [239, 224, 187], [169, 196, 212], [255, 165, 58], [236, 235, 230],
  ];
  const styles = palette.map((rgb) => [
    rgb.map((v) => Math.round(v * 0.6)),
    rgb,
    rgb.map((v) => Math.round(v + (255 - v) * 0.35)),
  ].map((rgb) => `rgb(${rgb})`));

  const draw = () => {
    const { width, height } = stage.getBoundingClientRect();
    const dpr = Math.min(2, devicePixelRatio);
    cv.width = Math.round(width * dpr);
    cv.height = Math.round(height * dpr);
    const css = getComputedStyle(stage);
    ctx.scale(dpr, dpr);
    ctx.font = `${css.fontWeight} ${css.fontSize} ${css.fontFamily}`;
    ctx.textBaseline = "middle";
    const cell = ctx.measureText("M").width;
    const line = parseFloat(css.lineHeight);
    const frameW = cell * 46;
    const left = Math.min(Math.max(8, width - frameW - 8), Math.max(8, width * 0.62 - frameW / 2));
    const top = ramp.offsetTop - (22 - 1.4) * line;

    ramp.width = Math.ceil(width / 4);
    ramp.height = Math.ceil(ramp.clientHeight / 4);
    const img = ground.createImageData(ramp.width, ramp.height);
    for (let y = 0; y < ramp.height; y++)
      for (let x = 0; x < ramp.width; x++) {
        const f = y / (ramp.height - 1);
        const wave = 0.1 * Math.sin(x * 0.05 + f * 3) * (1 - f) * f * 4;
        const u = (x * 4 - left - 0.46 * frameW) / (frameW * 0.36);
        const v = (y * 4 - line * 1.4) / Math.max(8, line * 1.2);
        const inShadow = (1 - u * u - v * v) * 0.9 > B4[(y & 3) * 4 + (x & 3)];
        const lit = f + wave > B8[(y & 7) * 8 + (x & 7)];
        img.data.set([...(lit ? (inShadow ? STONE : FIELD) : SOOT), 255], (y * ramp.width + x) * 4);
      }
    ground.putImageData(img, 0, 0);

    for (let y = 0; y < 22; y++)
      for (let x = 0; x < 46; x++) {
        const char = oldFrame.t[y][x];
        if (char === " ") continue;
        const light = 0.62 - 0.32 * (x - 23) / 46 - 0.46 * (y - 11) / 22;
        const tone = ditherTone(clamp(light * 2, 0, 1.999), B4[(y & 3) * 4 + (x & 3)]);
        ctx.fillStyle = styles[Number(oldFrame.k[y][x])][tone];
        ctx.fillText(char, left + x * cell, top + (y + 0.5) * line);
      }
    stage.classList.add("live");
  };

  const queue = () => (window.requestIdleCallback || setTimeout)(draw);
  addEventListener("load", queue, { once: true });
  addEventListener("resize", queue, { passive: true });
})();
