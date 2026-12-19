import { describe, expect, it } from "vitest";
import { designSheet, styleClasses, value } from "../src/design";

const scope = "#vbf";

describe("a value", () => {
  it("is written as CSS writes it, a number in pixels where the property takes a length", () => {
    expect(value("padding", 16)).toBe("16px");
    expect(value("padding", "12px 20px")).toBe("12px 20px");
    expect(value("opacity", 0.5)).toBe("0.5");
    expect(value("fontWeight", 700)).toBe("700");
    expect(value("lineHeight", 1.05)).toBe("1.05");
    expect(value("--gap", 8)).toBe("8");
  });

  it("never loads an address nor leaves its declaration", () => {
    expect(value("background", "url(https://example.com/a.png)")).toBeUndefined();
    expect(value("background", "URL(x)")).toBeUndefined();
    expect(value("color", "red; } body { color: blue")).toBeUndefined();
    expect(value("color", "red</style>")).toBeUndefined();
    expect(value("fontFamily", "@import 'x'")).toBeUndefined();
  });
});

describe("the styles of a part", () => {
  it("are classes: one per named style, and one per block of declarations", () => {
    const { classes, css } = styleClasses(["title", "app:Button", { gap: 16 }], scope);
    expect(classes.slice(0, 2)).toEqual(["vbf-s-title", "vbf-s-app-Button"]);
    expect(classes[2]).toMatch(/^vbf-i-[a-z0-9]+$/);
    expect(css).toBe(`${scope} .${classes[2]}{gap:16px}`);
  });

  it("hold a style only while a condition is true: a class of its own, stronger than the part's other styles", () => {
    const design = { styles: { chosen: { opacity: 0.5 } } };
    const { classes, css, conditions } = styleClasses(
      [
        { padding: 16 },
        {
          when: { "@path": "parts/dish/when/0" },
          style: { outline: "2px solid red" },
        },
        { when: { "@path": "/parts/dish/when/1" }, style: "chosen" },
      ],
      scope,
      design,
    );
    expect(classes).toHaveLength(1);
    expect(conditions.map((condition) => condition.path)).toEqual(["parts/dish/when/0", "/parts/dish/when/1"]);
    const [outline, chosen] = conditions.map((condition) => condition.name);
    expect(outline).toMatch(/^vbf-w-[a-z0-9]+$/);
    expect(css).toContain(`${scope} .${outline}.${outline}{outline:2px solid red}`);
    expect(css).toContain(`${scope} .${chosen}.${chosen}{opacity:0.5}`);
  });

  it("give the same class to the same block", () => {
    const first = styleClasses([{ color: "red", padding: 4 }], scope);
    const second = styleClasses([{ color: "red", padding: 4 }], scope);
    expect(first.classes).toEqual(second.classes);
  });

  it("hold states and media conditions", () => {
    const { classes, css } = styleClasses(
      [
        {
          color: "black",
          ":hover": { color: "green" },
          ":disabled": { opacity: 0.4 },
          "@media (prefers-color-scheme: dark)": {
            color: "white",
            ":hover": { color: "lime" },
          },
        },
      ],
      scope,
    );
    const name = `${scope} .${classes[0]}`;
    expect(css).toContain(`${name}{color:black}`);
    expect(css).toContain(`${name}:hover{color:green}`);
    expect(css).toContain(`${name}:is(:disabled,[aria-disabled="true"]),${name}:has(:disabled){opacity:0.4}`);
    expect(css).toContain(`@media (prefers-color-scheme: dark){${name}{color:white}${name}:hover{color:lime}}`);
  });

  it("leave out a declaration whose value is unsafe and keep the rest", () => {
    const { css } = styleClasses([{ color: "red", background: "url(x)" }], scope);
    expect(css).toContain("{color:red}");
    expect(css).not.toContain("url");
  });
});

describe("the design", () => {
  const design = {
    variables: {
      "--leaf": "#0b5d3b",
      "@media (prefers-color-scheme: dark)": { "--leaf": "#5fd39a" },
    },
    app: { backgroundColor: "var(--ground)", padding: 24 },
    styles: {
      title: { fontSize: 40 },
      "app:Button": { borderRadius: 999, ":active": { scale: 0.97 } },
    },
    keyframes: {
      rise: {
        from: { opacity: 0 },
        "50%": { opacity: 0.5 },
        to: { opacity: 1 },
      },
    },
    fonts: [
      {
        family: "Fraunces",
        src: "https://fonts.googleapis.com/css2?family=Fraunces:wght@400;700&display=swap",
      },
      {
        family: "Mine",
        src: "https://example.com/mine.woff2",
        weight: "100 900",
        style: "italic",
      },
      { family: "Bad", src: "http://example.com/bad.woff2" },
    ],
  };

  it("is one stylesheet: variables, the app, named styles and keyframes, inside its scope", () => {
    const { css } = designSheet(design, scope);
    expect(css).toContain(`${scope}{--leaf:#0b5d3b}`);
    expect(css).toContain(`@media (prefers-color-scheme: dark){${scope}{--leaf:#5fd39a}}`);
    expect(css).toContain(`${scope}{background-color:var(--ground);padding:24px}`);
    expect(css).toContain(`${scope} .vbf-s-title{font-size:40px}`);
    expect(css).toContain(`${scope} .vbf-s-app-Button{border-radius:999px}`);
    expect(css).toContain(`${scope} .vbf-s-app-Button:active{scale:0.97}`);
    expect(css).toContain("@keyframes rise{from{opacity:0}50%{opacity:0.5}to{opacity:1}}");
  });

  it("loads its fonts from https only: a stylesheet link, or a font face", () => {
    const { css, links } = designSheet(design, scope);
    expect(links).toEqual(["https://fonts.googleapis.com/css2?family=Fraunces:wght@400;700&display=swap"]);
    expect(css).toContain(
      '@font-face{font-family:"Mine";src:url("https://example.com/mine.woff2") format("woff2");font-weight:100 900;font-style:italic;font-display:swap}',
    );
    expect(css).not.toContain("bad.woff2");
  });

  it("is empty when there is none", () => {
    expect(designSheet(undefined, scope)).toEqual({ css: "", links: [] });
  });
});
