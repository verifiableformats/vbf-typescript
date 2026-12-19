#!/usr/bin/env node
// Looks at a file the way a person would: builds its page, draws it on a phone and a desktop, in light and in dark,
// saves a picture of each, and reports every word under 4.5 to 1 against what is behind it (3 to 1 when large), every
// word under 12 pixels and every target under 44 by 44 pixels. It exits with 1 when it finds a problem.
// Usage: node scripts/look.mjs path/to/app.vbf.json out/ [--page dir/] [--press "Words"]...
// With --page, it looks at a page already built for the file (by scripts/page.mjs) instead of building one. Each
// --press presses the button with those words, in order, before the pictures, so it looks at another screen the way
// a person reaches it. The report names the title each view shows.
import { execFileSync } from "node:child_process";
import { mkdirSync, mkdtempSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { createServer } from "node:http";
import { tmpdir } from "node:os";
import { dirname, extname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";
import { createRequire } from "node:module";

// Playwright as a script finds it: in this repository, or where the machine keeps its global packages.
const { chromium } = createRequire(import.meta.url)("playwright");

const usage = () => {
  console.error(
    'usage: node scripts/look.mjs <file.vbf.json> <out dir> [--page <built page dir>] [--press "Words"]...',
  );
  process.exit(2);
};
const [file, out, ...flags] = process.argv.slice(2);
if (!file || !out) usage();
let built;
const presses = [];
for (let i = 0; i < flags.length; i += 2) {
  const [flag, value] = [flags[i], flags[i + 1]];
  if (value === undefined) usage();
  if (flag === "--page" && built === undefined) built = value;
  else if (flag === "--press") presses.push(value);
  else usage();
}
const target = resolve(out);
mkdirSync(target, { recursive: true });

const views = [
  { name: "phone-light", width: 390, height: 844, colorScheme: "light" },
  { name: "phone-dark", width: 390, height: 844, colorScheme: "dark" },
  { name: "desktop-light", width: 1280, height: 900, colorScheme: "light" },
  { name: "desktop-dark", width: 1280, height: 900, colorScheme: "dark" },
];
const types = {
  ".html": "text/html",
  ".js": "text/javascript",
  ".css": "text/css",
  ".json": "application/json",
  ".wasm": "application/wasm",
  ".svg": "image/svg+xml",
  ".woff2": "font/woff2",
  ".woff": "font/woff",
  ".ttf": "font/ttf",
};

// What a page finds wrong with what it shows. It runs inside the page, so it reads colors the way the browser draws
// them: a canvas turns any CSS color into red, green, blue and alpha.
function measure() {
  const canvas = document.createElement("canvas");
  canvas.width = canvas.height = 1;
  const context = canvas.getContext("2d", { willReadFrequently: true });
  const rgba = (color) => {
    context.clearRect(0, 0, 1, 1);
    context.fillStyle = "#000";
    context.fillStyle = color;
    context.fillRect(0, 0, 1, 1);
    const [r, g, b, a] = context.getImageData(0, 0, 1, 1).data;
    return [r, g, b, a / 255];
  };
  const over = (top, bottom) => {
    const a = top[3];
    return [0, 1, 2].map((i) => top[i] * a + bottom[i] * (1 - a)).concat(1);
  };
  // The color behind an element: its own background over its parents', down to the page, which is white.
  const behind = (element) => {
    const layers = [];
    for (let node = element; node instanceof Element; node = node.parentElement) {
      const color = rgba(getComputedStyle(node).backgroundColor);
      if (color[3] > 0) layers.push(color);
      if (color[3] >= 1) break;
    }
    return layers.reduceRight((below, layer) => over(layer, below), [255, 255, 255, 1]);
  };
  const luminance = ([r, g, b]) => {
    const [R, G, B] = [r, g, b].map((v) => {
      const c = v / 255;
      return c <= 0.03928 ? c / 12.92 : ((c + 0.055) / 1.055) ** 2.4;
    });
    return 0.2126 * R + 0.7152 * G + 0.0722 * B;
  };
  const ratio = (a, b) => {
    const [high, low] = [luminance(a), luminance(b)].sort((x, y) => y - x);
    return (high + 0.05) / (low + 0.05);
  };
  // Shown to a person: on the screen, not hidden, and larger than the one pixel of words kept for assistive technology.
  const shown = (element) => {
    const box = element.getBoundingClientRect();
    const style = getComputedStyle(element);
    return box.width > 1 && box.height > 1 && style.visibility !== "hidden" && Number(style.opacity) > 0;
  };
  const words = (element) =>
    [...element.childNodes]
      .filter((node) => node.nodeType === Node.TEXT_NODE)
      .map((node) => node.textContent)
      .join("")
      .replace(/\s+/g, " ")
      .trim();
  const problems = [];
  const root = document.querySelector("#vbf") ?? document.body;
  for (const element of root.querySelectorAll("*")) {
    const text = words(element);
    if (!text || !shown(element)) continue;
    const style = getComputedStyle(element);
    const size = parseFloat(style.fontSize);
    const bold = Number(style.fontWeight) >= 700;
    const large = size >= 24 || (bold && size >= 18.66);
    const needs = large ? 3 : 4.5;
    const background = behind(element);
    const found = ratio(over(rgba(style.color), background), background);
    if (found < needs) problems.push({ problem: "contrast", text: text.slice(0, 60), found, needs });
    if (size < 12) problems.push({ problem: "size", text: text.slice(0, 60), found: size, needs: 12 });
  }
  const pressable = 'button, a[href], select, textarea, input:not([type="hidden"]), [role="button"], [role="tab"]';
  for (const element of root.querySelectorAll(pressable)) {
    if (!shown(element)) continue;
    // A check box or a radio button is pressed through its label too.
    const boxes = [element, ...(element.labels ?? [])].map((node) => node.getBoundingClientRect());
    const width = Math.max(...boxes.map((box) => box.right)) - Math.min(...boxes.map((box) => box.left));
    const height = Math.max(...boxes.map((box) => box.bottom)) - Math.min(...boxes.map((box) => box.top));
    const found = Math.min(width, height);
    const text = (element.innerText || element.getAttribute("aria-label") || element.getAttribute("placeholder") || "")
      .replace(/\s+/g, " ")
      .trim();
    if (found < 44) problems.push({ problem: "target", text: text.slice(0, 60), found, needs: 44 });
  }
  return problems.map((p) => ({ ...p, found: Math.round(p.found * 100) / 100 }));
}

/** A button the script was asked to press is not on the screen. */
class Missing extends Error {}

const page = built ? resolve(built) : mkdtempSync(join(tmpdir(), "vbf-look-page-"));
let server;
let browser;
try {
  if (!built) {
    execFileSync("node", [join(dirname(fileURLToPath(import.meta.url)), "page.mjs"), file, page], { stdio: "pipe" });
  }
  server = createServer((request, response) => {
    const asked = decodeURIComponent(new URL(request.url ?? "/", "http://host").pathname).slice(1) || "index.html";
    try {
      const body = readFileSync(join(page, asked));
      response.writeHead(200, { "content-type": types[extname(asked)] ?? "application/octet-stream" });
      response.end(body);
    } catch {
      response.writeHead(404).end();
    }
  });
  await new Promise((done) => server.listen(0, "127.0.0.1", done));
  const address = `http://127.0.0.1:${server.address().port}/`;
  const executablePath = process.env.CHROMIUM_PATH;
  browser = await chromium.launch(executablePath ? { executablePath } : {});
  const problems = [];
  const titles = {};
  for (const view of views) {
    const context = await browser.newContext({
      viewport: { width: view.width, height: view.height },
      colorScheme: view.colorScheme,
      deviceScaleFactor: 2,
      reducedMotion: "reduce",
    });
    const tab = await context.newPage();
    await tab.goto(address);
    await tab.locator("#vbf .a2ui-surface, #vbf [class*='a2ui']").first().waitFor({ timeout: 15_000 });
    for (const words of presses) {
      const button = tab.getByRole("button", { name: words, exact: true }).first();
      try {
        await button.waitFor({ timeout: 5_000 });
      } catch {
        throw new Missing(`${view.name}: no button "${words}" to press`);
      }
      await button.click();
      await tab.waitForTimeout(300);
    }
    await tab.evaluate(() => document.fonts.ready);
    await tab.waitForTimeout(300);
    const heading = tab.locator("#vbf h1").first();
    titles[view.name] = (await heading.count()) > 0 ? (await heading.innerText()).trim() : null;
    await tab.screenshot({ path: join(target, `${view.name}.png`), fullPage: true });
    for (const problem of await tab.evaluate(measure)) problems.push({ view: view.name, ...problem });
    await context.close();
  }
  const report = { views: views.map((view) => view.name), pressed: presses, titles, problems };
  writeFileSync(join(target, "report.json"), `${JSON.stringify(report, null, 2)}\n`);
  for (const p of problems) {
    const what = { contrast: "contrast", size: "pixels of type", target: "pixels of target" }[p.problem];
    console.log(`${p.view}: "${p.text}" has ${p.found} ${what}, needs ${p.needs}`);
  }
  console.log(`${problems.length} problems; pictures and report.json in ${target}`);
  process.exitCode = problems.length > 0 ? 1 : 0;
} catch (error) {
  if (!(error instanceof Missing)) throw error;
  console.error(error.message);
  process.exitCode = 2;
} finally {
  await browser?.close();
  server?.close();
  if (!built) rmSync(page, { recursive: true, force: true });
}
