/**
 * The records of each file, kept on the device in IndexedDB, so they outlive the page and work offline. Where a page
 * has no IndexedDB, they are kept while the page is open.
 */
import type { Records } from "./runtime";

const STORE = "records";

/**
 * The name a file's records are kept under: its name with a digest of the records it starts with. When the file comes
 * with other starting records, such as products its author added, it starts from them instead of from what was kept.
 */
export function recordsKey(file: { readonly name?: string; readonly records?: unknown }): string {
  const text = JSON.stringify(file.records ?? {});
  let digest = 0x811c9dc5;
  for (let index = 0; index < text.length; index += 1) {
    digest = Math.imul(digest ^ text.charCodeAt(index), 0x01000193) >>> 0;
  }
  return `${file.name ?? "file"} ${digest.toString(36)}`;
}

export interface RecordStore {
  /** The records kept for a file, by its name, or nothing when none were kept. */
  load(file: string): Promise<Records | undefined>;
  save(file: string, records: Records): Promise<void>;
  forget(file: string): Promise<void>;
  close(): void;
}

function done<T>(request: IDBRequest<T>): Promise<T> {
  return new Promise((resolve, reject) => {
    request.onsuccess = () => resolve(request.result);
    request.onerror = () => reject(request.error ?? new Error("IndexedDB failed"));
  });
}

/** A store that keeps records while the page is open. */
function memoryStore(): RecordStore {
  const kept = new Map<string, Records>();
  return {
    load: async (file) => structuredClone(kept.get(file)),
    save: async (file, records) => {
      kept.set(file, structuredClone(records));
    },
    forget: async (file) => {
      kept.delete(file);
    },
    close: () => kept.clear(),
  };
}

/** Opens the store, in a database of this name, or in memory where the page has no IndexedDB. */
export async function openStore(name = "vbf"): Promise<RecordStore> {
  let db: IDBDatabase;
  try {
    const opening = indexedDB.open(name, 1);
    opening.onupgradeneeded = () => opening.result.createObjectStore(STORE);
    db = await done(opening);
  } catch {
    return memoryStore();
  }
  const store = (mode: IDBTransactionMode) => db.transaction(STORE, mode).objectStore(STORE);
  return {
    load: async (file) => (await done(store("readonly").get(file))) as Records | undefined,
    save: async (file, records) => {
      await done(store("readwrite").put(records, file));
    },
    forget: async (file) => {
      await done(store("readwrite").delete(file));
    },
    close: () => db.close(),
  };
}
