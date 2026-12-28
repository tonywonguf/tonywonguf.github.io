#!/usr/bin/env bash
# Build public/work/miltoast.wasm from an unchanged checkout of tonywonguf/miltoast:
#   scripts/miltoast-wasm/build.sh PATH_TO_MILTOAST
# It needs clang with the wasm32 target, wasm-ld, git and node.
set -euo pipefail
src=$(cd "${1:?usage: build.sh PATH_TO_MILTOAST}" && pwd)
here=$(cd "$(dirname "$0")" && pwd)
out=$here/../../public/work
if [ -n "$(git -C "$src" status --porcelain -- engine)" ]; then
  echo "the engine folder of the checkout has changes" >&2
  exit 1
fi
tmp=$(mktemp -d)
trap 'rm -rf "$tmp"' EXIT
flags=(--target=wasm32 -std=c11 -Oz -flto -nostdlibinc -I"$here/include" -I"$src/engine")
# The engine hashes with 64-bit constants in a size_t, which has 32 bits here.
clang "${flags[@]}" -Wno-constant-conversion -c "$src/engine/miltoast.c" -o "$tmp/engine.o"
clang "${flags[@]}" -Wall -Wextra -c "$here/demo.c" -o "$tmp/demo.o"
# no-builtin: else the compiler can turn the loop in strlen into a call of strlen.
clang "${flags[@]}" -Wall -Wextra -fno-builtin -c "$here/shim.c" -o "$tmp/shim.o"
wasm-ld --no-entry --gc-sections --strip-all --lto-O2 -z stack-size=65536 --stack-first \
  "$tmp"/{engine,demo,shim}.o -o "$out/miltoast.wasm"
chmod 644 "$out/miltoast.wasm"
node - "$out" "$(git -C "$src" rev-parse HEAD)" <<'JS'
const { readFileSync, writeFileSync } = require("node:fs");
const [out, commit] = process.argv.slice(2);
const wasm = readFileSync(`${out}/miltoast.wasm`);
const sha256 = require("node:crypto").createHash("sha256").update(wasm).digest("hex");
const about = { repo: "https://github.com/tonywonguf/miltoast", license: "MIT", commit, bytes: wasm.length, sha256 };
writeFileSync(`${out}/miltoast.json`, `${JSON.stringify(about, null, 2)}\n`);
console.log(about, `gzip ${require("node:zlib").gzipSync(wasm, { level: 9 }).length}`);
JS
