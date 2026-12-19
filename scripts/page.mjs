#!/usr/bin/env node
// Builds a page that runs one file: the web runtime, with the file beside it, as plain files that open from any
// folder of any host. The page has no service worker and no install manifest, so it can be published as it is.
// Usage: node scripts/page.mjs path/to/app.vbf.json out/
import { execFileSync } from "node:child_process";
import { copyFileSync, readFileSync, rmSync, writeFileSync } from "node:fs";
import { dirname, join, resolve } from "node:path";
import { fileURLToPath } from "node:url";

const [file, out] = process.argv.slice(2);
if (!file || !out) {
  console.error("usage: node scripts/page.mjs <file.vbf.json> <out dir>");
  process.exit(2);
}
const web = join(dirname(fileURLToPath(import.meta.url)), "..", "packages", "web");
const target = resolve(out);
JSON.parse(readFileSync(file, "utf8"));

// Vite builds one page of a project at a time; when another build holds the project, wait for it, up to two minutes.
const build = ["vite", "build", "--base", "./", "--outDir", target, "--emptyOutDir", "--logLevel", "warn"];
for (let tries = 1; ; tries += 1) {
  try {
    execFileSync("npx", build, { cwd: web, stdio: ["ignore", "inherit", "pipe"] });
    break;
  } catch (error) {
    const said = String(error.stderr ?? "");
    if (!said.includes("Found another Vite build process") || tries === 120) {
      process.stderr.write(said);
      process.exit(error.status ?? 1);
    }
    await new Promise((done) => setTimeout(done, 1000));
  }
}
copyFileSync(file, join(target, "app.vbf.json"));
for (const extra of ["sw.js", "manifest.webmanifest"]) rmSync(join(target, extra), { force: true });
const index = join(target, "index.html");
const html = readFileSync(index, "utf8")
  .replace(/\s*<link rel="manifest"[^>]*>/, "")
  .replace("</head>", '  <meta name="vbf-file" content="app.vbf.json" />\n  </head>');
writeFileSync(index, html);
console.log(`The page for ${file} is in ${target}`);
