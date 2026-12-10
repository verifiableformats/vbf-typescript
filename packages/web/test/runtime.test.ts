import { describe, expect, it } from "vitest";
import { localPerson, startRuntime, type Outcome } from "../src/runtime";
import { panelFile, wasmBytes } from "./fixtures";

/** The whole data model the last messages of an outcome give. */
function model(outcome: Outcome): Record<string, unknown> {
  const update = outcome.messages
    .map((message) => (message as { updateDataModel?: { path: string; value: Record<string, unknown> } }).updateDataModel)
    .filter((update) => update?.path === "/")
    .at(-1);
  if (!update) throw new Error("no whole data model");
  return update.value;
}

describe("the runtime", () => {
  it("runs a file: the first screen, a button, and a change of a field", async () => {
    const runtime = await startRuntime(panelFile(), {
      language: "en",
      currency: "USD",
      user: { id: "me", role: "team" },
      today: "2026-12-10",
      wasm: wasmBytes(),
    });
    let outcome = runtime.start();
    expect(runtime.screen()).toBe("home");
    outcome = runtime.event("sign-in", {}, model(outcome));
    expect(runtime.screen()).toBe("panel");
    outcome = runtime.event("add", {}, model(outcome));
    const form = model(outcome) as { state: Record<string, unknown>; views: Record<string, { value: unknown }> };
    form.state.title = "From a test";
    form.views["new-channel"] = { value: ["yt"] };
    const changed = runtime.changed(form);
    expect(changed.messages).toHaveLength(1);
    outcome = runtime.event("new-save", {}, form);
    expect(outcome.saved).toBe(true);
    expect(runtime.records().Post?.at(-1)).toMatchObject({ title: "From a test", channel: "yt" });
  });

  it("refuses what is not JSON with an error, not a crash", async () => {
    await expect(startRuntime("{", { language: "en", currency: "USD", wasm: wasmBytes() })).rejects.toThrow();
  });
});

describe("the person on this device", () => {
  it("has the first role of the file that needs a login, else none", () => {
    expect(localPerson(JSON.parse(panelFile()))).toEqual({ id: "me", role: "team" });
    expect(localPerson({ roles: { guest: {}, staff: { login: true } } })).toEqual({ id: "me", role: "staff" });
    expect(localPerson({})).toBeUndefined();
  });
});
