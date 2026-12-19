/**
 * How a file looks, as CSS: the design every surface carries in its `vbf_design` extension, and the styles each
 * component carries in its `vbf_style` extension, written as rules inside one scope.
 *
 * A file writes CSS property names in camelCase and CSS values; a number is in pixels where the property takes a
 * length, as in React. A value never loads an address: one that tries, or that would end its declaration, is left out
 * here as the verifier refuses it in the file.
 */

/** Declarations, with states (`:hover`) and media conditions (`@media ...`) nested in them. */
export interface Block {
  readonly [key: string]: string | number | Block;
}

/** One style of a part: the name of a style of the design, or declarations. */
export type Style = string | Block;

/** A style that holds only while a value of the data model is `true`, at a path the runtime binds. */
export interface Conditional {
  readonly when: { readonly "@path": string };
  readonly style: Style;
}

/** Where a conditional style reads whether it holds, and the class it gives while it does. */
export interface Condition {
  readonly path: string;
  readonly name: string;
}

/** A font the design loads. */
export interface Font {
  readonly family: string;
  readonly src: string;
  readonly weight?: string;
  readonly style?: string;
}

/** The design a surface carries. */
export interface Design {
  readonly variables?: Block;
  readonly app?: Block;
  readonly styles?: Readonly<Record<string, Block>>;
  readonly keyframes?: Readonly<Record<string, Readonly<Record<string, Block>>>>;
  readonly fonts?: readonly Font[];
}

/** Properties whose numbers have no unit, as in React. */
const UNITLESS = new Set([
  "animationIterationCount",
  "aspectRatio",
  "flex",
  "flexGrow",
  "flexShrink",
  "fontWeight",
  "gridArea",
  "gridColumn",
  "gridColumnEnd",
  "gridColumnStart",
  "gridRow",
  "gridRowEnd",
  "gridRowStart",
  "lineHeight",
  "opacity",
  "order",
  "scale",
  "zIndex",
]);

/** What a state is in CSS, on the element of the part or on a field inside it. */
const STATES: Readonly<Record<string, (selector: string) => string>> = {
  ":hover": (s) => `${s}:hover`,
  ":active": (s) => `${s}:active`,
  ":focus-visible": (s) => `${s}:focus-visible,${s}:has(:focus-visible)`,
  ":disabled": (s) => `${s}:is(:disabled,[aria-disabled="true"]),${s}:has(:disabled)`,
  ":checked": (s) => `${s}:is(:checked,[aria-checked="true"],[aria-selected="true"]),${s}:has(:checked)`,
};

