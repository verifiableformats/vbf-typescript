/**
 * Shows a running file: each A2UI surface the runtime sends, drawn with the basic catalog and the file's CSS
 * (see `styleParts`). Events and changes of what a person types go back to the runtime, and the records it changes are
 * kept on the device.
 */
import { A2uiSurface, MarkdownContext } from "@a2ui/react";
import { renderMarkdown } from "@a2ui/markdown-it";
import { MessageProcessor, type ActionPayload, type ProcessableMessage } from "@a2ui/web_core";
import { basicCatalog } from "@a2ui/web_core/catalogs/basic/v1";
import { useCallback, useLayoutEffect, useMemo, useState } from "react";
import type { FileRuntime, Outcome } from "./runtime";
import type { RecordStore } from "./store";

interface Props {
  runtime: FileRuntime;
  store: RecordStore;
  /** The name the file's records are kept under ({@link recordsKey}). */
  name: string;
}

/** A message processor on the basic catalog, which sends each action to `onAction`. */
function createProcessor(onAction: (action: ActionPayload) => void) {
  return new MessageProcessor([basicCatalog], onAction, {
    errorHandler: (error: unknown) => console.error("A2UI", JSON.stringify(error)),
  });
}

type Processor = ReturnType<typeof createProcessor>;
type Surface = NonNullable<ReturnType<Processor["model"]["surfacesMap"]["get"]>>;

export function App({ runtime, store, name }: Props) {
  const [surfaces, setSurfaces] = useState<Surface[]>([]);
  const [says, setSays] = useState<string[]>([]);

  const apply = useCallback(
    (processor: Processor, outcome: Outcome) => {
      processor.processMessages(outcome.messages as ProcessableMessage[]);
      if (outcome.saved) void store.save(name, runtime.records());
      if (outcome.open) window.open(outcome.open, "_blank", "noopener,noreferrer");
      setSays(outcome.says);
    },
    [runtime, store, name],
  );

  const processor = useMemo(() => {
    const processor = createProcessor((action) => {
      const surface = processor.model.surfacesMap.get(action.surfaceId);
      apply(processor, runtime.event(action.name, action.context, surface?.dataModel.get("/")));
    });
    return processor;
  }, [runtime, apply]);

  // Before the page is painted, so a file that takes the place of another shows no empty page.
  useLayoutEffect(() => {
    const sync = () => setSurfaces(Array.from(processor.model.surfacesMap.values()));
    const watching: { unsubscribe(): void }[] = [];
    const created = processor.onSurfaceCreated((surface) => {
      // What a person types changes the state or a view; the parts then show it. Only those changes go back, so
      // the answer, which changes only the parts, does not come back again.
      let typed = "";
      watching.push(
        surface.dataModel.subscribe("/", () => {
          const model = surface.dataModel.get("/") as { state?: unknown; views?: unknown };
          const now = JSON.stringify([model.state, model.views]);
          if (now === typed) return;
          typed = now;
          queueMicrotask(() => {
            if (processor.model.surfacesMap.get(surface.id) === surface) {
              apply(processor, runtime.changed(surface.dataModel.get("/")));
            }
          });
        }),
      );
      sync();
    });
    const deleted = processor.onSurfaceDeleted(sync);
    apply(processor, runtime.start());
    sync();
    return () => {
      created.unsubscribe();
      deleted.unsubscribe();
      for (const subscription of watching) subscription.unsubscribe();
    };
  }, [processor, runtime, apply]);

  return (
    <MarkdownContext.Provider value={renderMarkdown}>
      <div id="vbf">
        <main>
          {surfaces.map((surface) => (
            <A2uiSurface key={surface.id} surface={surface} />
          ))}
        </main>
      </div>
      {says.length > 0 && (
        <div role="status" className="says">
          {says.map((sentence) => (
            <p key={sentence}>{sentence}</p>
          ))}
        </div>
      )}
    </MarkdownContext.Provider>
  );
}
