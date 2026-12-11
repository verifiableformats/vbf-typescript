/**
 * Opens a file in the Verifiable Build Format, from the address in `?file=`, the file the page was built with, or one the
 * person picks, and runs it.
 */
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { fileAddress } from "./address";
import { App } from "./app";
import { localPerson, startRuntime, type FileRuntime } from "./runtime";
import { openStore, recordsKey, type RecordStore } from "./store";
import { styleParts } from "./styling";
import "material-icons/iconfont/filled.css";
import "./style.css";

interface Running {
  runtime: FileRuntime;
  store: RecordStore;
  name: string;
}

/** The language of the browser, among those the runtime speaks, and the currency of its place. */
function place(): { language: string; currency: string } {
  return navigator.language.toLowerCase().startsWith("pt")
    ? { language: "pt-BR", currency: "BRL" }
    : { language: "en", currency: "USD" };
}

/** Today on this device, written `YYYY-MM-DD`. */
function today(): string {
  const now = new Date();
  const two = (n: number) => String(n).padStart(2, "0");
  return `${now.getFullYear()}-${two(now.getMonth() + 1)}-${two(now.getDate())}`;
}

async function run(text: string): Promise<Running> {
  const file = JSON.parse(text) as { name?: string; records?: unknown; roles?: Record<string, { login?: boolean }> };
  const key = recordsKey(file);
  const store = await openStore();
  const records = await store.load(key);
  const runtime = await startRuntime(text, { ...place(), user: localPerson(file), records, today: today() });
  document.title = file.name ?? "file";
  return { runtime, store, name: key };
}

function Open({ onOpen }: { onOpen: (text: string) => void }) {
  return (
    <main className="open">
      <h1>Open a VBF file</h1>
      <p>Pick a <code>.vbf.json</code> file. It runs on this device, and its records stay here.</p>
      <input type="file" accept=".json,application/json" onChange={async (event) => {
        const picked = event.target.files?.[0];
        if (picked) onOpen(await picked.text());
      }} />
    </main>
  );
}

function Root({ first }: { first?: Running }) {
  const [running, setRunning] = useState(first);
  const [error, setError] = useState<string>();
  if (running) return <App {...running} />;
  return (
    <>
      <Open onOpen={(text) => run(text).then(setRunning, (reason: Error) => setError(reason.message))} />
      {error && <p role="alert" className="says">{error}</p>}
    </>
  );
}

async function boot(): Promise<void> {
  styleParts(document);
  const built = document.querySelector<HTMLMetaElement>('meta[name="vbf-file"]')?.content;
  const address = fileAddress(location.search, built);
  let first: Running | undefined;
  if (address) {
    const response = await fetch(address);
    first = await run(await response.text());
  }
  createRoot(document.getElementById("root")!).render(
    <StrictMode>
      <Root first={first} />
    </StrictMode>,
  );
  // A page built for one file has no service worker; a frame may also refuse one.
  if (import.meta.env.PROD && !built && "serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }
}

void boot();
