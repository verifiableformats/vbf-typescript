import { execFileSync } from "node:child_process";
import { mkdtempSync, readFileSync, rmSync } from "node:fs";
import { createServer, type Server } from "node:http";
import { tmpdir } from "node:os";
import { extname, join } from "node:path";
import { expect, test } from "@playwright/test";

const root = new URL("../../..", import.meta.url).pathname;
const examples = `${process.env.VBF_RUST ?? `${root}.vbf-rust`}/examples`;
const types: Record<string, string> = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
};

let out: string;
let server: Server;
let address: string;

// A page built for one file, served as plain files from a folder that is not the root of its host.
test.beforeAll(async () => {
  out = mkdtempSync(join(tmpdir(), "vbf-page-"));
  execFileSync("node", [`${root}scripts/page.mjs`, `${examples}/app-styled.vbf.json`, out], { stdio: "pipe" });
  server = createServer((request, response) => {
    const asked = decodeURIComponent(new URL(request.url ?? "/", "http://host").pathname).replace(/^\/deep\/page\//, "");
    const path = asked === "" ? "index.html" : asked;
    try {
      const body = readFileSync(join(out, path));
      response.writeHead(200, { "content-type": types[extname(path)] ?? "application/octet-stream" });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise<void>((resolve) => server.listen(0, resolve));
  const port = (server.address() as { port: number }).port;
  address = `http://localhost:${port}/deep/page/`;
});

test.afterAll(() => {
  server.close();
  rmSync(out, { recursive: true, force: true });
});

test("a page built for a file opens it with no address, from its own folder, with its design", async ({ page }) => {
  const errors: string[] = [];
  page.on("pageerror", (error) => errors.push(error.message));
  page.on("console", (message) => {
    if (message.type() === "error") errors.push(message.text());
  });
  await page.route(/fonts\.(googleapis|gstatic)\.com/, (route) => route.fulfill({ body: "", contentType: "text/css" }));
  await page.goto(address);
  await expect(page.getByText("Walk for 20 minutes")).toBeVisible();
  const about = page.getByRole("button", { name: "About" });
  expect(await about.evaluate((element) => getComputedStyle(element).backgroundColor)).toBe("rgb(11, 93, 59)");
  await expect(page).toHaveTitle("Habits");
  expect(errors).toEqual([]);
});

test("a page built for a file has no service worker and no install manifest", () => {
  const html = readFileSync(join(out, "index.html"), "utf8");
  expect(html).toContain('<meta name="vbf-file" content="app.vbf.json"');
  expect(html).not.toContain("manifest");
  expect(html).not.toMatch(/(src|href)="\//);
  expect(() => readFileSync(join(out, "sw.js"))).toThrow();
});
