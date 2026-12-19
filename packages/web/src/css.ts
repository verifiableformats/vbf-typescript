/**
 * The CSS of designs and of parts' styles, written by vbf-rust through WebAssembly: the same classes and rules a
 * published site has, so a file looks alike as an app and as a site. Call these after `loadRuntime`.
 */
import { designSheet as sheetOf, styleClasses as classesOf } from "../wasm/vbf_wasm.js";

/** Declarations, with states (`:hover`) and conditions (`@media (…)`) inside, as a file writes them. */
export interface Block {
  readonly [key: string]: string | number | Block;
}

/** A style: the name of a style of the design, or declarations of the part's own. */
export type Style = string | Block;

/** A style that holds only while the value at a path of the data model is true. */
export interface Conditional {
  readonly when: { readonly "@path": string };
  readonly style: Style;
}

/** The class a part has while the value at its path is true. */
export interface Condition {
  readonly path: string;
  readonly name: string;
}

/** A font of the design: an https font file, or a Google Fonts stylesheet. */
export interface Font {
  readonly family: string;
  readonly src: string;
  readonly weight?: string;
  readonly style?: string;
}

/** How a whole file looks, as its `app:Design` part says. */
export interface Design {
  readonly variables?: Block;
  readonly app?: Block;
  readonly styles?: Readonly<Record<string, Block>>;
  readonly keyframes?: Readonly<Record<string, Readonly<Record<string, Block>>>>;
  readonly fonts?: readonly Font[];
}

/** The rules of a design inside a scope, and the font stylesheets to link. */
export function designSheet(design: Design | undefined, scope: string): { css: string; links: string[] } {
  return JSON.parse(sheetOf(JSON.stringify(design ?? null), scope)) as { css: string; links: string[] };
}

/** The classes of a part's styles, the rules of its own declarations, and the styles that hold on a condition. */
export function styleClasses(
  styles: readonly (Style | Conditional)[],
  scope: string,
  design?: Design,
): { classes: string[]; css: string; conditions: Condition[] } {
  return JSON.parse(classesOf(JSON.stringify(styles), scope, JSON.stringify(design ?? null))) as {
    classes: string[];
    css: string;
    conditions: Condition[];
  };
}
