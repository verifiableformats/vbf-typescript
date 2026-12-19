/**
 * Draws each part with its CSS. Every A2UI element of the basic catalog announces itself when it connects; this module
 * then reads the design its surface carries and the styles its component carries, writes them as rules inside the
 * scope of the running file, and gives the classes to the element that draws the part: the button of a button, the
 * line of a divider, the dialog of a modal, else the element itself.
 */
import { A2UI_ELEMENT_CONNECTED_EVENT } from "@a2ui/web_core/universal";
import { designSheet, styleClasses, type Condition, type Conditional, type Design, type Style } from "./design";

/** The selector of the element a running file is drawn in. */
export const SCOPE = "#vbf";

/** Inside an element of a kind, the element that draws the part. */
const FACES: Readonly<Record<string, string>> = {
  "a2ui-basic-button": ":scope > button",
  "a2ui-card": ":scope > .a2ui-card",
  "a2ui-divider": ":scope > hr",
  "a2ui-image": ":scope > img",
  "a2ui-icon": ":scope > .a2ui-icon",
  "a2ui-tabs": ":scope > .a2ui-tabs",
  "a2ui-list": ":scope > .a2ui-list",
  "a2ui-slider": ":scope > .a2ui-slider-container",
  "a2ui-video": ":scope > .a2ui-video-container",
  "a2ui-audioplayer": ":scope > .a2ui-audio-player",
  "a2ui-basic-text": ".a2ui-text",
};

/** An element of the basic catalog, with the extensions of its component and of its surface, and its data. */
interface A2uiElement extends HTMLElement {
  readonly extensions?: Readonly<Record<string, unknown>>;
  readonly surfaceExtensions?: Readonly<Record<string, unknown>>;
  readonly updateComplete?: Promise<unknown>;
  readonly context?: {
    readonly dataContext?: {
      readonly path?: string;
      readonly surface?: {
        readonly dataModel?: {
          subscribe(path: string, onChange: (value: unknown) => void): { readonly value: unknown; unsubscribe(): void };
        };
      };
    };
  };
}

/** Writes the rules of designs and of parts into the page, each once. */
class Sheets {
  private readonly written = new Set<string>();
  private shown?: Design;
  private readonly designs: HTMLStyleElement;
  private readonly parts: HTMLStyleElement;

  constructor(private readonly document: Document) {
    this.designs = this.style("vbf-design");
    this.parts = this.style("vbf-parts");
  }

  private style(id: string): HTMLStyleElement {
    const style = this.document.createElement("style");
    style.id = id;
    this.document.head.append(style);
    return style;
  }

  /** The design of a surface: its rules replace those of the design before, and its fonts are linked. */
  design(design: Design): void {
    if (design === this.shown) return;
    this.shown = design;
    const { css, links } = designSheet(design, SCOPE);
    if (this.designs.textContent !== css) this.designs.textContent = css;
    for (const href of links) {
      if (this.written.has(href)) continue;
      this.written.add(href);
      const link = this.document.createElement("link");
      link.rel = "stylesheet";
      link.href = href;
      this.document.head.append(link);
    }
  }

  /** The rules of a part's own declarations; the same rules are written once. */
  part(css: string): void {
    if (!css || this.written.has(css)) return;
    this.written.add(css);
    this.parts.append(this.document.createTextNode(css));
  }
}

/** The element that draws the part: the button of a button, the line of a divider, else the element itself. */
function face(element: HTMLElement): HTMLElement {
  const selector = FACES[element.tagName.toLowerCase()];
  return (selector && element.querySelector<HTMLElement>(selector)) || element;
}

/** Gives the classes to the element that draws the part; a modal's dialog gets them each time it opens. */
function dress(element: HTMLElement, classes: readonly string[]): void {
  if (classes.length === 0) return;
  if (element.tagName.toLowerCase() === "a2ui-modal") {
    const watch = () => element.querySelector("dialog")?.classList.add(...classes);
    new MutationObserver(watch).observe(element, {
      childList: true,
      subtree: true,
    });
    watch();
    return;
  }
  face(element).classList.add(...classes);
}

/**
 * Gives the class of each conditional style to the element that draws the part while the value it reads is `true`,
 * following the data model: in a row of a list, the path is the row's.
 */
function follow(element: A2uiElement, conditions: readonly Condition[]): void {
  const data = element.context?.dataContext;
  const model = data?.surface?.dataModel;
  if (!model) return;
  for (const { path, name } of conditions) {
    const base = data.path && data.path !== "/" ? data.path.replace(/\/$/, "") : "";
    const absolute = path.startsWith("/") ? path : `${base}/${path}`;
    const subscription = model.subscribe(absolute, (value) => {
      // An element a list no longer shows stops following.
      if (!element.isConnected) subscription.unsubscribe();
      else face(element).classList.toggle(name, value === true);
    });
    face(element).classList.toggle(name, subscription.value === true);
  }
}

/**
 * Starts drawing parts with their CSS in a document, from now on. Gives back what stops it.
 */
export function styleParts(document: Document): () => void {
  const sheets = new Sheets(document);
  const connected = (event: Event) => {
    const element = event.target as A2uiElement;
    // An element reads its component, and so its extensions, in its first update after it connects.
    void Promise.resolve(element.updateComplete).then(() => {
      const design = element.surfaceExtensions?.vbf_design as Design | undefined;
      if (design) sheets.design(design);
      // The column that only says whether a part shows takes no room of its own.
      if (element.extensions?.vbf_visible === true) element.classList.add("vbf-visible");
      if (element.extensions?.vbf_label_hidden === true) element.classList.add("vbf-label-hidden");
      const styles = element.extensions?.vbf_style as (Style | Conditional)[] | undefined;
      if (!Array.isArray(styles) || styles.length === 0) return;
      const { classes, css, conditions } = styleClasses(styles, SCOPE, design);
      sheets.part(css);
      dress(element, classes);
      follow(element, conditions);
    });
  };
  document.addEventListener(A2UI_ELEMENT_CONNECTED_EVENT, connected);
  return () => document.removeEventListener(A2UI_ELEMENT_CONNECTED_EVENT, connected);
}
