/**
 * Opens a file in the Verifiable Build Format, from the address in `?file=`, the file the page was built with, or one the
 * person picks, and runs it.
 */
import { StrictMode, useState, type ReactNode } from "react";
import { flushSync } from "react-dom";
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

function Pick({ onRun }: { onRun: (running: Running) => void }) {
  const [error, setError] = useState<string>();
  return (
    <>
      <Open onOpen={(text) => run(text).then(onRun, (reason: Error) => setError(reason.message))} />
      {error && <p role="alert" className="says">{error}</p>}
    </>
  );
}

declare global {
  interface Window {
    /** What a page that shows a file as it is written, such as a preview, asks of the runtime. */
    vbf?: {
      /**
       * Runs a file in the place of the one shown: the page stays, with its scroll, and is never empty in between.
       * Rejects when the file does not read, and leaves what is shown.
       */
      open(text: string): Promise<void>;
    };
  }
}

async function boot(): Promise<void> {
  styleParts(document);
  const root = createRoot(document.getElementById("root")!);
  const draw = (shown: ReactNode) => flushSync(() => root.render(<StrictMode>{shown}</StrictMode>));
  let opened = 0;
  const show = (running: Running) => draw(<App key={(opened += 1)} {...running} />);
  let asked = 0;
  window.vbf = {
    async open(text) {
      const turn = (asked += 1);
      const running = await run(text);
      // One asked for later has taken its place.
      if (turn !== asked) return;
      const { scrollX, scrollY } = window;
      show(running);
      // The parts are drawn before the next frame, which is when the page is long enough to stand where it stood.
      requestAnimationFrame(() => scrollTo({ left: scrollX, top: scrollY, behavior: "instant" }));
    },
  };
  const built = document.querySelector<HTMLMetaElement>('meta[name="vbf-file"]')?.content;
  const address = fileAddress(location.search, built);
  if (address) {
    const response = await fetch(address);
    await window.vbf.open(await response.text());
  } else draw(<Pick onRun={show} />);
  // A page built for one file has no service worker; a frame may also refuse one.
  if (import.meta.env.PROD && !built && "serviceWorker" in navigator) {
    navigator.serviceWorker.register("/sw.js").catch(() => undefined);
  }
}

void boot();
