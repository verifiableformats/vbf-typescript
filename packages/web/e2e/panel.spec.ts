import { readFileSync } from "node:fs";
import { expect, test, type Page } from "@playwright/test";

const examples = `${process.env.VBF_RUST ?? new URL("../../../.vbf-rust", import.meta.url).pathname}/examples`;
const panel = readFileSync(`${examples}/content-content-panel.vbf.json`, "utf8");

// The file comes from a route of the test, which a service worker would not see.
test.use({ serviceWorkers: "block" });

/** Opens the content panel, served as if from the web, and waits for its first screen. */
async function open(page: Page): Promise<void> {
  await page.route(
    (url) => url.pathname === "/files/content-panel.vbf.json",
    (route) => route.fulfill({ body: panel, contentType: "application/json" }),
  );
  await page.goto("/?file=/files/content-panel.vbf.json");
  await expect(page.getByText("The content panel of the team.")).toBeVisible();
}

test("the content panel runs in the browser and keeps its records on the device", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });

  await open(page);
  await page.getByRole("button", { name: "Open the panel" }).click();
  await expect(page.getByText("Being made")).toBeVisible();
  await expect(page.getByText("Writing · 1")).toBeVisible();
  // A linked channel shows by its name.
  await expect(page.getByText("Instagram · Ana")).toBeVisible();

  // A new post, through the form and its checks.
  await page.getByRole("button", { name: "New post" }).click();
  await expect(page.getByRole("button", { name: "Save" })).toBeDisabled();
  await page.getByLabel("Title").fill("Launch recap");
  await page.getByText("YouTube").click();
  await expect(page.getByRole("button", { name: "Save" })).toBeEnabled();
  await page.getByRole("button", { name: "Save" }).click();
  await expect(page.getByText("Ideas · 1")).toBeVisible();
  await expect(page.getByText("Launch recap")).toBeVisible();

  // A card moves to the next lane.
  await page.getByRole("button", { name: "Review →" }).first().click();
  await expect(page.getByText("Writing · 0")).toBeVisible();
  await expect(page.getByText("Review · 1")).toBeVisible();

  await page.screenshot({ path: "test-results/panel.png", fullPage: true });

  // The records outlive the page.
  await page.reload();
  await expect(page.getByText("The content panel of the team.")).toBeVisible();
  await page.getByRole("button", { name: "Open the panel" }).click();
  await expect(page.getByText("Launch recap")).toBeVisible();
  await expect(page.getByText("Review · 1")).toBeVisible();

  expect(errors).toEqual([]);
});

test("a post opens from the board, and its link opens in a new tab", async ({ page, context }) => {
  await open(page);
  await page.getByRole("button", { name: "Open the panel" }).click();
  await page.getByRole("button", { name: "How we plan a week of posts" }).first().click();
  await expect(page.getByLabel("Title")).toHaveValue("How we plan a week of posts");
  const opened = context.waitForEvent("page");
  await page.getByRole("button", { name: "Open the post" }).click();
  expect((await opened).url()).toContain("example.org/watch/plan");
});

test("the app can be installed", async ({ page }) => {
  await page.goto("/");
  const manifest = await page.locator('link[rel="manifest"]').getAttribute("href");
  expect(manifest).toBeTruthy();
  const response = await page.request.get(manifest ?? "");
  expect(response.ok()).toBe(true);
  expect(await response.json()).toMatchObject({ display: "standalone" });
  expect((await page.request.get("/sw.js")).ok()).toBe(true);
});
