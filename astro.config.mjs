import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://tonywonguf.github.io",
  output: "static",
  trailingSlash: "ignore",
  build: { inlineStylesheets: "always", assets: "_a" },
  compressHTML: true,
  devToolbar: { enabled: false },
  vite: { build: { assetsInlineLimit: 0 } },
});
