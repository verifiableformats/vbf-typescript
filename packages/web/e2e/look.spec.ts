import { execFileSync } from "node:child_process";
import { existsSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { tmpdir } from "node:os";
import { join } from "node:path";
import { expect, test } from "@playwright/test";

const root = new URL("../../..", import.meta.url).pathname;
const examples = `${process.env.VBF_RUST ?? `${root}.vbf-rust`}/examples`;

type Problem = { view: string; problem: "contrast" | "target" | "size"; text: string; found: number; needs: number };
type Report = { views: string[]; pressed: string[]; titles: Record<string, string | null>; problems: Problem[] };

// Runs the look script on a file and reads its report; the script exits with 1 when it finds a problem.
const look = (file: string, ...more: string[]): { out: string; report: Report; code: number } => {
  const out = mkdtempSync(join(tmpdir(), "vbf-look-"));
  let code = 0;
  let said = "";
  try {
    execFileSync("node", [`${root}scripts/look.mjs`, file, out, ...more], { stdio: "pipe" });
  } catch (error) {
    code = (error as { status: number }).status;
    said = String((error as { stderr?: Buffer }).stderr ?? "");
  }
  if (!existsSync(join(out, "report.json"))) throw new Error(`the look wrote no report (exit ${code}):\n${said}`);
  return { out, report: JSON.parse(readFileSync(join(out, "report.json"), "utf8")), code };
};

test.describe.configure({ timeout: 180_000 });

for (const example of ["app-cards", "app-parts"]) {
  test(`the look of ${example}, without a design, passes, and its pictures are taken on a phone and a desktop`, () => {
    const { out, report, code } = look(`${examples}/${example}.vbf.json`);
    try {
      expect(report.views).toEqual(["phone-light", "phone-dark", "desktop-light", "desktop-dark"]);
      for (const view of report.views) expect(existsSync(join(out, `${view}.png`))).toBe(true);
      expect(report.problems).toEqual([]);
      expect(code).toBe(0);
    } finally {
      rmSync(out, { recursive: true, force: true });
    }
  });
}

test("the look names faint words, small targets and tiny words", () => {
  const file = JSON.parse(readFileSync(`${examples}/app-cards.vbf.json`, "utf8"));
  const part = (id: string) => file.parts.find((p: { id: string }) => p.id === id);
  part("dish-name").style = { color: "#c8c8c8" };
  part("dish-price").style = { fontSize: 10 };
  part("dish-add").style = { minBlockSize: 0, minInlineSize: 0, height: 24, padding: "0 6px" };
  const dir = mkdtempSync(join(tmpdir(), "vbf-look-file-"));
  writeFileSync(join(dir, "app.vbf.json"), JSON.stringify(file));
  const { out, report, code } = look(join(dir, "app.vbf.json"));
  try {
    const found = (problem: string, text: string) =>
      report.problems.filter((p) => p.problem === problem && p.text === text).map((p) => p.view);
    expect(found("contrast", "Risotto")).toEqual(["phone-light", "desktop-light"]);
    expect(found("size", "42")).toHaveLength(4);
    // Three cards, each with its button, in four views.
    expect(found("target", "Pick")).toHaveLength(12);
    const faint = report.problems.find((p) => p.problem === "contrast")!;
    expect(faint.found).toBeLessThan(4.5);
    expect(faint.needs).toBe(4.5);
    expect(code).toBe(1);
  } finally {
    rmSync(out, { recursive: true, force: true });
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the look reads a page already built for the file", () => {
  const page = mkdtempSync(join(tmpdir(), "vbf-look-built-"));
  execFileSync("node", [`${root}scripts/page.mjs`, `${examples}/app-cards.vbf.json`, page], { stdio: "pipe" });
  const { out, report, code } = look(`${examples}/app-cards.vbf.json`, "--page", page);
  try {
    expect(report.problems).toEqual([]);
    expect(code).toBe(0);
    expect(existsSync(join(page, "index.html"))).toBe(true);
  } finally {
    rmSync(out, { recursive: true, force: true });
    rmSync(page, { recursive: true, force: true });
  }
});

test("a check box and its words make one target of at least 44 pixels", () => {
  const dir = mkdtempSync(join(tmpdir(), "vbf-look-box-"));
  const file = {
    $schema: "vbf/0",
    name: "Box",
    uses: ["app@0.1.0"],
    parts: [
      {
        id: "home",
        kind: "app:Screen",
        title: "Box",
        start: true,
        state: { ok: { type: "boolean" } },
        children: ["ok"],
      },
      { id: "ok", kind: "app:CheckBox", label: "I agree", bind: "/ok" },
    ],
  };
  writeFileSync(join(dir, "app.vbf.json"), JSON.stringify(file));
  const { out, report } = look(join(dir, "app.vbf.json"));
  try {
    expect(report.problems).toEqual([]);
  } finally {
    rmSync(out, { recursive: true, force: true });
    rmSync(dir, { recursive: true, force: true });
  }
});

test("the look presses buttons first, so it looks at another screen the way a person reaches it", () => {
  const shop = `${examples}/app-shop.vbf.json`;
  const first = look(shop);
  const cart = look(shop, "--press", "Add", "--press", "Cart (1)");
  try {
    // The start screen hides its title; the cart is reached by adding a product and pressing the cart.
    expect(first.report.titles["phone-light"]).toBeNull();
    expect(cart.report.pressed).toEqual(["Add", "Cart (1)"]);
    for (const view of cart.report.views) expect(cart.report.titles[view]).toBe("Cart");
    expect(cart.code).toBe(0);
  } finally {
    rmSync(first.out, { recursive: true, force: true });
    rmSync(cart.out, { recursive: true, force: true });
  }
});

test("the look says which button it could not find, and stops", () => {
  const out = mkdtempSync(join(tmpdir(), "vbf-look-missing-"));
  try {
    let said = "";
    let code = 0;
    try {
      execFileSync("node", [`${root}scripts/look.mjs`, `${examples}/app-shop.vbf.json`, out, "--press", "Nowhere"], {
        stdio: "pipe",
      });
    } catch (error) {
      code = (error as { status: number }).status;
      said = String((error as { stderr?: Buffer }).stderr ?? "");
    }
    expect(code).toBe(2);
    expect(said).toContain('no button "Nowhere"');
  } finally {
    rmSync(out, { recursive: true, force: true });
  }
});
