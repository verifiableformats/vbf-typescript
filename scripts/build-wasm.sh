#!/bin/sh
# Builds the runtime from the vbf-rust commit vbf-rust.json names, into packages/web/wasm/.
# Needs a Rust toolchain with the wasm32-unknown-unknown target, and wasm-bindgen-cli of the version vbf-wasm uses.
# Set VBF_RUST to a local checkout to build from it instead.
# Usage: scripts/build-wasm.sh
set -eu
root="$(cd "$(dirname "$0")/.." && pwd)"
source="${VBF_RUST:-$root/.vbf-rust}"
if [ -z "${VBF_RUST:-}" ]; then
    repository="$(node -p "require('$root/vbf-rust.json').repository")"
    rev="$(node -p "require('$root/vbf-rust.json').rev")"
    [ -d "$source/.git" ] || git clone --quiet "$repository" "$source"
    git -C "$source" fetch --quiet origin
    git -C "$source" checkout --quiet --detach "$rev"
fi
cargo build --quiet --manifest-path "$source/Cargo.toml" -p vbf-wasm --target wasm32-unknown-unknown --release
rm -rf "$root/packages/web/wasm"
wasm-bindgen --target web --out-dir "$root/packages/web/wasm" \
    "$source/target/wasm32-unknown-unknown/release/vbf_wasm.wasm"
echo "The runtime from $source is in packages/web/wasm"
