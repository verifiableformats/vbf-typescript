import { describe, expect, it } from "vitest";
import { openStore } from "../src/store";

// No IndexedDB here, as on a page whose frame does not give it.
describe("the records of a page without IndexedDB", () => {
  it("are kept while the page is open", async () => {
    expect(typeof indexedDB).toBe("undefined");
    const store = await openStore("test-memory");
    expect(await store.load("Tasks")).toBeUndefined();
    await store.save("Tasks", { Task: [{ id: "t1" }] });
    expect(await store.load("Tasks")).toEqual({ Task: [{ id: "t1" }] });
    await store.forget("Tasks");
    expect(await store.load("Tasks")).toBeUndefined();
    store.close();
  });
});
