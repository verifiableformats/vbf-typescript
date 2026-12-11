/**
 * The records of each file, kept on the device in IndexedDB, so they outlive the page and work offline. Where a page
 * has no IndexedDB, they are kept while the page is open.
 */
import type { Records } from "./runtime";

const STORE = "records";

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
