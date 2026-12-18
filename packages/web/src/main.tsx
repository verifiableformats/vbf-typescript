/**
 * Opens a file in the Verifiable Build Format, from the address in `?file=`, the one served beside the page, or one the
 * person picks, and runs it.
 */
import { StrictMode, useState } from "react";
import { createRoot } from "react-dom/client";
import { App } from "./app";
import { whichFile } from "./open";
import { localPerson, startRuntime, type FileRuntime } from "./runtime";
import { openStore, type RecordStore } from "./store";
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
  const file = JSON.parse(text) as { name?: string; roles?: Record<string, { login?: boolean }> };
  const name = file.name ?? "file";
  const store = await openStore();
  const records = await store.load(name);
  const runtime = await startRuntime(text, { ...place(), user: localPerson(file), records, today: today() });
  document.title = name;
  return { runtime, store, name };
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
  // A host that answers every address with its page, as a development server does, serves no file beside it.
  const address = await whichFile(location.search, async (beside) => {
    const response = await fetch(beside, { method: "HEAD" });
    return response.ok && /json/.test(response.headers.get("content-type") ?? "");
  });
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
  if (import.meta.env.PROD && "serviceWorker" in navigator) {
    void navigator.serviceWorker.register("/sw.js");
  }
}

void boot();
