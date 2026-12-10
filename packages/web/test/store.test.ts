import "fake-indexeddb/auto";
import { describe, expect, it } from "vitest";
import { openStore } from "../src/store";

describe("the records kept on the device", () => {
  it("are kept by file, and a file never kept has none", async () => {
    const store = await openStore("test-a");
    expect(await store.load("Content panel")).toBeUndefined();
    const records = { Post: [{ id: "p1", title: "Hello" }] };
    await store.save("Content panel", records);
    expect(await store.load("Content panel")).toEqual(records);
    expect(await store.load("Another file")).toBeUndefined();
  });

  it("outlive the page that kept them", async () => {
    const first = await openStore("test-b");
    await first.save("Tasks", { Task: [] });
    first.close();
    const again = await openStore("test-b");
    expect(await again.load("Tasks")).toEqual({ Task: [] });
  });

  it("can be forgotten", async () => {
    const store = await openStore("test-c");
    await store.save("Tasks", { Task: [{ id: "t1" }] });
    await store.forget("Tasks");
    expect(await store.load("Tasks")).toBeUndefined();
  });
});
