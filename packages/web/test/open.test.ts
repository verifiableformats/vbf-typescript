import { describe, expect, it } from "vitest";
import { BESIDE, whichFile } from "../src/open";

describe("the file a page opens", () => {
  it("is the one its address names", async () => {
    expect(await whichFile("?file=/menus/lunch.vbf.json", async () => true)).toBe("/menus/lunch.vbf.json");
  });

  it("is the one served beside the page, when its address names none", async () => {
    const asked: string[] = [];
    const found = await whichFile("", async (address) => {
      asked.push(address);
      return true;
    });
    expect(found).toBe(BESIDE);
    expect(asked).toEqual([BESIDE]);
  });

  it("is none, and the person picks one, when nothing is served beside the page", async () => {
    expect(await whichFile("?lang=en", async () => false)).toBeUndefined();
    expect(await whichFile("", async () => { throw new Error("offline"); })).toBeUndefined();
  });
});
