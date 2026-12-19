/**
 * The runtime: the session of vbf-rust, built to WebAssembly, with typed values in and out.
 */
import init, { Runtime } from "../wasm/vbf_wasm.js";

/** A person who signed in, as expressions read them: `user.id` and `user.role`. */
export interface Person {
  id: string;
  role: string;
}

/** Every entity's records, by entity. */
export type Records = Record<string, Record<string, unknown>[]>;

export interface RuntimeOptions {
  /** A BCP 47 tag, such as `pt-BR`. */
  language: string;
  /** An ISO 4217 code, such as `BRL`. */
  currency: string;
  user?: Person;
  /** The records kept on the device, instead of those the file starts with. */
  records?: Records;
  /** Today, written `YYYY-MM-DD`: calendars open on its month. */
  today?: string;
  /** The WebAssembly module, when the page does not fetch it, such as in tests. */
  wasm?: BufferSource;
}

/** What came of something a person did. */
export interface Outcome {
  /** A2UI messages, in order. */
  messages: unknown[];
  /** An address to open. */
  open: string | null;
  /** Sentences for the person. */
  says: string[];
  /** Whether the records changed, so the page keeps them. */
  saved: boolean;
}

/** A file running for one person. */
export interface FileRuntime {
  start(): Outcome;
  event(name: string, context: unknown, model: unknown): Outcome;
  changed(model: unknown): Outcome;
  records(): Records;
  screen(): string | undefined;
}

let ready: Promise<unknown> | undefined;

/**
 * Loads the runtime's WebAssembly, once: from `wasm` when given, such as in tests, else from the page's server.
 */
export function loadRuntime(wasm?: BufferSource): Promise<unknown> {
  ready ??= init(wasm ? { module_or_path: wasm } : undefined);
  return ready;
}

/**
 * Prepares a file to run. Rejects when the file or the options do not read.
 */
export async function startRuntime(file: string, options: RuntimeOptions): Promise<FileRuntime> {
  await loadRuntime(options.wasm);
  const { wasm: _, ...rest } = options;
  const runtime = new Runtime(file, JSON.stringify(rest));
  const outcome = (json: string): Outcome => JSON.parse(json) as Outcome;
  return {
    start: () => outcome(runtime.start()),
    event: (name, context, model) => outcome(runtime.event(name, JSON.stringify(context), JSON.stringify(model))),
    changed: (model) => outcome(runtime.changed(JSON.stringify(model))),
    records: () => JSON.parse(runtime.records()) as Records,
    screen: () => runtime.screen() ?? undefined,
  };
}

/**
 * The person using the file on this device: it is theirs, so they hold the first role that needs a login. A file
 * with no such role needs nobody to sign in.
 */
export function localPerson(file: { roles?: Record<string, { login?: boolean }> }): Person | undefined {
  const role = Object.entries(file.roles ?? {}).find(([, role]) => role.login === true)?.[0];
  return role ? { id: "me", role } : undefined;
}
