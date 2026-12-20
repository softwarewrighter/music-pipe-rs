#!/usr/bin/env bash
# Build live/ (the Tonnetz demo's music theory: live/tonnetz.xtl run by
# X_eTaL compiled to WebAssembly) into pages/tonnetz/live/: tonnetz_live.js
# and tonnetz_live_bg.wasm. Needs the sibling checkout ../X_eTaL, its Rust (live/
# rust-toolchain.toml, with the wasm32 target), and the wasm-bindgen CLI of
# the version in live/Cargo.lock (on PATH, or the one trunk caches);
# wasm-opt (on PATH or trunk's) shrinks the result when present.
set -euo pipefail
cd "$(dirname "$0")/../live"
want=$(grep -A1 '^name = "wasm-bindgen"$' Cargo.lock | sed -n 's/^version = "\(.*\)"/\1/p')
caches=("$HOME/Library/Caches/dev.trunkrs.trunk" "$HOME/.cache/trunk")
bindgen=""
if command -v wasm-bindgen >/dev/null && [[ "$(wasm-bindgen --version)" == "wasm-bindgen $want"* ]]; then
  bindgen=wasm-bindgen
else
  for c in "${caches[@]}"; do
    [[ -x "$c/wasm-bindgen-$want/wasm-bindgen" ]] && bindgen="$c/wasm-bindgen-$want/wasm-bindgen" && break
  done
fi
if [[ -z "$bindgen" ]]; then
  echo "build-live: no wasm-bindgen $want (cargo install wasm-bindgen-cli --version $want)" >&2
  exit 1
fi
opt=""
if command -v wasm-opt >/dev/null; then opt=wasm-opt; else
  for c in "${caches[@]}"; do
    for o in "$c"/wasm-opt-*/bin/wasm-opt; do [[ -x "$o" ]] && opt="$o"; done
  done
fi
# Source paths in panic messages name the checkouts, not this machine.
root=$(cd ../.. && pwd)
export CARGO_TARGET_WASM32_UNKNOWN_UNKNOWN_RUSTFLAGS="--remap-path-prefix=$root=/src --remap-path-prefix=$HOME/.cargo=/cargo --remap-path-prefix=$HOME/.rustup=/rustup"
cargo build --quiet --locked --release --target wasm32-unknown-unknown --lib
rm -rf ../pages/tonnetz/live
"$bindgen" --target web --no-typescript --out-dir ../pages/tonnetz/live target/wasm32-unknown-unknown/release/tonnetz_live.wasm
if [[ -n "$opt" ]]; then
  "$opt" -Os --enable-bulk-memory --enable-nontrapping-float-to-int --enable-sign-ext --enable-mutable-globals \
    -o ../pages/tonnetz/live/tonnetz_live_bg.wasm ../pages/tonnetz/live/tonnetz_live_bg.wasm
fi
echo "live: $(wc -c < ../pages/tonnetz/live/tonnetz_live_bg.wasm | tr -d ' ') bytes of WebAssembly (X_eTaL $(git -C ../../X_eTaL rev-parse --short HEAD))"
bash "$(dirname "$0")/stamp-tonnetz.sh"
