# vbf for TypeScript

Run files in the [Verifiable Build Format](https://verifiableformats.org/vbf) (VBF) on the web.

A VBF file describes an app, such as a content panel with a board, a calendar and a form, from parts of known kinds.
The web runtime runs it in any browser: it draws its screens as [A2UI](https://a2ui.org) 1.0 with the React renderer,
runs the actions people press, and keeps the records on the device. It installs as an app (a PWA) and works offline.
Nothing is generated: the same file runs here, in native apps and inside assistants.

| Package                        | What it is                                             |
| ------------------------------ | ------------------------------------------------------ |
| [`packages/web`](packages/web) | The web runtime: a page that opens a file and runs it. |

The rules of a file are run by the session of [vbf-rust](https://github.com/verifiableformats/vbf-rust), built to
WebAssembly, so every runtime reads a file the same way. `vbf-rust.json` names the commit it is built from.

## Run a file

```sh
npm install
npm run wasm               # builds the runtime from vbf-rust: needs Rust, the wasm32-unknown-unknown target and wasm-bindgen
npm run dev --workspace packages/web
```

Open the page with `?file=<address of a .vbf.json>`, or pick a file on it. The person on the device holds the first role
of the file that needs a login, since the file is theirs; the records it saves stay in the browser, in IndexedDB. A file
that comes with other starting records starts from them.

Each part is drawn with its CSS. The file's design (its variables, fonts, keyframes, the style of each kind and the
named styles) is written as rules inside the element the file runs in, and each part's own declarations become a class
on the element that draws it: the button of a button, the line of a divider, the dialog of a modal. States such as
`:hover` and `:disabled`, and conditions such as dark mode and screen width, work as they do in CSS. The rules come from
vbf-rust, the same a site published from the file has: motion plays only for people who have not asked for less, effects
that follow scrolling only where the browser draws them, and a hover style also shows on keyboard focus. A style that
holds only while an expression is true, such as the outline of the chosen card, follows the value the runtime keeps for
it, row by row in a list. Icons use the Material Icons font, bundled with the page. A file without a design still looks
finished: a quiet default look, light and dark, built on a few tokens (`--vbf-ground`, `--vbf-surface`, `--vbf-ink`,
`--vbf-muted`, `--vbf-line`, `--vbf-accent`, `--vbf-on-accent`, `--vbf-radius`, `--vbf-space`, `--vbf-font`,
`--vbf-shadow`, and `--vbf-title-font` for the titles of screens) that a design retunes with its variables.

To share one app as a page, build the runtime with the file beside it:

```sh
npm run page -- path/to/app.vbf.json out/
```

`out/` then holds plain files that open from any folder of any host, with no address to give: the page opens
`app.vbf.json` beside it. It has no service worker and no install manifest, and where it has no IndexedDB it keeps the
records while it is open.

To look at an app the way a person would, before giving it:

```sh
npm run look -- path/to/app.vbf.json look/
```

`look/` then holds a picture of the app on a phone and on a desktop, in light and in dark, and `report.json`, which
names every word under 4.5 to 1 against what is behind it (3 to 1 when large), every word under 12 pixels and every
target under 44 by 44 pixels. The command exits with 1 when it finds one.

To look at another screen, press the buttons a person would press to reach it, in order:

```sh
npm run look -- path/to/app.vbf.json look-cart/ --press "Add" --press "Cart (1)"
```

The report lists what was pressed and the title each view shows; a button that is not there stops the command with 2.

## Development

```sh
npm run check   # types
npm test        # the runtime and the records kept on the device
npm run e2e     # the content panel and a styled app, end to end in Chromium
npm run build
```

The tests read the example files of the vbf-rust checkout the runtime is built from. Set `VBF_RUST` to a local
checkout of vbf-rust to build and test from it, and `CHROMIUM_PATH` to use a Chromium already on the machine.

Commits follow [Conventional Commits](https://www.conventionalcommits.org) and are signed off under the
[Developer Certificate of Origin](https://developercertificate.org) (`git commit -s`).

## License

[Apache License 2.0](LICENSE).
