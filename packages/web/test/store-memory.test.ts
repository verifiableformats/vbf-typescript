import { describe, expect, it } from "vitest";
import { openStore, recordsKey } from "../src/store";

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

describe("the name records are kept under", () => {
  it("is the file's name with the records it starts with, so new starting records start fresh", () => {
    const shop = { name: "Shop", records: { Product: [{ id: "p1", name: "Vase" }] } };
    expect(recordsKey(shop)).toBe(recordsKey(structuredClone(shop)));
    expect(recordsKey(shop)).toMatch(/^Shop /);
    const more = { ...shop, records: { Product: [...shop.records.Product, { id: "p2", name: "Lamp" }] } };
    expect(recordsKey(more)).not.toBe(recordsKey(shop));
    expect(recordsKey({ name: "Other", records: shop.records })).not.toBe(recordsKey(shop));
    expect(recordsKey({})).toMatch(/^file /);
  });
});