const UNSAFE = /[{};<>\\]|(url|image-set|expression)\s*\(|@import/i;
const MEDIA = /^@media \((?:[a-z-]+: [a-z0-9-]+)\)(?: and \((?:[a-z-]+: [a-z0-9-]+)\))*$/;
const FONT_FILE = /^https:\/\/[^\s"'()]+\.(woff2|woff|ttf|otf)$/;
const FONT_SHEET = /^https:\/\/fonts\.googleapis\.com\/css2\?[^\s"'()]+$/;
const FORMATS: Readonly<Record<string, string>> = {
  woff2: "woff2",
  woff: "woff",
  ttf: "truetype",
  otf: "opentype",
};

/** A camelCase property as CSS writes it; a custom property stays as it is. */
function property(name: string): string {
  return name.startsWith("--") ? name : name.replace(/[A-Z]/g, (letter) => `-${letter.toLowerCase()}`);
}

/** A value as CSS writes it, or nothing when it is not safe to write. */
export function value(name: string, given: string | number): string | undefined {
  if (typeof given === "number") {
    if (!Number.isFinite(given)) return undefined;
    return name.startsWith("--") || UNITLESS.has(name) || given === 0 ? String(given) : `${given}px`;
  }
  if (given.length === 0 || UNSAFE.test(given)) return undefined;
  return given;
}

/** The plain declarations of a block, written `name:value;...`. */
function declarations(block: Block): string {
  const written: string[] = [];
  for (const [name, given] of Object.entries(block)) {
    if (typeof given === "object" || name.startsWith(":") || name.startsWith("@")) continue;
    const css = value(name, given);
    if (css !== undefined) written.push(`${property(name)}:${css}`);
  }
  return written.join(";");
}

/** The rules of a block on a selector: its declarations, its states, and its media conditions around both. */
function rules(selector: string, block: Block): string {
  let css = "";
  const own = declarations(block);
  if (own) css += `${selector}{${own}}`;
  for (const [key, nested] of Object.entries(block)) {
    if (typeof nested !== "object") continue;
    const state = STATES[key];
    if (state) {
      const inner = declarations(nested);
      if (inner) css += `${state(selector)}{${inner}}`;
    } else if (MEDIA.test(key)) {
      const inner = rules(selector, nested);
      if (inner) css += `${key}{${inner}}`;
    }
  }
  return css;
}

/** The class of a named style; a style named by a kind, such as `app:Button`, has a colon written `-`. */
export function styleName(name: string): string {
  return `vbf-s-${name.replace(/[^A-Za-z0-9-]/g, "-")}`;
}

/** A short name for a block, the same for the same declarations (FNV-1a of its JSON). */
function hash(block: Block): string {
  let h = 0x811c9dc5;
  for (const char of JSON.stringify(block)) {
    h ^= char.charCodeAt(0);
    h = Math.imul(h, 0x01000193) >>> 0;
  }
  return h.toString(36);
}

/**
 * The classes of a part's styles, in order, and the rules of its own declarations. A style that holds only while a
 * condition is true gives a condition instead: the path of the value it reads and the class it gives while it holds.
 */
export function styleClasses(
  styles: readonly (Style | Conditional)[],
  scope: string,
  design?: Design,
): { classes: string[]; css: string; conditions: Condition[] } {
  const classes: string[] = [];
  const conditions: Condition[] = [];
  let css = "";
  for (const style of styles) {
    if (isConditional(style)) {
      // Doubled, the class outweighs the part's other classes, so the style wins while it holds.
      const block = typeof style.style === "string" ? design?.styles?.[style.style] : style.style;
      if (!block) continue;
      const name = `vbf-w-${hash(block)}`;
      conditions.push({ path: style.when["@path"], name });
      css += rules(`${scope} .${name}.${name}`, block);
    } else if (typeof style === "string") {
      classes.push(styleName(style));
    } else if (typeof style === "object" && style !== null) {
      const name = `vbf-i-${hash(style)}`;
      classes.push(name);
      css += rules(`${scope} .${name}`, style);
    }
  }
  return { classes, css, conditions };
}

function isConditional(style: Style | Conditional): style is Conditional {
  return (
    typeof style === "object" &&
    style !== null &&
    typeof style.when === "object" &&
    style.when !== null &&
    typeof (style.when as Record<string, unknown>)["@path"] === "string"
  );
}

/** A font face, for a font file at an https address. */
function fontFace(font: Font): string {
  const format = FORMATS[font.src.slice(font.src.lastIndexOf(".") + 1)] ?? "woff2";
  const parts = [
    `font-family:${JSON.stringify(font.family)}`,
    `src:url(${JSON.stringify(font.src)}) format("${format}")`,
  ];
  if (font.weight && /^[0-9]{3}( [0-9]{3})?$/.test(font.weight)) parts.push(`font-weight:${font.weight}`);
  if (font.style === "italic" || font.style === "normal") parts.push(`font-style:${font.style}`);
  parts.push("font-display:swap");
  return `@font-face{${parts.join(";")}}`;
}

/** The stylesheet of a design inside a scope, and the stylesheets of its fonts to link. */
export function designSheet(design: Design | undefined, scope: string): { css: string; links: string[] } {
  if (!design) return { css: "", links: [] };
  let css = "";
  const links: string[] = [];
  for (const font of design.fonts ?? []) {
    if (!/^[A-Za-z0-9 -]{1,60}$/.test(font.family)) continue;
    if (FONT_SHEET.test(font.src)) links.push(font.src);
    else if (FONT_FILE.test(font.src)) css += fontFace(font);
  }
  if (design.variables) css += rules(scope, design.variables);
  if (design.app) css += rules(scope, design.app);
  for (const [name, block] of Object.entries(design.styles ?? {})) {
    css += rules(`${scope} .${styleName(name)}`, block);
  }
  for (const [name, frames] of Object.entries(design.keyframes ?? {})) {
    if (!/^[a-z][A-Za-z0-9-]{0,39}$/.test(name)) continue;
    const steps = Object.entries(frames)
      .filter(([at]) => /^(from|to|[0-9]{1,3}%)$/.test(at))
      .map(([at, block]) => `${at}{${declarations(block)}}`)
      .join("");
    css += `@keyframes ${name}{${steps}}`;
  }
  return { css, links };
}
