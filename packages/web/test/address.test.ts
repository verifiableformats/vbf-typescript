import { describe, expect, it } from "vitest";
import { fileAddress } from "../src/address";

describe("the file a page opens", () => {
  it("is the address in ?file= first", () => {
    expect(fileAddress("?file=/files/a.vbf.json", "app.vbf.json")).toBe("/files/a.vbf.json");
  });

  it("is the file the page was built with when no address is given", () => {
    expect(fileAddress("", "app.vbf.json")).toBe("app.vbf.json");
    expect(fileAddress("?other=1", "app.vbf.json")).toBe("app.vbf.json");
  });

  it("is none on a page built without one, so the person picks a file", () => {
    expect(fileAddress("", null)).toBeUndefined();
    expect(fileAddress("", "  ")).toBeUndefined();
  });
});
