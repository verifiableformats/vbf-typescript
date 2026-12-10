import { existsSync, readFileSync } from "node:fs";
import { fileURLToPath } from "node:url";

const root = fileURLToPath(new URL("../../..", import.meta.url));

/** The checkout of vbf-rust the runtime is built from, which holds the example files. */
export function vbfRust(): string {
  const local = process.env.VBF_RUST;
  return local ?? `${root}/.vbf-rust`;
}

/** The content panel of the content pack: screens, a form, a board, a calendar and a table. */
export function panelFile(): string {
  return readFileSync(`${vbfRust()}/examples/content-content-panel.vbf.json`, "utf8");
}

/** The runtime's WebAssembly, which `npm run wasm` builds. */
export function wasmBytes(): Uint8Array<ArrayBuffer> {
  const path = `${root}/packages/web/wasm/vbf_wasm_bg.wasm`;
  if (!existsSync(path)) throw new Error("build the runtime first: npm run wasm");
  return new Uint8Array(readFileSync(path));
}
