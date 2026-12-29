import { defineConfig } from "astro/config";

export default defineConfig({
  site: "https://tonywonguf.github.io",
  output: "static",
  trailingSlash: "ignore",
  build: { inlineStylesheets: "always", assets: "_a" },
  compressHTML: true,
  devToolbar: { enabled: false },
  vite: {
    build: { assetsInlineLimit: 0 },
    // The live floor needs all of these at once. One file is smaller than three: gzip works better on
    // it, and it has the headers of one answer.
    environments: {
      client: {
        build: {
          rolldownOptions: {
            output: { codeSplitting: { groups: [{ name: "floor", test: /src\/(scripts\/floor|lib\/(floor|fx|snake|dither|later))\.js/ }] } },
          },
        },
      },
    },
  },
});
